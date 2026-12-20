import { Shortcuts } from './Shortcuts'
import { useEffect, useState } from 'react'
import { FiArrowRight, FiLayers } from 'react-icons/fi'
import { openEditor } from './anki/save'
import { emptyDraft } from './anki/vocabulary'
import { connect } from './anki/client'

export default function Popup() {
  const [jp, setJp] = useState(false)
  const [status, setStatus] = useState('…')
  const [error, setError] = useState('')
  useEffect(() => {
    chrome.storage?.local.get('jp').then(p => setJp(!!p.jp))
    connect().then(() => setStatus('Connected'), () => setStatus('Offline'))
  }, [])
  async function open(reader: boolean) {
    try {
      if (reader) {
        const win = await chrome.windows.getCurrent()
        if (win.id === undefined) throw new Error()
        await chrome.sidePanel.open({ windowId: win.id })
      } else await openEditor(emptyDraft)
      window.close()
    } catch { setError('Reload Yomitomo in Chrome and try again.') }
  }
  return <div className="popup">
    <div className="between"><div className="brand"><img src="/icons/yomitomo-48.png" width="34" height="34" alt="" /> Yomitomo</div>
      <button onClick={() => {setJp(!jp); chrome.storage?.local.set({ jp: !jp })}}>{jp ? 'EN' : '日本語'}</button></div>
    <p>{jp ? '単語を調べて、質問して、Anki に保存。' : 'Look up words, ask questions and save what you learn.'}</p>
    <button className="primary full" onClick={() => open(true)}>{jp ? '読み友を開く' : 'Open Yomitomo'} <FiArrowRight /></button>
    <button className="full" onClick={() => open(false)}><FiLayers />{jp ? 'Anki に追加' : 'New Anki note'}</button>
    <div className="between info"><span><i className={status === 'Connected' ? 'online' : ''} />Anki · {status}</span></div>
    <Shortcuts japanese={jp} />
    {error && <p className="error">{error}</p>}
  </div>
}
