const dot = document.getElementById('dot');
const statusText = document.getElementById('statusText');
const serverUrlInput = document.getElementById('serverUrl');
const tokenInput = document.getElementById('token');

function refresh() {
  chrome.runtime.sendMessage({ type: 'getStatus' }, (res) => {
    if (chrome.runtime.lastError || !res) {
      statusText.textContent = 'Extension error';
      return;
    }
    dot.classList.toggle('on', res.connected);
    statusText.textContent = res.connected ? 'Connected' : res.needsKey ? 'Paste your pairing key (Synapse → Settings → Browser Extension)' : 'Disconnected';
    if (!serverUrlInput.value) serverUrlInput.value = res.serverUrl || '';
  });
}

chrome.storage.local.get(['serverUrl', 'token'], (cfg) => {
  serverUrlInput.value = cfg.serverUrl || 'ws://127.0.0.1:8787/ws/browser';
  tokenInput.value = cfg.token || '';
  refresh();
});

document.getElementById('connectBtn').addEventListener('click', () => {
  chrome.runtime.sendMessage({
    type: 'configure',
    serverUrl: serverUrlInput.value.trim(),
    token: tokenInput.value.trim(),
  }, () => {
    setTimeout(refresh, 1000);
  });
});

document.getElementById('disconnectBtn').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'disconnect' }, refresh);
});
