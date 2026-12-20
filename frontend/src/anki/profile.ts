import type { Source } from '../languages'

export type Profile = { deck: string, model: string, tags: string }
export const profileKey = (language: Source) => 'ankiProfile:' + language
export const mappingKey = (language: Source, model: string) => 'ankiMapping:' + language + ':' + model

// Earlier versions only had a global Japanese profile. Never apply it to other languages.
export async function readProfile(language: Source): Promise<Profile | undefined> {
  if (language === 'auto' || !chrome.storage) return
  const key = profileKey(language)
  const prefs = await chrome.storage.local.get([key, 'ankiDeck', 'ankiModel', 'ankiTags'])
  if (prefs[key]) return prefs[key]
  if (language === 'ja' && prefs.ankiDeck && prefs.ankiModel) {
    return { deck: prefs.ankiDeck, model: prefs.ankiModel, tags: prefs.ankiTags ?? 'yomitomo' }
  }
}

export async function readMapping(language: Source, model: string) {
  const key = mappingKey(language, model)
  const legacy = 'ankiFields:' + model
  const prefs = await chrome.storage.local.get([key, legacy])
  return prefs[key] ?? (language === 'ja' ? prefs[legacy] : undefined)
}
