import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addNote, connect, fieldsFor } from './src/anki/client.ts'
import { buildNote, defaultMapping, preview } from './src/anki/note.ts'

const draft = {
  expression: 'A & B', reading: '', meaning: '<word>', partOfSpeech: '',
  sentence: 'Example', translation: '', source: ''
}
const rows = ['Front', 'Back'].map((name, i) => [name, preview(draft, defaultMapping(name, i))])
const note = buildNote('Default', 'Basic', rows, 'Japanese yomitomo Japanese')

test('Basic and custom fields preserve plain text, line breaks and tags', () => {
  assert.deepEqual(note.fields, { Front: 'A &amp; B', Back: '&lt;word&gt;<br>Example' })
  assert.deepEqual(note.tags, ['Japanese', 'yomitomo'])
  assert.equal(defaultMapping('Reading', 2), 'reading')
  assert.equal(defaultMapping('Add Reverse', 2), 'blank')
  assert.throws(() => buildNote('Default', 'Basic', [['Front', '']], ''), /first field/)
})

function simulate(t, replies) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:8765')
    const request = JSON.parse(options.body)
    assert.equal(request.version, 6)
    calls.push(request)
    return Response.json({ result: replies[request.action], error: null })
  })
  return calls
}

test('loads decks, models and ordered field names', async t => {
  simulate(t, { version: 6, deckNames: ['Default'], modelNames: ['Basic'], modelFieldNames: ['Front', 'Back'] })
  assert.deepEqual(await connect(), { decks: ['Default'], models: ['Basic'] })
  assert.deepEqual(await fieldsFor('Basic'), ['Front', 'Back'])
})

test('a rejected note never reaches addNote', async t => {
  const calls = simulate(t, { canAddNotes: [false] })
  await assert.rejects(addNote(note), /duplicate/)
  assert.deepEqual(calls.map(c => c.action), ['canAddNotes'])
})

test('submits the exact validated note once', async t => {
  const calls = simulate(t, { canAddNotes: [true], addNote: 42 })
  assert.equal(await addNote(note), 42)
  assert.deepEqual(calls.map(c => c.action), ['canAddNotes', 'addNote'])
  assert.deepEqual(calls[0].params.notes[0], calls[1].params.note)
  assert.equal(calls[1].params.note.options.allowDuplicate, false)
})

test('connection failures explain how to reconnect', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline') })
  await assert.rejects(connect(), /Open Anki Desktop/)
})
