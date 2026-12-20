import { useState } from 'react'
import { languages } from '../languages'
import { parseTSV, sources, type Code, type Imports } from './engine'

export function DictionarySettings({ imports }: { imports: Imports }) {
  const [code, setCode] = useState<Code>('ja')
  const [status, setStatus] = useState('')
  async function update(file?: File) {
    try {
      const next = { ...imports }
      if (file) {
        if (file.size > 1024 * 1024) throw new Error('Maximum file size is 1 MiB.')
        const data = await file.text()
        const count = parseTSV(data, code).size
        next[code] = data
        await chrome.storage.local.set({ dictionaries: next })
        setStatus('Imported ' + count + ' words.')
      } else {
        delete next[code]
        await chrome.storage.local.set({ dictionaries: next })
        setStatus('Personal list removed.')
      }
    } catch (error) { setStatus((error as Error).message) }
  }
  return <details className="dictionarySettings">
    <summary>Offline dictionaries</summary>
    <p>Hold Shift and hover over a word on the page. Definitions are in English.</p>
    <a href="/dictionaries/sources.html" target="_blank" rel="noreferrer">Sources &amp; licenses ↗</a>
    <label>Personal word list<select value={code} onChange={e => {setCode(e.target.value as Code); setStatus('')}}>
      {(Object.keys(sources) as Code[]).map(k => <option key={k} value={k}>{languages[k].name} · {sources[k]}</option>)}
    </select></label>
    <p>UTF-8 TSV, up to 1 MiB. Each row needs a word, reading and definition. Part of speech is optional. Import replaces this language’s personal list.</p>
    <input type="file" accept=".tsv,.txt" aria-label="Import word list" onChange={e => {
      const file = e.target.files?.[0]
      if (file) update(file)
      e.target.value = ''
    }} />
    {imports[code] && <button onClick={() => update()}>Remove personal list</button>}
    <p role="status">{status}</p>
  </details>
}
