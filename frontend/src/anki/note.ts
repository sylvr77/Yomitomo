export const labels = {
  expression: 'Expression', reading: 'Reading', meaning: 'Meaning', partOfSpeech: 'Part of speech',
  sentence: 'Example sentence', translation: 'Sentence translation', source: 'Source URL'
}
export type Draft = Record<keyof typeof labels, string>
export type Mapping = keyof Draft | 'summary' | 'blank' | 'cloze'
export const choices = { ...labels, summary: 'Combined answer', blank: 'Leave empty', cloze: 'Cloze sentence' }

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
  if (mapping === 'cloze') {
    const term = draft.expression.trim()
    return term && draft.sentence.includes(term)
      ? draft.sentence.replace(term, () => '{{c1::' + term + '}}') : ''
  }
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


export function mapFields(names: string[], model: string, saved: Record<string, Mapping> = {}) {
  return names.map((name, i): Mapping => {
    if (Object.prototype.hasOwnProperty.call(choices, saved[name])) return saved[name]
    if (model === 'Cloze') return i === 0 ? 'cloze' : i === 1 ? 'meaning' : 'blank'
    return defaultMapping(name, i)
  })
}

export function validateDraft(draft: Draft, model: string, mapping: Mapping[]) {
  if (model === 'Image Occlusion') return 'Choose a text note type.'
  if (!draft.expression.trim()) return 'Enter an expression.'
  if (model === 'Cloze' && (mapping[0] !== 'cloze' || !preview(draft, 'cloze'))) {
    return 'Map Cloze sentence to Text and include the expression in the sentence.'
  }
  if (model === 'Yomitomo Japanese' && !draft.meaning.trim()) return 'Enter a meaning for this vocabulary note.'
  if (!mapping.length || !preview(draft, mapping[0])) return 'Fill in the first mapped field.'
  if (mapping.includes('summary') && !draft.meaning.trim()) return 'Enter a meaning for the combined answer.'
  return ''
}
