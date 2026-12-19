/**
 * Synapse Browser Control — background service worker.
 *
 * Maintains a WebSocket connection to the Synapse API server and executes
 * browser-control commands (navigate, read_page, click, screenshot, etc.)
 * on behalf of running workflows.
 *
 * Compatible with Chrome (Manifest V3) and Firefox (Manifest V3).
 */

let ws = null;
let serverUrl = 'ws://127.0.0.1:8787/ws/browser';
let token = '';
let reconnectTimer = null;

// ---------------------------------------------------------------- storage

let authFailed = false;

async function loadConfig() {
  const cfg = await chrome.storage.local.get(['serverUrl', 'token']);
  if (cfg.serverUrl) serverUrl = cfg.serverUrl;
  if (cfg.token) token = cfg.token;
  // The .zip from Settings comes paired: take its server address and pairing key on first use.
  if (!token) {
    try {
      const bundled = await (await fetch(chrome.runtime.getURL('config.json'))).json();
      if (bundled.serverUrl) serverUrl = bundled.serverUrl;
      if (bundled.token) token = bundled.token;
      await chrome.storage.local.set({ serverUrl, token });
    } catch {} // a folder loaded by hand has no config.json: paste the key in the popup
  }
}

// ---------------------------------------------------------------- WebSocket

function connect() {
  if (ws && ws.readyState <= WebSocket.OPEN) return;
  clearTimeout(reconnectTimer);

  const url = token ? `${serverUrl}?token=${encodeURIComponent(token)}` : serverUrl;
  ws = new WebSocket(url);
  let opened = false;

  ws.onopen = () => {
    opened = true;
    authFailed = false;
    console.log('[synapse] connected to', serverUrl);
    setBadge('ON', '#22c55e');
    send({ type: 'hello', agent: 'synapse-extension', version: chrome.runtime.getManifest().version });
  };

  ws.onmessage = async (evt) => {
    let msg;
    try { msg = JSON.parse(evt.data); } catch { return; }
    if (msg.type === 'version') return maybeUpdate(msg.latest);
    if (msg.type === 'task:update') return taskUpdate(msg);
    if (msg.type === 'command') {
      try {
        const result = await executeCommand(msg.command, msg.args || {}, msg.session || null);
        send({ type: 'result', id: msg.id, result });
      } catch (e) {
        send({ type: 'result', id: msg.id, error: e.message });
      }
    }
  };

  ws.onclose = (e) => {
    console.log('[synapse] disconnected');
    ws = null;
    // Refused before opening, or told the key changed: a missing or wrong pairing key. Wait to be configured.
    if (!token || e.code === 4001) {
      authFailed = true;
      setBadge('KEY', '#f59e0b');
      return;
    }
    if (!opened) authFailed = true;
    setBadge(authFailed ? 'KEY' : 'OFF', authFailed ? '#f59e0b' : '#6b7280');
    reconnectTimer = setTimeout(connect, authFailed ? 30000 : 5000);
  };

  ws.onerror = () => ws?.close();
}

function send(obj) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

function disconnect() {
  clearTimeout(reconnectTimer);
  if (ws) { ws.onclose = null; ws.close(); ws = null; }
  setBadge('OFF', '#6b7280');
}

function setBadge(text, color) {
  chrome.action.setBadgeText({ text }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ color }).catch(() => {});
}

// ---------------------------------------------------------------- self-update
// Synapse tells the extension which version ships in its folder. Loaded unpacked from that folder (the
// recommended install), the extension reloads itself to pick up new files: no reinstall.

const newer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

async function maybeUpdate(latest) {
  const mine = chrome.runtime.getManifest().version;
  if (!latest || !newer(latest, mine)) return chrome.storage.local.remove('updateAvailable');
  let self = null;
  try { self = await chrome.management.getSelf(); } catch {}
  if (self?.installType === 'development') {
    console.log(`[synapse] updating ${mine} → ${latest}`);
    chrome.runtime.reload();
    return;
  }
  // Installed some other way (e.g. from a .zip folder elsewhere): say so in the popup.
  await chrome.storage.local.set({ updateAvailable: latest });
}

