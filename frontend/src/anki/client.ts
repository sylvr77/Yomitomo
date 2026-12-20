type Action = 'version' | 'deckNames' | 'modelNames' | 'modelFieldNames' | 'canAddNotes' | 'addNote'

async function call(action: Action, params: object = {}): Promise<unknown> {
  const response = await fetch('http://127.0.0.1:8765', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, version: 6, params }),
    signal: AbortSignal.timeout(7000), redirect: 'error'
  }).catch(() => {
    throw new Error(action === 'addNote'
      ? 'Save could not be confirmed. Check Anki before retrying.'
      : 'Open Anki Desktop with AnkiConnect enabled on port 8765, then reconnect.')
  })
  if (!response.ok) throw new Error(`AnkiConnect returned HTTP ${response.status}. Check access settings.`)
  const data = await response.json()
  if (data?.error) throw new Error(String(data.error))
  if (data?.error !== null || data.result == null) throw new Error('Unexpected AnkiConnect response.')
  return data.result
}

function names(value: unknown): string[] {
  if (!Array.isArray(value) || !value.length || !value.every(v => typeof v === 'string')) {
    throw new Error('No usable decks, note types or fields. Check the active Anki profile.')
  }
  return value
}

export async function connect() {
  const version = await call('version')
  if (typeof version !== 'number' || version < 6) throw new Error('AnkiConnect API v6 or newer is required.')
  const [decks, models] = await Promise.all([call('deckNames'), call('modelNames')])
  return { decks: names(decks), models: names(models) }
}

export async function fieldsFor(modelName: string) {
  return names(await call('modelFieldNames', { modelName }))
}

export async function addNote(note: object) {
  const valid = await call('canAddNotes', { notes: [note] })
  if (!Array.isArray(valid) || valid[0] !== true) {
    throw new Error('Anki rejected this note. Check for a duplicate first field or missing required fields.')
  }
  const id = await call('addNote', { note })
  if (typeof id !== 'number') throw new Error('Save could not be confirmed. Check Anki before retrying.')
  return id
}
