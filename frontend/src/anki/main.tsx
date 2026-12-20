import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { addNote, connect, fieldsFor } from './client'
import { buildNote, choices, defaultMapping, labels, preview, type Draft, type Mapping } from './note'
import './editor.css'

const initial = new URLSearchParams(location.hash.slice(1))
history.replaceState(null, '', location.pathname)
const empty: Draft = {
  expression: initial.get('expression') || '', reading: '', meaning: '', partOfSpeech: '',
  sentence: '', translation: '', source: initial.get('source') || ''
}

export function Editor() {
  const [draft, setDraft] = useState(empty)
  const [library, setLibrary] = useState<{ decks: string[], models: string[] }>()
  const [deck, setDeck] = useState('')
  const [model, setModel] = useState('')
  const [fields, setFields] = useState<string[]>([])
  const [mapping, setMapping] = useState<Mapping[]>([])
  const [tags, setTags] = useState('yomitomo')
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [sample, setSample] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setBusy('Connecting…')
    setLibrary(undefined)
    setFields([])
    setError('')
    Promise.all([connect(), chrome.storage.local.get(['ankiDeck', 'ankiModel', 'ankiTags'])])
      .then(([data, prefs]) => {
        if (!active) return
        setLibrary(data)
        setDeck(data.decks.includes(prefs.ankiDeck) ? prefs.ankiDeck : data.decks[0])
        setModel(data.models.includes(prefs.ankiModel) ? prefs.ankiModel :
          data.models.includes('Basic') ? 'Basic' : data.models[0])
        setTags(prefs.ankiTags ?? 'yomitomo')
      })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy('') })
    return () => { active = false }
  }, [attempt])

  useEffect(() => {
    if (!library || !model) return
    let active = true
    const key = 'ankiFields:' + model
    setBusy('Loading fields…')
    setError('')
    setFields([])
    Promise.all([fieldsFor(model), chrome.storage.local.get(key)])
      .then(([names, prefs]) => {
        if (!active) return
        setFields(names)
        setMapping(names.map((name, i) => {
          const saved = prefs[key]?.[name]
          return Object.prototype.hasOwnProperty.call(choices, saved) ? saved : defaultMapping(name, i)
        }))
      })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy('') })
    return () => { active = false }
  }, [library, model])

  useEffect(() => {
    if (!fields.length) return
    chrome.storage.local.set({
      ankiDeck: deck, ankiModel: model, ankiTags: tags,
      ['ankiFields:' + model]: Object.fromEntries(fields.map((name, i) => [name, mapping[i]]))
    }).catch(() => setError('Could not save Anki preferences.'))
  }, [deck, model, fields, mapping, tags])

  const rows: [string, string][] = fields.map((name, i) => [name, preview(draft, mapping[i])])
  const unsupported = ['Cloze', 'Image Occlusion'].includes(model)

  const missingAnswer = mapping.includes('summary') && !draft.meaning.trim()

  async function generate() {
    setBusy('Generating…')
    setError('')
    setStatus('')
    try {
      const response = await fetch('http://127.0.0.1:5000/api/vocabulary', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expression: draft.expression }), signal: AbortSignal.timeout(25000)
      }).catch(() => { throw new Error('Start npm run dev for generation, or fill in the fields manually.') })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Generation failed.')
      if (data.mock && draft.expression.trim() !== '仕方がない') {
        throw new Error('Mock mode only generates a sample for 仕方がない. Enter that expression or fill in the fields manually.')
      }
      setDraft({ ...draft, ...data.card })
      setSample(data.mock)
      setStatus('Review the generated fields before adding.')
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy('') }
  }

  async function save() {
    setBusy('Checking and adding…')
    setError('')
    setStatus('')
    try {
      const id = await addNote(buildNote(deck, model, rows, tags))
      setStatus(`Added note ${id} to ${deck}.`)
      setSaved(true)
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy('') }
  }

  return <>
    <header>
      <div><small>YOMITOMO</small><h1>New Anki note</h1></div>
      <button disabled={!!busy || saved} onClick={() => setAttempt(attempt + 1)}>
        <i className={library ? 'online' : ''} />{library ? 'Connected · Refresh' : 'Reconnect'}
      </button>
    </header>
    <main>
      <fieldset disabled={!!busy || saved}>
        <section className="pair">
          <label>Deck<select value={deck} onChange={e => setDeck(e.target.value)}>
            {library?.decks.map(d => <option key={d}>{d}</option>)}
          </select></label>
          <label>Note type<select value={model} onChange={e => { if (e.target.value !== model) { setFields([]); setModel(e.target.value) } }}>
            {library?.models.map(m => <option key={m}>{m}</option>)}
          </select></label>
        </section>
        <section>
          <div className="line"><h2>Vocabulary</h2>
            <button onClick={generate} disabled={!draft.expression.trim()} title="Replace reading, meaning and example fields">Generate with AI</button>
          </div>
          {sample && <p>Mock sample · Adding this note will write to your real Anki collection.</p>}
          <div className="pair">
            {(Object.keys(labels) as (keyof Draft)[]).map(key =>
              <label key={key} className={['sentence', 'translation', 'source'].includes(key) ? 'wide' : ''}>
                {labels[key]}
                <textarea rows={key === 'sentence' ? 2 : 1} value={draft[key]}
                  maxLength={key === 'expression' ? 1000 : undefined}
                  onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
              </label>)}
            <label className="wide">Tags · separate with spaces<input value={tags} onChange={e => setTags(e.target.value)} /></label>
          </div>
        </section>
        <section>
          <h2>Field mapping &amp; preview</h2>
          {unsupported ? <p>Choose a text note type such as Basic. This editor does not create cloze or image masks.</p> :
            rows.map(([name, value], i) => <div className="row" key={name}>
              <label>{name}<select value={mapping[i]} onChange={e =>
                setMapping(mapping.map((m, j) => i === j ? e.target.value as Mapping : m))}>
                {Object.entries(choices).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
              <div className="preview">{value || 'Empty'}</div>
            </div>)}
          {!fields.length && <p>Connect to Anki to load the note fields.</p>}
        </section>
      </fieldset>
    </main>
    <footer>
      <div role="status" className={error ? 'error' : ''}>{busy || error || status ||
        (missingAnswer ? 'Enter a meaning for the combined answer.' : !rows[0]?.[1] ? 'Fill in the first mapped field.' : 'Review the fields before adding.')}</div>
      {saved ? <button className="primary" onClick={() => window.close()}>Done</button> :
        <button className="primary" onClick={save}
          disabled={!!busy || unsupported || missingAnswer || !rows[0]?.[1] || !draft.expression.trim()}>Add to Anki</button>}
    </footer>
  </>
}

createRoot(document.getElementById('root')!).render(<Editor />)