// ---------------------------------------------------------------- tasks from the task bar
// The task bar (task.html) sends a prompt; Synapse plans and runs it as a chat and streams progress back.

const TASK_KEY = 'synapseTask';

async function startTask({ prompt, tabId, followUp }) {
  if (ws?.readyState !== WebSocket.OPEN) throw new Error('Not connected to Synapse');
  let tab = null;
  if (tabId) {
    try {
      const t = await chrome.tabs.get(tabId);
      if (/^https?:/.test(t.url || '')) tab = { id: t.id, url: t.url, title: t.title };
    } catch {}
  }
  const prev = (await chrome.storage.session.get(TASK_KEY))[TASK_KEY];
  const id = 't' + Date.now().toString(36);
  const task = { id, prompt, tab, sessionId: followUp ? prev?.sessionId : undefined, updates: [], stage: 'sent' };
  await chrome.storage.session.set({ [TASK_KEY]: task });
  send({ type: 'task', id, prompt, tab, sessionId: task.sessionId });
  return task;
}

async function taskUpdate(msg) {
  const task = (await chrome.storage.session.get(TASK_KEY))[TASK_KEY];
  if (!task || task.id !== msg.id) return;
  if (msg.sessionId) task.sessionId = msg.sessionId;
  if (msg.runId) task.runId = msg.runId;
  task.stage = msg.stage;
  task.updates = [...task.updates, { stage: msg.stage, text: msg.text, step: msg.step, at: Date.now() }].slice(-40);
  await chrome.storage.session.set({ [TASK_KEY]: task });
  chrome.runtime.sendMessage({ type: 'task:changed', task }).catch(() => {});
  if (['done', 'error'].includes(msg.stage)) setBadge(msg.stage === 'done' ? '✓' : '!', msg.stage === 'done' ? '#22c55e' : '#ef4444');
}

/** Synapse's web address, from the extension's server address. */
function webUrl(p = '') {
  try {
    const u = new URL(serverUrl);
    return `${u.protocol === 'wss:' ? 'https:' : 'http:'}//${u.host}${p}`;
  } catch { return 'http://127.0.0.1:8787' + p; }
}

let taskWindowId = null;
/** The compact task bar, in its own small window, about the tab the person is on. */
async function openTaskBar() {
  let tab = null;
  try { [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); } catch {}
  if (taskWindowId != null) {
    try { await chrome.windows.update(taskWindowId, { focused: true }); return; } catch { taskWindowId = null; }
  }
  let left, top;
  try {
    const w = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
    left = Math.round(w.left + (w.width - 640) / 2);
    top = w.top + 90;
  } catch {}
  const win = await chrome.windows.create({ url: `task.html${tab?.id ? `?tab=${tab.id}` : ''}`, type: 'popup', width: 640, height: 200, ...(left != null ? { left, top } : {}) });
  taskWindowId = win.id;
}
chrome.windows.onRemoved.addListener((id) => { if (id === taskWindowId) taskWindowId = null; });
chrome.commands?.onCommand.addListener((c) => { if (c === 'open-task-bar') openTaskBar(); });

// ---------------------------------------------------------------- command dispatcher

