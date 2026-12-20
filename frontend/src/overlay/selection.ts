import { useEffect, useState } from 'react'

export type Passage = { expression: string, sentence: string, source: string, hover?: { text: string, offset: number } }
export const blank = { expression: '', sentence: '', source: '' }

export function useSelection() {
  const [selection, setSelection] = useState(blank)
  const [locked, setLocked] = useState(false)
  useEffect(() => {
    if (locked || !chrome.tabs) return
    let port: chrome.runtime.Port | undefined
    let current: number | undefined
    let active = true
    let win: number | undefined
    function attach(id: number) {
      port?.disconnect()
      current = id
      port = chrome.tabs.connect(id, { name: 'reader' })
      port.onMessage.addListener(setSelection)
      port.onDisconnect.addListener(() => void chrome.runtime.lastError)
    }
    const activated = (info: chrome.tabs.TabActiveInfo) => {
      if (win === info.windowId) {
        setSelection(blank)
        attach(info.tabId)
      }
    }
    const updated = (id: number, change: chrome.tabs.TabChangeInfo) => {
      if (id !== current) return
      if (change.status === 'loading') setSelection(blank)
      if (change.status === 'complete') attach(id)
    }
    chrome.tabs.query({ currentWindow: true, active: true }).then(([tab]) => {
      if (!active || !tab?.id) return
      win = tab.windowId
      attach(tab.id)
    })
    chrome.tabs.onActivated.addListener(activated)
    chrome.tabs.onUpdated.addListener(updated)
    return () => {
      active = false
      port?.disconnect()
      chrome.tabs.onActivated.removeListener(activated)
      chrome.tabs.onUpdated.removeListener(updated)
    }
  }, [locked])
  return { selection, setSelection, locked, setLocked }
}
