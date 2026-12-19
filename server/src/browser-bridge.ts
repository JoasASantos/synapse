/**
 * WebSocket bridge for the Synapse Browser Control extension.
 *
 * The extension connects here and receives commands from running workflow
 * agents. Each command gets an id; the extension replies with { type:'result', id, result|error }.
 */
import { bundledExtensionVersion, runExtensionTask } from './extension-tasks.ts';
import { syncExtensionFolders } from './extension-install.ts';
import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import { verifyToken } from './security.ts';
import { userOfExtensionKey } from './extension-key.ts';

interface PendingRequest {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let activeSocket: WebSocket | null = null;
/** The account whose extension is connected: only its runs may drive the browser. */
let activeUserId: string | null = null;
/** The version the connected extension reported (hello). */
let connectedVersion = '';
export const connectedExtensionVersion = () => (activeSocket?.readyState === WebSocket.OPEN ? connectedVersion : '');
const pending = new Map<string, PendingRequest>();

export function attachBrowserBridge(server: Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    if (url.pathname !== '/ws/browser') return;
    const refuse = (code: number, why: string) => {
      socket.write(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    // A web page may open WebSockets to localhost too, and its Origin header can't be faked by the page:
    // only a browser extension (or a local program, which sends no Origin) may connect.
    const origin = String(req.headers.origin || '');
    if (origin && !/^(chrome|moz|safari-web)-extension:\/\//.test(origin)) return refuse(403, 'Forbidden');
    // And it must bring its pairing key (Settings → Browser Extension) or a signed-in session token.
    const key = url.searchParams.get('token') || '';
    const uid = userOfExtensionKey(key) || verifyToken(key);
    if (!uid) return refuse(401, 'Unauthorized');
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req, uid));
  });

  // When Synapse updates its extension folder, tell the connected extension right away.
  let shipped = bundledExtensionVersion();
  syncExtensionFolders();
  setInterval(() => {
    const v = bundledExtensionVersion();
    // Synapse updated its extension: rewrite the folders people installed it into, then tell the extension.
    if (v && v !== shipped) syncExtensionFolders();
    if (v && v !== shipped && activeSocket?.readyState === WebSocket.OPEN) activeSocket.send(JSON.stringify({ type: 'version', latest: v }));
    shipped = v;
  }, 15_000).unref();

  wss.on('connection', (ws: WebSocket, _req: unknown, uid: string) => {
    if (activeSocket && activeSocket.readyState <= WebSocket.OPEN) {
      activeSocket.close(1000, 'replaced');
    }
    activeSocket = ws;
    activeUserId = uid;
    console.log('[browser-bridge] extension connected');
    // Tell it which version ships with this server: an extension loaded from Synapse's own folder reloads
    // itself to pick up the new files (no reinstall).
    ws.send(JSON.stringify({ type: 'version', latest: bundledExtensionVersion() }));

    ws.on('message', (raw) => {
      let msg: any;
      try { msg = JSON.parse(String(raw)); } catch { return; }

      if (msg.type === 'result' && msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id)!;
        pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.error) p.reject(new Error(msg.error));
        else p.resolve(msg.result);
      }
      if (msg.type === 'hello') {
        connectedVersion = String(msg.version || '');
        console.log(`[browser-bridge] extension ${connectedVersion || '(unknown version)'} — this Synapse ships ${bundledExtensionVersion() || '?'}`);
      }
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
      // A task typed in the extension's task bar: plan and run it as a chat of this account.
      if (msg.type === 'task') {
        void runExtensionTask(uid, msg, (o) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(o)), () => ws.readyState === WebSocket.OPEN);
      }
    });

    ws.on('close', () => {
      if (activeSocket === ws) activeSocket = null;
      console.log('[browser-bridge] extension disconnected');
      for (const [id, p] of pending) {
        clearTimeout(p.timer);
        p.reject(new Error('Extension disconnected'));
        pending.delete(id);
      }
    });
  });
}

/** Whether an extension is connected (for a given account, when one is named). */
export function browserConnected(userId?: string): boolean {
  return !!activeSocket && activeSocket.readyState === WebSocket.OPEN && (!userId || userId === activeUserId);
}

/** Drop the connected extension of an account (after its pairing key changed). */
export function disconnectBrowser(userId: string) {
  if (activeSocket && activeUserId === userId) activeSocket.close(4001, 'pairing key changed');
}

/** Which run a command belongs to: the extension keeps each run's tabs together in their own tab group. */
export interface BrowserSession { id: string; title: string }

export function sendBrowserCommand(command: string, args: Record<string, any> = {}, timeoutMs = 30000, session?: BrowserSession): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) {
      return reject(new Error('Browser extension is not connected. Install the Synapse Browser Control extension and connect it to this server.'));
    }
    const id = randomBytes(6).toString('hex');
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Browser command "${command}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    activeSocket.send(JSON.stringify({ type: 'command', id, command, args, session }));
  });
}