async function executeCommand(cmd, args, session) {
  // Every command except listing and opening runs in a tab: the one asked for, else the run's own tab.
  if (!['tabs_list', 'tabs_create', 'tabs_close', 'tabs_find'].includes(cmd)) args = { ...args, tabId: await resolveTab(args, session, cmd === 'navigate') };
  switch (cmd) {
    case 'tabs_find':
      return findTabs(args, session);
    case 'use_tab': {
      const t = await chrome.tabs.get(args.tabId);
      return { id: t.id, url: t.url, title: t.title, note: 'This run now works on this tab; it stays where it is.' };
    }
    case 'tabs_list':
      return listTabs(args, session);
    case 'tabs_create':
      return createTab(args, session);
    case 'tabs_close':
      return closeTab(args, session);
    case 'navigate':
      return navigate(args);
    case 'read_page':
      return readPage(args);
    case 'click':
      return clickElement(args);
    case 'type':
      return typeText(args);
    case 'screenshot':
      return screenshot(args);
    case 'execute_js':
      return executeJs(args);
    case 'read_console':
      return readConsole(args);
    case 'get_page_text':
      return getPageText(args);
    case 'form_input':
      return formInput(args);
    case 'find':
      return findOnPage(args);
    default:
      throw new Error(`Unknown command: ${cmd}`);
  }
}

// ---------------------------------------------------------------- tab operations

// ---------------------------------------------------------------- run sessions
// Each run gets its own background tabs, kept together in a tab group named after the workflow. Which tabs
// belong to which run is kept in session storage, so it survives the service worker being put to sleep.

const SESSION_KEY = 'synapseSessions';
const canGroup = () => !!(chrome.tabs.group && chrome.tabGroups);

async function loadSessions() {
  const store = chrome.storage.session || chrome.storage.local;
  return (await store.get(SESSION_KEY))[SESSION_KEY] || {};
}

async function saveSessions(all) {
  const store = chrome.storage.session || chrome.storage.local;
  await store.set({ [SESSION_KEY]: all });
}

async function tabExists(id) {
  try { await chrome.tabs.get(id); return true; } catch { return false; }
}

/** The run's tabs that are still open (closed ones are forgotten). */
async function sessionOf(session) {
  if (!session?.id) return null;
  const all = await loadSessions();
  const s = all[session.id] || { title: session.title, tabs: [], current: null, groupId: null, adopted: [] };
  const alive = [];
  for (const id of s.tabs) if (await tabExists(id)) alive.push(id);
  s.tabs = alive;
  s.adopted = (s.adopted || []).filter((id) => alive.includes(id));
  if (!alive.includes(s.current)) s.current = alive[alive.length - 1] ?? null;
  s.title = session.title || s.title;
  return s;
}

async function storeSession(session, s) {
  const all = await loadSessions();
  all[session.id] = s;
  // Forget runs whose tabs are all gone.
  for (const [k, v] of Object.entries(all)) if (k !== session.id && !v.tabs?.length) delete all[k];
  await saveSessions(all);
}

/** Put a tab in the run's group (created on first use, collapsed so it stays out of the way). */
async function addToGroup(s, tabId) {
  if (!canGroup()) return;
  try {
    if (s.groupId != null) {
      try {
        await chrome.tabs.group({ groupId: s.groupId, tabIds: [tabId] });
        return;
      } catch { s.groupId = null; } // the group was closed: make a new one
    }
    const tab = await chrome.tabs.get(tabId);
    s.groupId = await chrome.tabs.group({ tabIds: [tabId], createProperties: { windowId: tab.windowId } });
    await chrome.tabGroups.update(s.groupId, { title: `Synapse · ${(s.title || 'run').slice(0, 40)}`, color: 'purple', collapsed: true });
  } catch (e) {
    console.warn('[synapse] tab group unavailable:', e.message);
  }
}

/** A new background tab for the run, in its group, in the window the person last used. */
async function openRunTab(session, s, url, active = false) {
  let windowId;
  try { windowId = (await chrome.windows.getLastFocused({ windowTypes: ['normal'] })).id; } catch {}
  const tab = await chrome.tabs.create({ url: url || 'about:blank', active: !!active, ...(windowId ? { windowId } : {}) });
  if (s) {
    s.tabs.push(tab.id);
    s.current = tab.id;
    await addToGroup(s, tab.id);
    if (session) await storeSession(session, s);
  }
  return tab;
}

/**
 * Which tab a command acts on: the tab it names, else the run's current tab, else a new background tab
 * for the run. Never the tab the person happens to be looking at.
 */
