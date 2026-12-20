import { useEffect, useState } from 'react'
import { FiCommand } from 'react-icons/fi'

export function Shortcuts({ japanese = false }: { japanese?: boolean }) {
  const [open, setOpen] = useState(false)
  const [keys, setKeys] = useState<Record<string, string>>({})
  const [floating, setFloating] = useState(true)
  useEffect(() => {
    chrome.commands?.getAll().then(list => {
      setKeys(Object.fromEntries(list.map(c => [c.name, c.shortcut])))
    })
    chrome.storage?.local.get(['seenShortcuts', 'floating']).then(prefs => {
      setOpen(!prefs.seenShortcuts)
      setFloating(prefs.floating !== false)
    })
  }, [])
  function toggle() {
    if (open) chrome.storage?.local.set({ seenShortcuts: true })
    setOpen(!open)
  }
  const inactive = japanese ? '未設定' : 'Unassigned'
  const items = [
    ['Shift', japanese ? '押しながら単語にカーソルを合わせる' : 'Hold while hovering over a word'],
    ['Esc', japanese ? 'ツールチップを閉じる' : 'Dismiss the tooltip'],
    [keys.toggle_overlay || inactive, japanese ? 'サイドパネル' : 'Reading panel'],
    [keys._execute_action || inactive, japanese ? 'ポップアップ' : 'Extension popup'],
    ['Enter', japanese ? '送信' : 'Send chat message'],
    ['Shift + Enter', japanese ? '改行' : 'New line in chat']
  ]
  return <div className="shortcuts">
    <button className="guideToggle" aria-expanded={open} onClick={toggle}><FiCommand />
      {japanese ? 'ショートカット' : 'Shortcuts'} <span>{open ? '−' : '+'}</span>
    </button>
    {open && <div className="guideBody">
      <p>{japanese ? 'Shiftを押したまま、日本語・中国語・韓国語の単語にカーソルを合わせてください。' :
        'Try Shift-hover on Japanese, Mandarin or Korean text. It works even with the panel closed.'}</p>
      {items.map(([key, label]) => <div className="between" key={label}><span>{label}</span><kbd>{key}</kbd></div>)}
      <label><input type="checkbox" checked={floating} onChange={e => {
        setFloating(e.target.checked)
        chrome.storage?.local.set({ floating: e.target.checked })
      }} />{japanese ? 'ツールチップを表示' : 'Show floating definitions'}</label>
      <div className="between">
        <button onClick={() => chrome.tabs.create({ url:'chrome://extensions/shortcuts' })}>{japanese ? 'キーを変更' : 'Edit Chrome keys'}</button>
        <button className="primary" onClick={toggle}>{japanese ? '閉じる' : 'Got it'}</button>
      </div>
    </div>}
  </div>
}
