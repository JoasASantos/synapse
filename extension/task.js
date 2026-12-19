// The task bar: type what to do; Synapse plans it into a workflow and runs it, and progress shows here.
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let tabId = Number(params.get('tab')) || null;
let current = null;

const input = $('prompt');
const fit = () => {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 96) + 'px';
  $('send').disabled = !input.value.trim();
};
input.addEventListener('input', fit);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send();
  }
});
$('send').addEventListener('click', send);
$('chipX').addEventListener('click', () => { tabId = null; showTab(null); });

async function showTab(id) {
  let t = null;
  if (id) try { t = await chrome.tabs.get(id); } catch {}
  const usable = t && /^https?:/.test(t.url || '');
  $('chip').style.display = usable ? '' : 'none';
  $('noTab').style.display = usable ? 'none' : '';
  if (usable) $('chipText').textContent = t.title || t.url;
  else tabId = null;
}

function grow() {
  // Let the window follow the log, within reason.
  const want = Math.min(520, Math.max(200, document.body.scrollHeight + 40));
  if (Math.abs(window.outerHeight - want) > 24) window.resizeTo(window.outerWidth, want);
}

function render(task) {
  current = task;
  const log = $('log');
  log.innerHTML = '';
  if (!task) return;
  const add = (text, cls = '') => {
    const d = document.createElement('div');
    d.className = 'line ' + cls;
    d.textContent = text;
    log.appendChild(d);
  };
  add('› ' + task.prompt, 'dim');
  for (const u of task.updates) add((u.step ? `${u.text} · ${u.step}` : u.text) || '', u.stage === 'done' ? 'done' : u.stage === 'error' ? 'error' : '');
  log.scrollTop = log.scrollHeight;
  const busy = !['done', 'error'].includes(task.stage);
  $('dot').className = 'dot ' + (busy ? 'run' : task.stage === 'done' ? 'ok' : 'bad');
  $('open').style.display = task.sessionId ? '' : 'none';
  $('followRow').style.display = task.sessionId && !busy ? '' : 'none';
  grow();
}

$('open').addEventListener('click', () => current?.sessionId && chrome.runtime.sendMessage({ type: 'open:synapse', path: `/chat/${current.sessionId}` }));

function send() {
  const prompt = input.value.trim();
  if (!prompt) return;
  const followUp = $('followRow').style.display !== 'none' && $('follow').checked;
  chrome.runtime.sendMessage({ type: 'task:start', prompt, tabId, followUp }, (r) => {
    if (r?.error) {
      render({ prompt, updates: [{ stage: 'error', text: r.error }], stage: 'error' });
      return;
    }
    input.value = '';
    fit();
    render(r.task);
  });
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'task:changed') render(msg.task);
});

showTab(tabId);
chrome.runtime.sendMessage({ type: 'task:get' }, (r) => r?.task && render(r.task));