async function resolveTab(args, session, forNavigate) {
  if (args.tabId) {
    if (!(await tabExists(args.tabId))) throw new Error(`Tab ${args.tabId} is not open`);
    if (session) await adoptTab(session, args.tabId);
    return args.tabId;
  }
  if (!session) return activeTabId(); // a caller outside any run (older servers)
  const s = await sessionOf(session);
  if (s.current) return s.current;
  if (!forNavigate) throw new Error('This run has no open tab yet: use navigate with a url (it opens one in the background), or use_tab with a tabId from tabs_find.');
  // A tab of the person's that already shows this exact page is used where it is, instead of opening another.
  if (args.url) {
    const same = (await chrome.tabs.query({})).find((t) => t.url && sameUrl(t.url, args.url));
    if (same) return adoptTab(session, same.id);
  }
  return (await openRunTab(session, s, 'about:blank')).id;
}

const sameUrl = (a, b) => {
  try {
    const x = new URL(a), y = new URL(b);
    return x.origin === y.origin && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, '') && x.search === y.search;
  } catch { return false; }
};

/**
 * Work on a tab of the person's (named by the run, or the tab a task was typed on): it becomes the run's current
 * tab but stays where it is — not moved into the run's group — and the run may not close it.
 */
async function adoptTab(session, tabId) {
  const s = await sessionOf(session);
  if (!s.tabs.includes(tabId)) {
    s.tabs.push(tabId);
    s.adopted = [...new Set([...(s.adopted || []), tabId])];
  }
  s.current = tabId;
  await storeSession(session, s);
  return tabId;
}

/** Open tabs whose title or address contains the text (all of them without text). */
async function findTabs({ text = '' }, session) {
  const s = session ? await sessionOf(session) : null;
  const q = String(text).toLowerCase();
  return (await chrome.tabs.query({}))
    .filter((t) => !q || `${t.title} ${t.url}`.toLowerCase().includes(q))
    .slice(0, 30)
    .map((t) => ({ id: t.id, url: t.url, title: t.title, active: t.active, thisRun: !!s?.tabs.includes(t.id) }));
}

async function listTabs({ all = false } = {}, session) {
  const s = session ? await sessionOf(session) : null;
  const tabs = await chrome.tabs.query({});
  const mine = new Set(s?.tabs || []);
  return tabs
    .filter((t) => all || !s || mine.has(t.id))
    .map((t) => ({ id: t.id, url: t.url, title: t.title, thisRun: mine.has(t.id), current: s?.current === t.id, windowId: t.windowId }));
}

async function createTab({ url, active = false }, session) {
  const s = session ? await sessionOf(session) : null;
  const tab = await openRunTab(session, s, url, active);
  // The new tab may have finished loading before we start listening: check its status too.
  if (url) await waitForLoad(tab.id, 20000, true).catch(() => {});
  const t = await chrome.tabs.get(tab.id);
  return { id: t.id, url: t.url, title: t.title };
}

async function closeTab({ tabId }, session) {
  const s = session ? await sessionOf(session) : null;
  const id = tabId || s?.current;
  if (!id) throw new Error('No tab to close');
  // A run closes the tabs it opened, never the person's own tabs it was working on.
  if (s?.adopted?.includes(id)) throw new Error("That is the person's own tab: leave it open.");
  await chrome.tabs.remove(id);
  if (s) {
    s.tabs = s.tabs.filter((t) => t !== id);
    if (s.current === id) s.current = s.tabs[s.tabs.length - 1] ?? null;
    await storeSession(session, s);
  }
  return { ok: true };
}

// ---------------------------------------------------------------- navigation

async function navigate({ tabId, url }) {
  if (!url) throw new Error('navigate needs a url');
  const tid = tabId;
  // Already there (an adopted tab on this page): no reload, so nothing the person typed is lost.
  const cur = await chrome.tabs.get(tid);
  if (cur.url && sameUrl(cur.url, url) && cur.status === 'complete') return { id: tid, url: cur.url, title: cur.title };
  // Listen before navigating, so a fast page load is not missed.
  const loaded = waitForLoad(tid, 15000);
  await chrome.tabs.update(tid, { url });
  await loaded;
  const tab = await chrome.tabs.get(tid);
  return { id: tid, url: tab.url, title: tab.title };
}

