// Only observe selections while the side panel is attached to this tab.
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'reader') return;
  let timer;
  function capture() {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed ||
        document.activeElement?.matches('input,textarea,[contenteditable=true]')) return;
    const expression = selection.toString().trim().slice(0, 1000);
    if (!expression) return;
    const range = selection.getRangeAt(0);
    const parent = range.startContainer.parentElement;
    const block = parent?.closest('p,li,blockquote,td,h1,h2,h3,h4,div') || parent;
    let sentence = '';
    if (block && block.contains(range.endContainer) && block.textContent.length <= 30000) {
      const prefix = document.createRange();
      prefix.selectNodeContents(block);
      prefix.setEnd(range.startContainer, range.startOffset);
      const start = prefix.toString().length;
      const text = block.textContent;
      const before = text.slice(Math.max(0, start - 400), start).split(/[。！？!?؟।\n]|\.\s/).pop();
      const end = start + range.toString().length;
      const after = /[。！？!?؟।\n]|\.(?=\s|$)/.test(range.toString().slice(-1))
        ? '' : text.slice(end, end + 400).match(/^.*?(?:[。！？!?؟।]|\.(?=\s|$)|$)/)?.[0] || '';
      const context = (before + range.toString() + after).trim();
      if (context !== expression && context.length <= 1000) sentence = context;
    }
    port.postMessage({ expression, sentence, source: location.origin + location.pathname });
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(capture, 150);
  }
  capture();
  document.addEventListener('selectionchange', schedule);
  port.onDisconnect.addListener(() => {
    clearTimeout(timer);
    document.removeEventListener('selectionchange', schedule);
  });
});
