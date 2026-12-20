import type { Source } from '../languages'
import { readMapping, readProfile } from './profile'
import { addNote, fieldsFor } from './client'
import { buildNote, mapFields, preview, validateDraft, type Draft, type Mapping } from './note'

export type Recent = { expression: string, deck: string, id: number }

export async function submit(draft: Draft, deck: string, model: string, names: string[], mapping: Mapping[], tags: string) {
  const message = validateDraft(draft, model, mapping)
  if (message) throw new Error(message)
  const rows: [string, string][] = names.map((name, i) => [name, preview(draft, mapping[i])])
  const id = await addNote(buildNote(deck, model, rows, tags))
  // History is best effort. A storage failure should never invite a second write.
  try {
    const { recent = [] } = await chrome.storage.local.get('recent')
    await chrome.storage.local.set({ recent: [{ expression: draft.expression, deck, id }, ...recent].slice(0, 10) })
  } catch { console.warn('Could not update local history') }
  return id
}

export async function quickAdd(draft: Draft, deck: string, model: string, language: Source) {
  const prefs = await readProfile(language)
  if (!prefs || prefs.deck !== deck || prefs.model !== model) throw new Error('Review the updated deck in Anki before quick adding.')
  const saved = await readMapping(language, model)
  const fields = await fieldsFor(model)
  if (!saved || !fields.every(name => Object.prototype.hasOwnProperty.call(saved, name))) {
    throw new Error('Review the changed fields in Anki before quick adding.')
  }
  return submit(draft, deck, model, fields, mapFields(fields, model, saved), prefs.tags)
}

export async function openEditor(draft: Draft, mock = false, language?: Source) {
  const url = new URL(chrome.runtime.getURL('src/anki/index.html'))
  url.hash = new URLSearchParams({ ...draft, mock: String(mock) }).toString()
  if (language) url.hash += '&language=' + language
  await chrome.windows.create({ url: url.href, type: 'popup', width: 640, height: 820 })
}