function waitForLoad(tabId, timeout = 15000, checkNow = false) {
  return new Promise((resolve, reject) => {
    if (checkNow) chrome.tabs.get(tabId).then((t) => {
      if (t.status === 'complete') { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(listener); resolve(); }
    }, () => {});
    const timer = setTimeout(() => { chrome.tabs.onUpdated.removeListener(listener); reject(new Error('Navigation timed out')); }, timeout);
    function listener(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

// ---------------------------------------------------------------- page reading

async function readPage({ tabId, selector }) {
  const tid = tabId;
  const results = await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: (sel) => {
      const el = sel ? document.querySelector(sel) : document.body;
      if (!el) return { error: 'Element not found' };
      return {
        title: document.title,
        url: location.href,
        text: el.innerText?.slice(0, 50000),
        html: el.innerHTML?.slice(0, 50000),
      };
    },
    args: [selector || null],
  });
  return results[0]?.result || { error: 'Script failed' };
}

async function getPageText({ tabId }) {
  const tid = tabId;
  const results = await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: () => ({ title: document.title, url: location.href, text: document.body.innerText?.slice(0, 80000) }),
  });
  return results[0]?.result || { error: 'Script failed' };
}

// ---------------------------------------------------------------- interaction

async function clickElement({ tabId, selector }) {
  const tid = tabId;
  const results = await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: (sel) => {
      const el = document.querySelector(sel);
      if (!el) return { error: `No element matches "${sel}"` };
      el.click();
      return { ok: true, tag: el.tagName, text: el.innerText?.slice(0, 100) };
    },
    args: [selector],
  });
  return results[0]?.result || { error: 'Script failed' };
}

async function typeText({ tabId, selector, text, clear = false }) {
  const tid = tabId;
  const results = await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: (sel, txt, clr) => {
      const el = document.querySelector(sel);
      if (!el) return { error: `No element matches "${sel}"` };
      el.focus();
      if (clr) el.value = '';
      // Simulate typing via input events.
      const nativeSet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        || Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      if (nativeSet) nativeSet.call(el, (clr ? '' : el.value || '') + txt);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true };
    },
    args: [selector, text, clear],
  });
  return results[0]?.result || { error: 'Script failed' };
}

async function formInput({ tabId, selector, value }) {
  return typeText({ tabId, selector, text: value, clear: true });
}

async function findOnPage({ tabId, text }) {
  const tid = tabId;
  const results = await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: (q) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const hits = [];
      while (walker.nextNode()) {
        const n = walker.currentNode;
        if (n.textContent?.toLowerCase().includes(q.toLowerCase())) {
          const el = n.parentElement;
          hits.push({ tag: el?.tagName, selector: cssPath(el), text: n.textContent.trim().slice(0, 200) });
          if (hits.length >= 20) break;
        }
      }
      function cssPath(el) {
        if (!el) return '';
        const parts = [];
        while (el && el !== document.body) {
          let sel = el.tagName.toLowerCase();
          if (el.id) { parts.unshift(`#${el.id}`); break; }
          const cls = [...el.classList].filter(c => /^[a-zA-Z]/.test(c)).slice(0, 2).join('.');
          if (cls) sel += '.' + cls;
          parts.unshift(sel);
          el = el.parentElement;
        }
        return parts.join(' > ');
      }
      return { count: hits.length, hits };
    },
    args: [text],
  });
  return results[0]?.result || { error: 'Script failed' };
}

// ---------------------------------------------------------------- screenshot

