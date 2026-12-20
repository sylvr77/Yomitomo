// Only observe selections while the side panel is attached to this tab.
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'reader') return;
  let timer;
  function capture(pointer) {
    const selection = window.getSelection();
    if (!pointer && (!selection?.rangeCount || selection.isCollapsed ||
        document.activeElement?.matches('input,textarea,[contenteditable=true]'))) return;
    const range = pointer || selection.getRangeAt(0);
    const expression = range.toString().trim().slice(0, 1000);
    if (!expression) return;
    let hover;
    const parent = range.startContainer.parentElement;
    const block = parent?.closest('p,li,blockquote,td,h1,h2,h3,h4,div') || parent;
    let sentence = '';
    if (block && block.contains(range.endContainer) && block.textContent.length <= 30000) {
      const prefix = document.createRange();
      prefix.selectNodeContents(block);
      prefix.setEnd(range.startContainer, range.startOffset);
      const start = prefix.toString().length;
      const text = block.textContent;
      if (pointer) hover = { text: text.slice(Math.max(0, start-8), start+16), offset: Math.min(start, 8) };
      const before = text.slice(Math.max(0, start - 400), start).split(/[。！？!?؟।\n]|\.\s/).pop();
      const end = start + range.toString().length;
      const after = /[。！？!?؟।\n]|\.(?=\s|$)/.test(range.toString().slice(-1))
        ? '' : text.slice(end, end + 400).match(/^.*?(?:[。！？!?؟।]|\.(?=\s|$)|$)/)?.[0] || '';
      const context = (before + range.toString() + after).trim();
      if ((pointer || context !== expression) && context.length <= 1000) sentence = context;
    }
    port.postMessage({ expression, sentence, hover, source: location.origin + location.pathname });
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(capture, 150);
  }
  // Shift-hover is local and never changes the webpage's actual selection.
  let hoverTimer;
  function onMove(event) {
    clearTimeout(hoverTimer);
    if (!event.isTrusted || !event.shiftKey || event.buttons ||
        event.target.closest('input,textarea,[contenteditable]')) return;
    const { clientX: x, clientY: y } = event;
    hoverTimer = setTimeout(() => {
      const caret = document.caretRangeFromPoint(x, y);
      if (!caret || caret.startContainer.nodeType !== Node.TEXT_NODE) return;
      const node = caret.startContainer;
      for (const i of [caret.startOffset, caret.startOffset - 1]) {
        if (i < 0 || i >= node.length || !/[ぁ-ヿ가-힣\p{Script=Han}]/u.test(node.data[i])) continue;
        const range = new Range();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rect = range.getBoundingClientRect();
        if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
          capture(range);
          break;
        }
      }
    }, 180);
  }
  document.addEventListener('mousemove', onMove);
  capture();
  document.addEventListener('selectionchange', schedule);
  port.onDisconnect.addListener(() => {
    clearTimeout(timer);
    clearTimeout(hoverTimer);
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('selectionchange', schedule);
  });
});
