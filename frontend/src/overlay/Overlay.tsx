import { Shortcuts } from '../Shortcuts'
import { PitchGraph } from '../dictionary/PitchGraph'
import { useDictionary } from '../dictionary/useDictionary'
import { DictionarySettings } from '../dictionary/DictionarySettings'
import { DictionaryChoices } from '../dictionary/DictionaryChoices'
import { sources } from '../dictionary/engine'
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
  const [editingText, setEditingText] = useState(false)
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
  const dictionary = useDictionary(selection, preferences.learning)
  const { selected, current, meaning } = dictionary
  const ai = lookup?.selection === selection ? lookup.entry : undefined
  const local = useMemo(() => {
    if (!selected) return
    const reading = preferences.reading === 'none' ? '' : preferences.reading === 'ipa' ? selected.ipa :
      preferences.reading === 'hangul' && selected.language === 'ko' ? selected.head : selected.reading
    const draft = {
      ...emptyDraft, expression: selected.surface, sentence: context ? selection.sentence : '',
      source: selection.source, meaning, partOfSpeech: selected.pos, reading
    }
    return { draft, language: selected.language, mock: false }
  }, [selected, selection, context, preferences.reading, meaning])
  const entry = ai ?? local
  const draft = useMemo(() => entry?.draft ?? { ...emptyDraft, expression: current?.matches[0]?.surface || selection.expression, source: selection.source,
    sentence: context ? selection.sentence : '' }, [entry, selection, context, current])
  const text = draft.expression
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
  useEffect(() => { setNotice(''); setError('') }, [selection, selected])
  useEffect(() => { setContext(includeDefault) }, [selection, includeDefault])

  function chooseWord(word: string) {
    setEditingText(false)
    setSelection({ expression: word, sentence: selection.sentence || selection.expression, source: selection.source })
  }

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
        setLookup({ selection, entry: await generateVocabulary({ ...draft, expression: text }, { ...preferences, learning: language }) })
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
      <div className="brand"><img src="/icons/yomitomo-48.png" width="34" height="34" alt="" /> Yomitomo</div>
      <div className="between"><button className="icon" aria-label="Settings" aria-expanded={settings} onClick={() => setSettings(!settings)}><FiSettings /></button>
      <button className="icon" aria-label="Toggle dark mode" onClick={() => {
        setPrefs({ ...prefs, dark: !dark })
        chrome.storage?.local.set({ dark: !dark })
      }}>{dark ? <FiSun /> : <FiMoon />}</button></div>
    </div>
    <Shortcuts />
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
      <DictionarySettings imports={dictionary.imports} />
      <button disabled={!recent?.length} onClick={() => chrome.storage.local.remove('recent')}>Clear recent list</button>
    </div>}
    <nav>{(Object.keys(tabs) as Tab[]).map(name => {
      const Icon = tabs[name]
      return <button key={name} aria-pressed={tab === name} onClick={() => name === 'Anki' ? edit() : setTab(name)}>
        <Icon />{name}</button>
    })}</nav>
    {tab !== 'Anki' && <div className="selection">
      <div className="between"><button className="languageBadge" title="Language settings" onClick={() => setSettings(!settings)}>
          {local && !ai ? languageName(language) : entry && preferences.learning === 'auto' ? (language === 'auto' ? 'Language uncertain' : 'Detected · ' + languageName(language)) : languageName(language)}
        </button>
        <button className="pin" aria-pressed={locked} onClick={() => setLocked(!locked)}>
          {locked ? <FiLock /> : <FiUnlock />}{locked ? 'Locked' : 'Lock selection'}</button></div>
      <div className="term">
        {entry && !editingText && furigana && draft.reading && draft.reading !== text && (!selected || ai || selected.head === text) ? <ruby dir="auto" lang={language === 'auto' ? undefined : language}>{text}<rt>{draft.reading}</rt></ruby> :
          <textarea dir="auto" aria-label="Expression" rows={text.length > 17 ? 2 : 1} value={text} maxLength={1000} onFocus={() => setEditingText(true)} onBlur={() => setEditingText(false)}
            onChange={e => setSelection({ ...blank, expression: e.target.value })} placeholder="Select or type a word" />}
        {entry && <button className="icon" onClick={() => { setLookup(undefined); setEditingText(true); requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.term textarea')?.focus()) }}>Edit</button>}
        <button className="icon" aria-label={voice === 'auto' ? 'Listen' : 'Listen in ' + languageName(voice)} disabled={!text} onClick={speak}><FiVolume2 /></button>
      </div>
    </div>}
    {tab === 'Lookup' && <div className="lookup scroll">
      {selection.sentence && <div className="passage">
        <label><input type="checkbox" checked={context} disabled={!!pending} onChange={e => {setContext(e.target.checked); setLookup(undefined)}} />Include sentence in AI and Anki</label>
        <p dir="auto" lang={language === 'auto' ? undefined : language}>{selection.sentence}</p>
      </div>}
      {dictionary.available && !ai && <DictionaryChoices dictionary={dictionary} chooseWord={chooseWord} />}
      {entry ? <>
        <section className="meaning">
          <div className="between"><small>MEANING</small><span className="badge">{draft.partOfSpeech}</span></div>
          {selected && !ai && <div className="dictionaryMeta">
            <span>{selected.custom ? 'Personal list' : sources[selected.language]} · Offline{!selected.custom && ' · English'}</span>
            {selected.head !== text && <strong>{selected.head} {draft.reading}</strong>}
            {selected.head === text && !furigana && draft.reading && <strong>{draft.reading}</strong>}
          </div>}
          {selected?.language === 'ja' && <PitchGraph word={selected.head} reading={selected.reading} />}
          <h1 dir="auto">{draft.meaning}</h1>
          {selected && !ai && !selected.custom && selected.meaning.includes('; ') &&
            <label className="senses">Meaning for Anki
              <select value={meaning} onChange={e => dictionary.setGloss({ record: selected, value: e.target.value })}>
                <option value={selected.meaning}>All meanings</option>
                {selected.meaning.split('; ').map((gloss,i) => <option key={i}>{gloss}</option>)}
              </select>
            </label>}
          {draft.sentence && <><hr /><small>{context && selection.sentence ? 'IN CONTEXT' : 'EXAMPLE'}</small>
          <p dir="auto" lang={language === 'auto' ? undefined : language}>{draft.sentence}</p><p dir="auto">{draft.translation}</p></>}
          {selected && !ai && !selected.custom && <a className="credit" href="/dictionaries/sources.html" target="_blank" rel="noreferrer">Sources &amp; licenses ↗</a>}
        </section>
        {selected && !ai && selected.head !== text && <button className="full" onClick={() => chooseWord(selected.head)}>Look up {selected.head}</button>}
        {local && !ai && <button className="full" disabled={!!pending} onClick={() => run(false)}>Explain with AI</button>}
        {ai && local && <button className="full" disabled={!!pending} onClick={() => setLookup(undefined)}>Back to dictionary</button>}
        {entry.mock && <p>English mock sample · Saving writes to real Anki.</p>}
        <button className="primary full" disabled={!!pending} onClick={() => edit(true)}>Review in Anki <FiArrowRight /></button>
        {ankiDeck && ankiModel && <button className="full" disabled={!!pending || !!notice} onClick={() => run(true)}>
          <FiPlus />Quick add to {ankiDeck} · {ankiModel}</button>}
      </> : <>
        <button className="primary full" disabled={!!pending || !text.trim() || (dictionary.available && !current)} onClick={() => run(false)}>{dictionary.available ? 'Use AI lookup' : 'Look up'} <FiArrowRight /></button>
        {!text && <div className="intro"><div className="glyph">{language === 'auto' || language === 'ja' ? 'あ' : languages[language].name[0]}</div>
          <h2>Start with a word</h2><p>Highlight text or hold Shift and hover. Japanese, Mandarin and Korean lookups work offline.</p>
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
