import { AudioClip, type Clip } from './AudioClip'
import { LanguageSelect } from '../LanguageSettings'
import type { Preferences, Source } from '../languages'
import { mappingKey, profileKey, readProfile, readMapping } from './profile'
import { useEffect, useState } from 'react'
import { connect, fieldsFor, createJapaneseModel, japaneseModel } from './client'
import { mapFields, choices, validateDraft, labels, preview, type Draft, type Mapping } from './note'
import { generateVocabulary } from './vocabulary'
import { openEditor, submit } from './save'
import { Preview } from './Preview'

type Props = { initialClip?: Clip, language: Source, preferences: Preferences, initial: Draft, mock?: boolean, onDone?: () => void, onEdit?: () => void }

export function Editor({ initialClip, language, preferences, initial, mock, onDone, onEdit }: Props) {
  const [clip, setClip] = useState(initialClip)
  const [preparing, setPreparing] = useState(false)
  const [target, setTarget] = useState(language)
  const [draft, setDraft] = useState(initial)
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
  const [sample, setSample] = useState(!!mock)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!chrome.storage) {
      setError('Load the unpacked extension to connect to Anki.')
      return
    }
    let active = true
    setBusy('Connecting…')
    setLibrary(undefined)
    setFields([])
    setError('')
    Promise.all([connect(), readProfile(target)])
      .then(([data, prefs]) => {
        if (!active) return
        setLibrary(data)
        setDeck(prefs && data.decks.includes(prefs.deck) ? prefs.deck : data.decks.length === 1 ? data.decks[0] : '')
        setModel(prefs && data.models.includes(prefs.model) ? prefs.model :
          data.models.includes('Basic') ? 'Basic' : data.models[0])
        setTags(prefs?.tags ?? 'yomitomo')
      })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy('') })
    return () => { active = false }
  }, [attempt, target])

  useEffect(() => {
    if (!library || !model) return
    let active = true
    setBusy('Loading fields…')
    setError('')
    setFields([])
    Promise.all([fieldsFor(model), readMapping(target, model)])
      .then(([names, prefs]) => {
        if (!active) return
        setFields(names)
        setMapping(mapFields(names, model, prefs))
      })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy('') })
    return () => { active = false }
  }, [library, model, target])

  useEffect(() => {
    if (!fields.length || !deck || target === 'auto') return
    chrome.storage.local.set({
      [profileKey(target)]: { deck, model, tags },
      [mappingKey(target, model)]: Object.fromEntries(fields.map((name, i) => [name, mapping[i]]))
    }).catch(() => setError('Could not save Anki preferences.'))
  }, [deck, model, fields, mapping, tags, target])

  const rows: [string, string][] = fields.map((name, i) => [name, preview(draft, mapping[i])])
  const issue = !deck ? 'Choose a deck.' : validateDraft(draft, model, mapping)

  async function installTemplate() {
    if (!library || !confirm('Create the Yomitomo Japanese note type in your current Anki profile? This adds a template without creating any notes.')) return
    setBusy('Creating note type…')
    setError('')
    try {
      await createJapaneseModel()
      setFields([])
      setLibrary({ ...library, models: [...library.models, japaneseModel] })
      setModel(japaneseModel)
    } catch (e) { setError((e as Error).message) }
    finally { setBusy('') }
  }

  async function generate() {
    setBusy('Generating…')
    setError('')
    setStatus('')
    try {
      const result = await generateVocabulary(draft, { ...preferences, learning: target })
      if (result.language !== target) {
        setFields([])
        setLibrary(undefined)
        setTarget(result.language)
      }
      setDraft(result.draft)
      setSample(result.mock)
      onEdit?.()
      setStatus('Review the generated fields before adding.')
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy('') }
  }

  async function save() {
    onEdit?.()
    setBusy('Checking and adding…')
    setError('')
    setStatus('')
    try {
      const id = await submit(draft, deck, model, fields, mapping, tags, clip)
      setStatus(`Added note ${id} to ${deck}.`)
      setSaved(true)
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy('') }
  }

  return <div className="editor">
    <header>
      {onDone ? <button disabled={preparing || !!busy} onClick={() => openEditor(draft, sample, target, clip)}>Open window ↗</button> :
        <div><small>YOMITOMO</small><h1>New Anki note</h1></div>}
      <button disabled={preparing || !!busy || saved} onClick={() => setAttempt(attempt + 1)}>
        <i className={library ? 'online' : ''} />{library ? 'Connected · Refresh' : 'Reconnect'}
      </button>
    </header>
    <main>
      <fieldset disabled={preparing || !!busy || saved}>
        <section className="pair">
          <div className="wide"><LanguageSelect label="Note language" value={target} automatic="Auto-detect on generation"
            change={next => { onEdit?.(); setFields([]); setLibrary(undefined); setTarget(next) }} /></div>
          <label>Deck<select value={deck} onChange={e => setDeck(e.target.value)}>
            {!deck && <option value="">Choose a deck</option>}
            {library?.decks.map(d => <option key={d}>{d}</option>)}
          </select></label>
          <label>Note type<select value={model} onChange={e => { if (e.target.value !== model) { setFields([]); setModel(e.target.value) } }}>
            {library?.models.map(m => <option key={m}>{m}</option>)}
          </select></label>
          {library && target === 'ja' && !library.models.includes(japaneseModel) &&
            <button className="wide" onClick={installTemplate}>Create Japanese note type…</button>}
        </section>
        <section>
          <div className="line"><h2>Vocabulary</h2>
            <button onClick={generate} disabled={!draft.expression.trim()} title="Send the expression and sentence to the AI backend">Generate with AI</button>
          </div>
          <p className="hint">Generation uses the expression and example sentence.</p>
          {sample && <p>English mock sample · Adding this note will write to your real Anki collection.</p>}
          <div className="pair">
            {(Object.keys(labels) as (keyof Draft)[]).map(key =>
              <label key={key} className={['sentence', 'translation', 'source'].includes(key) ? 'wide' : ''}>
                {labels[key]}
                <textarea dir="auto" rows={key === 'sentence' ? 2 : 1} value={draft[key]}
                  maxLength={key === 'expression' || key === 'sentence' ? 1000 : undefined}
                  onChange={e => { onEdit?.(); if (key === 'expression' && clip?.generated) setClip(undefined); setDraft({ ...draft, [key]: e.target.value }) }} />
              </label>)}
            <label className="wide">Tags · separate with spaces<input value={tags} onChange={e => setTags(e.target.value)} /></label>
          </div>
        </section>
        <AudioClip fields={fields} expression={draft.expression} language={target} clip={clip}
          change={value => { setClip(value); onEdit?.() }} loading={setPreparing} />
        <section>
          <h2>Card preview</h2>
          {!!fields.length && <Preview rows={rows} />}
          <details><summary>Field mapping</summary>
          {model === 'Image Occlusion' ? <p>Image masks are unsupported.</p> :
            rows.map(([name, value], i) => <div className="row" key={name}>
              <label>{name}<select value={mapping[i]} onChange={e =>
                setMapping(mapping.map((m, j) => i === j ? e.target.value as Mapping : m))}>
                {Object.entries(choices).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
              <div className="preview">{value || 'Empty'}</div>
            </div>)}
          </details>
          {!fields.length && <p>Connect to Anki to load the note fields.</p>}
        </section>
      </fieldset>
    </main>
    <footer>
      <div role="status" className={error ? 'error' : ''}>{(preparing && 'Preparing audio…') || busy || error || status || issue || 'Review the fields before adding.'}</div>
      {saved ? <button className="primary" onClick={() => onDone ? onDone() : window.close()}>Done</button> :
        <button className="primary" onClick={save}
          disabled={preparing || !!busy || !!issue || !fields.length}>Add to Anki</button>}
    </footer>
  </div>
}
