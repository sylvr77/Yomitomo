import { LanguageSettings } from '../LanguageSettings'
import { defaults, languages, languageName, source, speechLanguage, selectVoice, type Preferences, type Source } from '../languages'
import { readProfile, type Profile } from '../anki/profile'
import { useEffect, useMemo, useState } from 'react'
import { FiBookOpen, FiLayers, FiMessageCircle, FiLock, FiUnlock, FiMoon, FiSun, FiVolume2, FiArrowRight, FiPlus, FiSettings } from 'react-icons/fi'
import ChatSection from './ChatSection'
import { Editor } from '../anki/Editor'
import { emptyDraft, generateVocabulary } from '../anki/vocabulary'
import { quickAdd, type Recent } from '../anki/save'
import { blank, useSelection } from './selection'

const tabs = { Lookup: FiBookOpen, Chat: FiMessageCircle, Anki: FiLayers }
type Tab = keyof typeof tabs
type Entry = Awaited<ReturnType<typeof generateVocabulary>>
type Prefs = { recent?: Recent[], dark?: boolean }

export default function Overlay() {
  const { selection, setSelection, locked, setLocked } = useSelection()
  const [preferences, setPreferences] = useState<Preferences>(defaults)
  const [profile, setProfile] = useState<{ language: Source, value?: Profile }>()
  const [tab, setTab] = useState<Tab>('Lookup')
  const [prefs, setPrefs] = useState<Prefs>({})
  const [editing, setEditing] = useState<Entry>()
  const [revision, setRevision] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [lookup, setLookup] = useState<{ selection: typeof selection, entry: Entry }>()
  const [pending, setPending] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [includeDefault, setIncludeDefault] = useState(true)
  const [settings, setSettings] = useState(false)
  const [context, setContext] = useState(true)
  const [furigana, setFurigana] = useState(true)
  useEffect(() => {
    chrome.storage?.local.get(['context', 'furigana', 'languages']).then(p => {
      setPreferences({ ...defaults, ...p.languages })
      setIncludeDefault(p.context ?? true)
      setFurigana(p.furigana ?? true)
    })
  }, [])
  const { recent, dark } = prefs
  const entry = lookup?.selection === selection ? lookup.entry : undefined
  const draft = useMemo(() => entry?.draft ?? { ...emptyDraft, ...selection, sentence: context ? selection.sentence : '' }, [entry, selection, context])
  const text = selection.expression
  const language = entry?.language ?? preferences.learning
  const voice = speechLanguage(preferences, language, text)
  const sample = language === 'auto' ? '仕方がない' : languages[language].sample
  const { deck: ankiDeck, model: ankiModel } = profile?.language === language ? profile.value ?? {} : {}

  useEffect(() => {
    if (!chrome.storage) return
    let active = true
    const load = () => readProfile(language).then(value => {
      if (active) setProfile({ language, value })
    })
    load()
    chrome.storage.onChanged.addListener(load)
    return () => { active = false; chrome.storage.onChanged.removeListener(load) }
  }, [language])

  function updatePreferences(next: Preferences) {
    setPreferences(next)
    chrome.storage?.local.set({ languages: next })
    if (preferences.voice !== next.voice) return
    setLookup(undefined)
    setNotice('')
    setError('')
    if (!dirty) setEditing(undefined)
  }

  useEffect(() => {
    if (!chrome.storage) return
    const load = () => chrome.storage.local.get(['recent', 'dark']).then(setPrefs)
    load()
    chrome.storage.onChanged.addListener(load)
    return () => chrome.storage.onChanged.removeListener(load)
  }, [])
  useEffect(() => { setNotice(''); setError(''); setContext(includeDefault) }, [selection, includeDefault])

  function edit(replace = false) {
    if (!editing || replace || (!dirty && editing.draft !== draft)) {
      if (editing && dirty && !confirm('Replace your current Anki draft?')) return
      setRevision(v => v + 1)
      setEditing(entry ?? { language, draft, mock: false })
      setDirty(false)
    }
    setTab('Anki')
  }

  async function run(save: boolean) {
    setPending(save ? 'Adding…' : 'Looking up…')
    setError('')
    setNotice('')
    try {
      if (save && ankiDeck && ankiModel) {
        await quickAdd(draft, ankiDeck, ankiModel, language)
        setNotice(`Added ${draft.expression} to ${ankiDeck}.`)
      } else {
        setLookup({ selection, entry: await generateVocabulary(draft, preferences) })
      }
    } catch (e) { setError((e as Error).message) }
    finally { setPending('') }
  }

  async function speak() {
    setError('')
    if (!('speechSynthesis' in window)) {
      setError('Speech synthesis is unavailable in this browser.')
      return
    }
    let spoken = voice
    if (spoken === 'auto' && chrome.i18n?.detectLanguage) {
      const result = await chrome.i18n.detectLanguage(selection.sentence || text)
      const best = result.languages[0]
      if (result.isReliable && best?.percentage >= 75) spoken = source(best.language.split('-')[0])
    }
    if (spoken === 'auto') {
      setError('Look up the word first or select a pronunciation language in Settings.')
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = languages[spoken].locale
    const selected = selectVoice(speechSynthesis.getVoices(), spoken)
    if (selected) utterance.voice = selected
    utterance.onerror = e => {
      if (!['canceled','interrupted'].includes(e.error)) setError(languageName(spoken) + ' speech unavailable. Check your installed voices.')
    }
    speechSynthesis.cancel()
    speechSynthesis.speak(utterance)
  }

  return <div className="reader" data-dark={!!dark}>
    <div className="mast between">
      <div className="brand"><b>読</b> Yomitomo</div>
      <div className="between"><button className="icon" aria-label="Settings" aria-expanded={settings} onClick={() => setSettings(!settings)}><FiSettings /></button>
      <button className="icon" aria-label="Toggle dark mode" onClick={() => {
        setPrefs({ ...prefs, dark: !dark })
        chrome.storage?.local.set({ dark: !dark })
      }}>{dark ? <FiSun /> : <FiMoon />}</button></div>
    </div>
    {settings && <div className="settings">
      <fieldset disabled={!!pending}><LanguageSettings value={preferences} change={updatePreferences} /></fieldset>
      <label><input type="checkbox" checked={furigana} onChange={e => {
        setFurigana(e.target.checked)
        chrome.storage?.local.set({ furigana: e.target.checked })
      }} /> Show reading above expression</label>
      <label><input type="checkbox" checked={includeDefault} onChange={e => {
        setIncludeDefault(e.target.checked)
        setLookup(undefined)
        chrome.storage?.local.set({ context: e.target.checked })
      }} /> Include page sentence by default</label>
      <button disabled={!recent?.length} onClick={() => chrome.storage.local.remove('recent')}>Clear recent list</button>
    </div>}
    <nav>{(Object.keys(tabs) as Tab[]).map(name => {
      const Icon = tabs[name]
      return <button key={name} aria-pressed={tab === name} onClick={() => name === 'Anki' ? edit() : setTab(name)}>
        <Icon />{name}</button>
    })}</nav>
    {tab !== 'Anki' && <div className="selection">
      <div className="between"><button className="languageBadge" title="Language settings" onClick={() => setSettings(!settings)}>
          {entry && preferences.learning === 'auto' ? (language === 'auto' ? 'Language uncertain' : 'Detected · ' + languageName(language)) : languageName(language)}
        </button>
        <button className="pin" aria-pressed={locked} onClick={() => setLocked(!locked)}>
          {locked ? <FiLock /> : <FiUnlock />}{locked ? 'Locked' : 'Lock selection'}</button></div>
      <div className="term">
        {entry && furigana && draft.reading && draft.reading !== text ? <ruby dir="auto" lang={language === 'auto' ? undefined : language}>{text}<rt>{draft.reading}</rt></ruby> :
          <textarea dir="auto" aria-label="Expression" rows={text.length > 17 ? 2 : 1} value={text} maxLength={1000}
            onChange={e => setSelection({ ...blank, expression: e.target.value })} placeholder="Select or type a word" />}
        {entry && <button className="icon" onClick={() => setLookup(undefined)}>Edit</button>}
        <button className="icon" aria-label={voice === 'auto' ? 'Listen' : 'Listen in ' + languageName(voice)} disabled={!text} onClick={speak}><FiVolume2 /></button>
      </div>
    </div>}
    {tab === 'Lookup' && <div className="lookup scroll">
      {selection.sentence && <div className="passage">
        <label><input type="checkbox" checked={context} disabled={!!pending} onChange={e => {setContext(e.target.checked); setLookup(undefined)}} />Include page sentence in lookup</label>
        <p dir="auto" lang={language === 'auto' ? undefined : language}>{selection.sentence}</p>
      </div>}
      {entry ? <>
        <section className="meaning">
          <div className="between"><small>MEANING</small><span className="badge">{draft.partOfSpeech}</span></div>
          <h1 dir="auto">{draft.meaning}</h1>
          <hr /><small>{context && selection.sentence ? 'IN CONTEXT' : 'EXAMPLE'}</small>
          <p dir="auto" lang={language === 'auto' ? undefined : language}>{draft.sentence}</p><p dir="auto">{draft.translation}</p>
        </section>
        {entry.mock && <p>English mock sample · Saving writes to real Anki.</p>}
        <button className="primary full" disabled={!!pending} onClick={() => edit(true)}>Review in Anki <FiArrowRight /></button>
        {ankiDeck && ankiModel && <button className="full" disabled={!!pending || !!notice} onClick={() => run(true)}>
          <FiPlus />Quick add to {ankiDeck} · {ankiModel}</button>}
      </> : <>
        <button className="primary full" disabled={!!pending || !text.trim()} onClick={() => run(false)}>Look up <FiArrowRight /></button>
        {!text && <div className="intro"><div className="glyph">{language === 'auto' || language === 'ja' ? 'あ' : languages[language].name[0]}</div>
          <h2>Start with a word</h2><p>Highlight text on the page or type above. Look it up, ask a question, then save it to Anki.</p>
          {sample && <button onClick={() => setSelection({ ...blank, expression: sample })}>Try {sample}</button>}</div>}
        {!!text && <button className="full" onClick={() => edit(true)}>Create note manually</button>}
      </>}
      <p role="status" className={error ? 'error' : ''}>{pending || error || notice}</p>
      {!!recent?.length && <div className="recent"><small>RECENTLY ADDED</small>
        {recent.map(r => <div className="between" key={r.id}><strong>{r.expression}</strong><span>{r.deck}</span></div>)}</div>}
    </div>}
    {tab === 'Chat' && error && <div role="alert" className="error">{error}</div>}
    <div hidden={tab !== 'Chat'} className="scroll chatWrap"><ChatSection text={text} preferences={{ ...preferences, learning: language }} /></div>
    <div hidden={tab !== 'Anki'} className="scroll notes">
      {dirty && editing && text && (editing.draft.expression !== text || editing.language !== language) &&
        <button className="full" onClick={() => edit(true)}>Replace draft with selection</button>}
      {editing && <Editor key={revision} language={editing.language} preferences={preferences} initial={editing.draft} mock={editing.mock}
        onEdit={() => setDirty(true)} onDone={() => { setEditing(undefined); setDirty(false); setTab('Lookup') }} />}
    </div>
  </div>
}
