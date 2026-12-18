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
let managedTabs = new Set();

// ---------------------------------------------------------------- storage

async function loadConfig() {
  const cfg = await chrome.storage.local.get(['serverUrl', 'token']);
  if (cfg.serverUrl) serverUrl = cfg.serverUrl;
  if (cfg.token) token = cfg.token;
}

// ---------------------------------------------------------------- WebSocket

function connect() {
  if (ws && ws.readyState <= WebSocket.OPEN) return;
  clearTimeout(reconnectTimer);

  const url = token ? `${serverUrl}?token=${encodeURIComponent(token)}` : serverUrl;
  ws = new WebSocket(url);

  ws.onopen = () => {
    console.log('[synapse] connected to', serverUrl);
    setBadge('ON', '#22c55e');
    send({ type: 'hello', agent: 'synapse-extension', version: chrome.runtime.getManifest().version });
  };

  ws.onmessage = async (evt) => {
    let msg;
    try { msg = JSON.parse(evt.data); } catch { return; }
    if (msg.type === 'command') {
      try {
        const result = await executeCommand(msg.command, msg.args || {});
        send({ type: 'result', id: msg.id, result });
      } catch (e) {
        send({ type: 'result', id: msg.id, error: e.message });
      }
    }
  };

  ws.onclose = () => {
    console.log('[synapse] disconnected');
    setBadge('OFF', '#6b7280');
    ws = null;
    reconnectTimer = setTimeout(connect, 5000);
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

// ---------------------------------------------------------------- command dispatcher

async function executeCommand(cmd, args) {
  switch (cmd) {
    case 'tabs_list':
      return listTabs();
    case 'tabs_create':
      return createTab(args);
    case 'tabs_close':
      return closeTab(args);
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

async function listTabs() {
  const tabs = await chrome.tabs.query({});
  return tabs.map(t => ({ id: t.id, url: t.url, title: t.title, active: t.active, windowId: t.windowId }));
}

async function createTab({ url, active = true }) {
  const tab = await chrome.tabs.create({ url: url || 'about:blank', active });
  managedTabs.add(tab.id);
  return { id: tab.id, url: tab.url, title: tab.title };
}

async function closeTab({ tabId }) {
  await chrome.tabs.remove(tabId);
  managedTabs.delete(tabId);
  return { ok: true };
}

// ---------------------------------------------------------------- navigation

async function navigate({ tabId, url }) {
  const tid = tabId || (await activeTabId());
  await chrome.tabs.update(tid, { url });
  // Wait for load.
  await waitForLoad(tid, 15000);
  const tab = await chrome.tabs.get(tid);
  return { id: tid, url: tab.url, title: tab.title };
}

function waitForLoad(tabId, timeout = 15000) {
  return new Promise((resolve, reject) => {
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
  const tid = tabId || (await activeTabId());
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
  const tid = tabId || (await activeTabId());
  const results = await chrome.scripting.executeScript({
    target: { tabId: tid },
    func: () => ({ title: document.title, url: location.href, text: document.body.innerText?.slice(0, 80000) }),
  });
  return results[0]?.result || { error: 'Script failed' };
}

// ---------------------------------------------------------------- interaction

async function clickElement({ tabId, selector }) {
  const tid = tabId || (await activeTabId());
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
  const tid = tabId || (await activeTabId());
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
  const tid = tabId || (await activeTabId());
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
  const tid = tabId || (await activeTabId());
  // Focus the tab's window first.
  const tab = await chrome.tabs.get(tid);
  await chrome.windows.update(tab.windowId, { focused: true });
  await chrome.tabs.update(tid, { active: true });
  await new Promise(r => setTimeout(r, 300));
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  return { dataUrl };
}

// ---------------------------------------------------------------- JS execution

async function executeJs({ tabId, code }) {
  const tid = tabId || (await activeTabId());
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
  const tid = tabId || (await activeTabId());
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
  if (!ws || ws.readyState !== WebSocket.OPEN) connect();
  else send({ type: 'ping' });
}, 25000);

// Messages from popup.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'getStatus') {
    sendResponse({ connected: ws?.readyState === WebSocket.OPEN, serverUrl });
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
