import { defaults, source } from '../languages'
import { createRoot } from 'react-dom/client'
import { Editor } from './Editor'
import { emptyDraft } from './vocabulary'
import './editor.css'

const params = new URLSearchParams(location.hash.slice(1))
history.replaceState(null, '', location.pathname)
const initial = { ...emptyDraft }
for (const key of Object.keys(initial) as (keyof typeof initial)[]) initial[key] = params.get(key) || ''
async function render() {
  const { languages } = await chrome.storage.local.get('languages')
  const key = params.get('clip')
  const initialClip = key?.startsWith('clip:') ? (await chrome.storage.session.get(key))[key] : undefined
  if (key && initialClip) await chrome.storage.session.remove(key)
  const preferences = { ...defaults, ...languages }
  const language = source(params.get('language') ?? preferences.learning)
  createRoot(document.getElementById('root')!).render(
    <Editor initialClip={initialClip} initial={initial} language={language} preferences={preferences} mock={params.get('mock') === 'true'} />
  )
}
render()
