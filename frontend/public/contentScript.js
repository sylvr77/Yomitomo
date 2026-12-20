// Only the isolated content script talks to the extension. No webpage messages.
const readers = new Set();
let floating, hoverTimer, request = 0;
let enabled = true;
chrome.storage.local.get('floating').then(p => { enabled = p.floating !== false; });
chrome.storage.onChanged.addListener(changes => {
  if (changes.floating) {
    enabled = changes.floating.newValue !== false;
    dismiss();
  }
});

function dismiss() {
  clearTimeout(hoverTimer);
  request++;
  floating?.remove();
  floating = undefined;
}

function showTooltip(rect, {matches, dark}) {
  if (!matches.length) return;
  const host = document.createElement('div');
  host.setAttribute('data-yomitomo-tooltip', '');
  host.style.cssText = 'all:initial!important;position:fixed!important;z-index:2147483647!important;pointer-events:none!important;';
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    aside { background:${dark ? '#202034' : '#fff'};color:${dark ? '#f3f1ff' : '#21223a'};
      width:min(324px, calc(100vw - 24px)); max-height:65vh; overflow:hidden; box-sizing:border-box;
      border:1px solid #9183d962; border-top:3px solid #7461df; border-radius:14px;
      padding:14px 16px; box-shadow:0 12px 36px #14132f33; font:14px/1.5 system-ui;overflow-wrap:anywhere }
    section+section { border-top:1px solid #9388cb55; margin-top:10px;padding-top:10px }
    b { font-size:21px; margin-right:8px }
    span { color:${dark ? '#c8c1ff' : '#5343bd'} }
    small { display:block; opacity:.8; font-size:11px; font-weight:600; margin-top:6px }
    p { margin:4px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden }
  `;
  const box = document.createElement('aside');
  box.setAttribute('role','tooltip');
  for (const m of matches) {
    const row = document.createElement('section');
    const add = (tag, text) => {
      const element = document.createElement(tag);
      element.textContent = text;
      row.append(element);
    };
    add('b', m.head);
    add('span', m.reading + (m.pitch.length ? ' [' + m.pitch.join(', ') + ']' : ''));
    add('p', m.meaning);
    add('small', [m.source, m.pos, m.pitch.length ? 'Pitch · Kanjium' : ''].filter(Boolean).join(' · '));
    box.append(row);
  }
  root.append(style, box);
  document.documentElement.append(host);
  const bounds = box.getBoundingClientRect();
  const left = Math.max(8, Math.min(rect.left, innerWidth - bounds.width - 10));
  const top = rect.bottom + 12 + bounds.height < innerHeight ? rect.bottom + 12 : Math.max(8, rect.top - bounds.height - 12);
  host.style.setProperty('left', left + 'px', 'important');
  host.style.setProperty('top', top + 'px', 'important');
  floating = host;
}

async function lookup(range) {
  const node = range.startContainer;
  const start = range.startOffset;
  const text = node.data.slice(Math.max(0, start - 8), start + 16);
  const id = ++request;
  const rect = range.getBoundingClientRect();
  try {
    const result = await chrome.runtime.sendMessage({ type: 'tooltip', text, offset: Math.min(8, start) });
    if (result && id === request) showTooltip(rect, result);
  } catch { /* A reloaded extension needs a page refresh. */ }
}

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
  readers.add(capture);
  capture();
  document.addEventListener('selectionchange', schedule);
  port.onDisconnect.addListener(() => {
    clearTimeout(timer);
    readers.delete(capture);
    document.removeEventListener('selectionchange', schedule);
  });
});


function onMove(event) {
  dismiss();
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
        for (const capture of readers) capture(range);
        if (enabled) lookup(range);
        break;
      }
    }
  }, 180);
}
document.addEventListener('mousemove', onMove);

document.addEventListener('keyup', e => { if (e.key === 'Shift') dismiss(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') dismiss(); });
document.addEventListener('mouseleave', dismiss);
window.addEventListener('scroll', dismiss, true);
window.addEventListener('blur', dismiss);
window.addEventListener('resize', dismiss);
