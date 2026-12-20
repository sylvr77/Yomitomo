import { candidates, createEngine, sources, type Code } from './dictionary/engine'
import { accents } from './dictionary/pitch'

const engine = createEngine(async code => {
  const response = await fetch(chrome.runtime.getURL('dictionaries/' + code + '.bin'))
  if (!response.ok) throw new Error('Dictionary missing')
  return response.arrayBuffer()
})

let configured: Promise<void> | undefined
chrome.storage.onChanged.addListener(changes => {
  if (changes.dictionaries) configured = undefined
})

async function tooltip(text: string, offset: number) {
  configured ??= chrome.storage.local.get('dictionaries').then(p => engine.configure(p.dictionaries ?? {}))
  await configured
  const { languages, dark } = await chrome.storage.local.get(['languages', 'dark'])
  const codes = candidates(text[offset], text, languages?.learning ?? 'auto')
  const results = await Promise.all(codes.map(async (language: Code) => {
    const term = await engine.underPointer(text, offset, language)
    const [match] = await engine.lookup(term, [language])
    if (!match) return
    const pitch = language === 'ja' ? await accents(match.head, match.reading).catch(() => []) : []
    return { ...match, pitch, source: match.custom ? 'Personal list' : sources[language] }
  }))
  const length = Math.max(0, ...results.map(r => r?.surface.length ?? 0))
  return { dark, matches: results.filter(r => r && r.surface.length === length) }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type !== 'tooltip' || !sender.tab || typeof message.text !== 'string' ||
      message.text.length > 32 || !Number.isInteger(message.offset)) return
  tooltip(message.text, message.offset).then(respond, () => respond({ matches: [] }))
  return true
})

// Native side panels belong to a browser window, including when the active tab changes.
const openWindows = new Set<number>()
type PanelEvent = { addListener: (listener: (info: { windowId: number }) => void) => void }
const panel = chrome.sidePanel as typeof chrome.sidePanel & {
  onOpened?: PanelEvent, onClosed?: PanelEvent, close?: (options: { windowId: number }) => Promise<void>
}
panel.onOpened?.addListener(({ windowId }) => openWindows.add(windowId))
panel.onClosed?.addListener(({ windowId }) => openWindows.delete(windowId))
chrome.commands.onCommand.addListener((command: string, tab?: chrome.tabs.Tab) => {
  if (command !== 'toggle_overlay' || !tab) return;
  const windowId = tab.windowId;
  if (openWindows.has(windowId) && panel.close) {
    panel.close({ windowId });
  } else {
    chrome.sidePanel.open({ windowId });
  }
});
