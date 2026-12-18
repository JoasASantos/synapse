/**
 * WebSocket bridge for the Synapse Browser Control extension.
 *
 * The extension connects here and receives commands from running workflow
 * agents. Each command gets an id; the extension replies with { type:'result', id, result|error }.
 */
import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';

interface PendingRequest {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let activeSocket: WebSocket | null = null;
const pending = new Map<string, PendingRequest>();

export function attachBrowserBridge(server: Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    if (url.pathname !== '/ws/browser') return;
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    if (activeSocket && activeSocket.readyState <= WebSocket.OPEN) {
      activeSocket.close(1000, 'replaced');
    }
    activeSocket = ws;
    console.log('[browser-bridge] extension connected');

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
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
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

export function browserConnected(): boolean {
  return !!activeSocket && activeSocket.readyState === WebSocket.OPEN;
}

export function sendBrowserCommand(command: string, args: Record<string, any> = {}, timeoutMs = 30000): Promise<unknown> {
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
    activeSocket.send(JSON.stringify({ type: 'command', id, command, args }));
  });
}
