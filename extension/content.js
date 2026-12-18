// Synapse Browser Control — content script.
// Intercepts console output and forwards it to the background service worker.

(function () {
  const levels = ['log', 'warn', 'error', 'info', 'debug'];
  for (const level of levels) {
    const original = console[level];
    console[level] = function (...args) {
      try {
        const text = args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
        chrome.runtime.sendMessage({ type: 'console', level, text }).catch(() => {});
      } catch {}
      return original.apply(console, args);
    };
  }
})();
