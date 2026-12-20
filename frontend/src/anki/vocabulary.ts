import { source, type Preferences } from '../languages'
import type { Draft } from './note'

export async function generateVocabulary(draft: Draft, languages: Preferences) {
  const response = await fetch('http://127.0.0.1:5000/api/vocabulary', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expression: draft.expression, sentence: draft.sentence, languages }),
    signal: AbortSignal.timeout(25000)
  }).catch(() => { throw new Error('Start npm run dev for generation, or fill in the fields manually.') })
  const data = await response.json()
  if (!response.ok) throw new Error(data.message || 'Generation failed.')
  const language = languages.learning === 'auto' ? source(data.language) : languages.learning
  return { language, draft: { ...draft, ...data.card } as Draft, mock: Boolean(data.mock) }
}

export const emptyDraft: Draft = {
  expression: '', reading: '', meaning: '', partOfSpeech: '', sentence: '', translation: '', source: ''
}
