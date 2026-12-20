import { useEffect, useMemo, useState } from 'react'
import type { Passage } from '../overlay/selection'
import type { Preferences } from '../languages'
import { candidates, createEngine, type Code, type Imports, type Match } from './engine'

const engine = createEngine(async code => {
  const response = await fetch('/dictionaries/' + code + '.bin')
  if (!response.ok) throw new Error('Missing dictionary')
  return response.arrayBuffer()
})

type Result = { matches: Match[], words: string[], message?: string }

export function useDictionary(selection: Passage, learning: Preferences['learning']) {
  const [imports, setImports] = useState<Imports>({})
  const [result, setResult] = useState<Result & { query: object }>()
  const [gloss, setGloss] = useState<{ record: Match, value: string }>()
  const [choice, setChoice] = useState<Match>()
  const query = useMemo(() => {
    const text = selection.expression.trim()
    return { text, selection, languages: candidates(text, selection.sentence, learning), imports }
  }, [selection, learning, imports])

  useEffect(() => {
    if (!chrome.storage) return
    function load() {
      chrome.storage.local.get('dictionaries').then(({ dictionaries = {} }) => {
        engine.configure(dictionaries)
        setImports(dictionaries)
      })
    }
    load()
    const changed = (changes: Record<string, unknown>) => { if (changes.dictionaries) load() }
    chrome.storage.onChanged.addListener(changed)
    return () => chrome.storage.onChanged.removeListener(changed)
  }, [])

  const available = !!query.text && !!query.languages.length
  useEffect(() => {
    if (!available) return
    let active = true
    const timer = setTimeout(async () => {
      try {
        const { text, languages, selection: { hover } } = query
        const matches = hover ? (await Promise.all(languages.map(async code => {
          const word = await engine.underPointer(hover.text, hover.offset, code)
          return engine.lookup(word || text, [code])
        }))).flat() : await engine.lookup(text, languages)
        if (!active) return
        // Prefer multi-character matches when another script only matches a single character.
        const length = Math.max(0, ...matches.map(m => m.surface.length))
        const best = hover ? matches.filter(m => m.surface.length === length) : matches
        const words = !hover && !matches.length && text.length > 1 ? await engine.words(text, languages[0]) : []
        if (active) setResult({ query, matches: best, words: words.filter(w => w !== text) })
      } catch {
        if (active) setResult({ query, matches: [], words: [], message: 'Offline data unavailable. Rebuild and reload the extension.' })
      }
    }, selection.hover ? 0 : 130)
    return () => { active = false; clearTimeout(timer) }
  }, [query, available, selection.hover])

  const current = available && result?.query === query ? result : undefined
  const matches = current?.matches ?? []
  const codes = [...new Set(matches.map(m => m.language))]
  const selected = choice && matches.includes(choice) ? choice : codes.length === 1 ? matches[0] : undefined
  const chooseLanguage = (code: Code) => setChoice(matches.find(m => m.language === code))
  const meaning = gloss && gloss.record === selected ? gloss.value : selected?.meaning || ''
  return { meaning, setGloss, available, current, selected, codes, matches, setChoice, chooseLanguage, imports }
}
