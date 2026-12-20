export const labels = {
  expression: 'Expression', reading: 'Reading', meaning: 'Meaning', partOfSpeech: 'Part of speech',
  sentence: 'Example sentence', translation: 'Sentence translation', source: 'Source URL'
}
export type Draft = Record<keyof typeof labels, string>
export type Mapping = keyof Draft | 'summary' | 'blank'
export const choices = { ...labels, summary: 'Combined answer', blank: 'Leave empty' }

export function defaultMapping(field: string, index: number): Mapping {
  const name = field.toLowerCase().replace(/[ _-]/g, '')
  const aliases: [Mapping, string[]][] = [
    ['expression', ['front', 'word', 'expression', 'vocabulary', 'term', '単語']],
    ['summary', ['back', 'answer']],
    ['reading', ['reading', 'kana', 'furigana', '読み方']],
    ['meaning', ['definition', 'meaning', 'english', 'glossary', '意味']],
    ['partOfSpeech', ['partofspeech', 'pos']],
    ['sentence', ['sentence', 'example', 'examplesentence', '例文']],
    ['translation', ['sentencetranslation', 'translation']],
    ['source', ['source', 'url', 'sourceurl']]
  ]
  return aliases.find(([, names]) => names.includes(name))?.[0] ??
    (index === 0 ? 'expression' : index === 1 ? 'summary' : 'blank')
}

export function preview(draft: Draft, mapping: Mapping) {
  if (mapping === 'blank') return ''
  if (mapping !== 'summary') return draft[mapping].trim()
  return [draft.reading, draft.meaning, draft.partOfSpeech, draft.sentence, draft.translation, draft.source]
    .map(s => s.trim()).filter(Boolean).join('\n')
}

function escapeField(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br>')
}

export function buildNote(deckName: string, modelName: string, rows: [string, string][], tags: string) {
  if (!deckName || !modelName || !rows[0]?.[1].trim()) throw new Error('Map a nonempty value to the first field.')
  return {
    deckName, modelName, options: { allowDuplicate: false },
    fields: Object.fromEntries(rows.map(([name, value]) => [name, escapeField(value)])),
    tags: [...new Set(tags.trim().split(/\s+/).filter(Boolean))]
  }
}
