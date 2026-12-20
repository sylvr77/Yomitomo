import { morae, pattern, accents } from './src/dictionary/pitch.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { candidates, createEngine, parseTSV } from './src/dictionary/engine.ts'

async function load(code) {
  const data = await readFile(new URL('./public/dictionaries/' + code + '.bin', import.meta.url))
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length)
}
const engine = createEngine(load)

test('Japanese inflections keep the original text and recover the headword', async () => {
  for (const [word, base] of [['食べました','食べる'], ['読んでいる','読む'], ['書いた','書く'], ['懐かしかった','懐かしい']]) {
    const [entry] = await engine.lookup(word, ['ja'])
    assert.equal(entry.surface, word)
    assert.equal(entry.head, base)
  }
  const [entry] = await engine.lookup('仕方がない', ['ja'])
  assert.equal(entry.reading, 'しかたがない')
})

test('simplified and traditional Mandarin share definitions and marked Pinyin', async () => {
  for (const word of ['学习', '學習']) {
    const [entry] = await engine.lookup(word, ['zh'])
    assert.equal(entry.reading, 'xué xí')
    assert.match(entry.meaning, /learn/)
    assert.equal(entry.surface, word)
  }
})

test('Korean conjugations, particles and phonetic readings', async () => {
  const [entry] = await engine.lookup('먹었어요', ['ko'])
  assert.equal(entry.head, '먹다')
  assert.ok(entry.ipa)
  assert.match(entry.meaning, /eat/)
  assert.equal((await engine.lookup('학교에서', ['ko']))[0].head, '학교')
})

test('auto mode keeps ambiguous Han readings separate and respects overrides', async () => {
  const codes = candidates('学生', '私は学生です。', 'auto')
  const result = await engine.lookup('学生', codes)
  assert.deepEqual([...new Set(result.map(r => r.language))], ['ja','zh'])
  assert.deepEqual(candidates('学生', '', 'zh'), ['zh'])
  assert.deepEqual(candidates('hola', '', 'auto'), [])
  assert.deepEqual(candidates('学生', '', 'yue'), [])
})

test('word splitting and hover preserve multi-character expressions', async () => {
  assert.deepEqual(await engine.words('我喜欢学习中文。', 'zh'), ['我','喜欢','学习','中文'])
  assert.equal(await engine.underPointer('昨日は寿司を食べました。', 7, 'ja'), '食べました')
  assert.equal(await engine.underPointer('학교에서 밥을 먹었어요.', 10, 'ko'), '먹었어요')
})

test('personal dictionaries can be added and removed without replacing bundled entries', async () => {
  const db = createEngine(load)
  assert.throws(() => parseTSV('invalid', 'ja'), /Invalid row/)
  db.configure({ ja: '猫\tねこ\tmy cat\tnoun' })
  const entries = await db.lookup('猫', ['ja'])
  assert.equal(entries[0].meaning, 'my cat')
  assert.ok(entries.some(entry => !entry.custom))
  db.configure({})
  assert.ok(!(await db.lookup('猫', ['ja']))[0].custom)
})


test('pitch graphs group small kana and distinguish flat from final drops', () => {
  assert.deepEqual(morae('きょうしつ'), ['きょ','う','し','つ'])
  assert.deepEqual(morae('がっこう'), ['が','っ','こ','う'])
  assert.deepEqual(pattern('はし', 0).points.map(p => p.high), [false,true,true])
  assert.deepEqual(pattern('はし', 2).points.map(p => p.high), [false,true,false])
  assert.equal(pattern('はし', 1).name, 'Atamadaka')
  assert.equal(pattern('たべる', 2).name, 'Nakadaka')
})

test('pitch lookup requires matching spelling and reading', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(await load('pitch')))
  assert.deepEqual(await accents('橋', 'はし'), [2])
  assert.deepEqual(await accents('箸', 'はし'), [1])
  assert.deepEqual(await accents('橋', 'ねこ'), [])
})
