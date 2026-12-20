import catalog from '../../languages.json'

export type Language = keyof typeof catalog
export type Source = Language | 'auto'
export type Preferences = {
  learning: Source
  explanation: Language
  translation: Language
  reading: 'auto' | 'none' | 'ipa' | 'hangul'
  voice: Source
}
export const defaults: Preferences = { learning: 'auto', explanation: 'en', translation: 'en', reading: 'auto', voice: 'auto' }
export const languages = catalog
export const codes = (Object.keys(catalog) as Language[]).sort((a,b) => catalog[a].name.localeCompare(catalog[b].name))
export function source(value: unknown): Source {
  return codes.includes(value as Language) ? value as Language : 'auto'
}

export function languageName(code: Source) {
  return code === 'auto' ? 'Auto-detect' : languages[code].name
}

export function speechLanguage(preferences: Preferences, detected: Source, expression: string): Source {
  if (preferences.voice !== 'auto') return preferences.voice
  if (detected !== 'auto') return detected
  if (/[ぁ-ヿ]/u.test(expression)) return 'ja'
  if (/[가-힣]/u.test(expression)) return 'ko'
  return 'auto'
}

export function selectVoice(voices: SpeechSynthesisVoice[], code: Language) {
  const locale = languages[code].locale.toLowerCase()
  const match = (v: SpeechSynthesisVoice) => v.lang.replace(/_/g, '-').toLowerCase()
  const exact = voices.filter(v => match(v) === locale)
  const sameLanguage = voices.filter(v => match(v).split('-')[0] === locale.split('-')[0] &&
    !(code === 'zh' && match(v).includes('hk')))
  return exact.find(v => v.localService) ?? exact[0] ?? sameLanguage.find(v => v.localService) ?? sameLanguage[0]
}