async function screenshot({ tabId }) {
  const tid = tabId;
  // Firefox captures a background tab directly.
  if (typeof browser !== 'undefined' && browser.tabs?.captureTab) return { dataUrl: await browser.tabs.captureTab(tid, { format: 'png' }) };
  const tab = await chrome.tabs.get(tid);
  if (tab.active) return { dataUrl: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }) };
  // Chrome only captures what is shown: show the tab for a moment (without raising its window), then give the
  // person their tab back and fold the run's group again.
  const [previous] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
  await chrome.tabs.update(tid, { active: true });
  try {
    await new Promise((r) => setTimeout(r, 350));
    return { dataUrl: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }) };
  } finally {
    if (previous?.id && previous.id !== tid) await chrome.tabs.update(previous.id, { active: true }).catch(() => {});
    if (canGroup() && tab.groupId != null && tab.groupId >= 0) chrome.tabGroups.update(tab.groupId, { collapsed: true }).catch(() => {});
  }
}

// ---------------------------------------------------------------- JS execution

async function executeJs({ tabId, code }) {
  const tid = tabId;
  const results = await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: (c) => {
      try { return { result: String(eval(c)) }; } catch (e) { return { error: e.message }; }
    },
    args: [code],
  });
  return results[0]?.result || { error: 'Script failed' };
}

// ---------------------------------------------------------------- console (collected by content script)

const consoleLogs = new Map(); // tabId → string[]

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === 'console' && sender.tab?.id) {
    const logs = consoleLogs.get(sender.tab.id) || [];
    logs.push(`[${msg.level}] ${msg.text}`);
    if (logs.length > 200) logs.splice(0, logs.length - 200);
    consoleLogs.set(sender.tab.id, logs);
  }
});

async function readConsole({ tabId, pattern, clear = false }) {
  const tid = tabId;
  let logs = consoleLogs.get(tid) || [];
  if (pattern) {
    const re = new RegExp(pattern, 'i');
    logs = logs.filter(l => re.test(l));
  }
  if (clear) consoleLogs.delete(tid);
  return { logs: logs.slice(-100) };
}

// ---------------------------------------------------------------- helpers

async function activeTabId() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('No active tab');
  return tab.id;
}

// ---------------------------------------------------------------- lifecycle

chrome.runtime.onInstalled.addListener(() => {
  loadConfig().then(connect);
});

chrome.runtime.onStartup.addListener(() => {
  loadConfig().then(connect);
});

// Keep alive (service workers get killed after 30s of inactivity in MV3).
setInterval(() => {
  if (!token) return;
  if (!ws || ws.readyState !== WebSocket.OPEN) connect();
  else send({ type: 'ping' });
}, 25000);

// Messages from popup.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'getStatus') {
    chrome.storage.local.get('updateAvailable').then(({ updateAvailable }) =>
      sendResponse({ connected: ws?.readyState === WebSocket.OPEN, serverUrl, needsKey: !token || authFailed, version: chrome.runtime.getManifest().version, updateAvailable: updateAvailable || null, webUrl: webUrl() }));
    return true;
  }
  if (msg.type === 'task:open') {
    openTaskBar().then(() => sendResponse({ ok: true }), (e) => sendResponse({ error: e.message }));
    return true;
  }
  if (msg.type === 'task:start') {
    startTask(msg).then((task) => sendResponse({ task }), (e) => sendResponse({ error: e.message }));
    return true;
  }
  if (msg.type === 'task:get') {
    chrome.storage.session.get(TASK_KEY).then((r) => sendResponse({ task: r[TASK_KEY] || null, webUrl: webUrl() }));
    return true;
  }
  if (msg.type === 'open:synapse') {
    chrome.tabs.create({ url: webUrl(msg.path || '') });
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'configure') {
    serverUrl = msg.serverUrl || serverUrl;
    token = msg.token || '';
    chrome.storage.local.set({ serverUrl, token });
    disconnect();
    connect();
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'disconnect') {
    disconnect();
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === 'connect') {
    loadConfig().then(connect);
    sendResponse({ ok: true });
    return true;
  }
});
