import type { Clip } from './AudioClip'
import type { Source } from '../languages'
import { readMapping, readProfile } from './profile'
import { addNote, fieldsFor } from './client'
import { buildNote, mapFields, preview, validateDraft, type Draft, type Mapping } from './note'

export type Recent = { expression: string, deck: string, id: number }

export async function submit(draft: Draft, deck: string, model: string, names: string[], mapping: Mapping[], tags: string, clip?: Clip) {
  const message = validateDraft(draft, model, mapping)
  if (message) throw new Error(message)
  const rows: [string, string][] = names.map((name, i) => [name, preview(draft, mapping[i])])
  const note = buildNote(deck, model, rows, tags)
  if (clip && !names.includes(clip.field)) throw new Error('Choose a valid Anki audio field.')
  const id = await addNote(clip ? {
    ...note, audio: [{ data: clip.data, filename: clip.filename, fields: [clip.field] }]
  } : note)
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

export async function openEditor(draft: Draft, mock = false, language?: Source, clip?: Clip) {
  const url = new URL(chrome.runtime.getURL('src/anki/index.html'))
  url.hash = new URLSearchParams({ ...draft, mock: String(mock) }).toString()
  if (language) url.hash += '&language=' + language
  const key = 'clip:' + crypto.randomUUID()
  if (clip) {
    await chrome.storage.session.set({ [key]: clip })
    url.hash += '&clip=' + key
  }
  try {
    await chrome.windows.create({ url: url.href, type: 'popup', width: 640, height: 820 })
  } catch (error) {
    if (clip) await chrome.storage.session.remove(key)
    throw error
  }
}
