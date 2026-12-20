// Run with a directory containing the three source files described in README.md.
import { readFileSync, writeFileSync, createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { gzipSync, gunzipSync } from 'node:zlib'
import { join } from 'node:path'

const input = name => join(process.argv[2], name)
const out = name => new URL('../frontend/public/dictionaries/' + name, import.meta.url)
const counts = {}
const unique = values => [...new Set(values.filter(Boolean))]

function pack(language) {
  // A fixed table of 65 little-endian offsets followed by 64 independent gzip streams.
  // Group aliases by initial character so prefix and inflection searches share a block.
  const blocks = Array.from({length: 64}, () => [])
  let count = 0
  return {
    add(aliases, head, reading, meaning, pos, ipa = '') {
      if (!head || !meaning || !aliases.length) return
      const groups = new Map()
      for (const alias of unique(aliases.map(a => a.normalize('NFKC')))) {
        const index = alias.codePointAt(0) % blocks.length
        if (!groups.has(index)) groups.set(index, [])
        groups.get(index).push(alias)
      }
      for (const [index, keys] of groups) blocks[index].push([keys, head, reading, meaning, pos, ipa])
      count++
    },
    finish() {
      const header = Buffer.alloc((blocks.length + 1) * 4)
      let offset = header.length
      const chunks = blocks.map((rows, index) => {
        header.writeUInt32LE(offset, index * 4)
        const data = gzipSync(JSON.stringify(rows))
        offset += data.length
        return data
      })
      header.writeUInt32LE(offset, blocks.length * 4)
      writeFileSync(out(language + '.bin'), Buffer.concat([header, ...chunks]))
      counts[language] = count
      console.log(language, count, 'records,', offset, 'bytes')
    }
  }
}

function japanese() {
  const { words, tags } = JSON.parse(readFileSync(input('jmdict-eng-3.6.2.json')))
  const db = pack('ja')
  const common = w => w.kanji.some(k => k.common) || w.kana.some(k => k.common)
  for (const w of words.sort((a,b) => Number(common(b)) - Number(common(a)))) {
    for (const kana of w.kana) {
      const spellings = w.kanji.filter(k => kana.appliesToKanji.includes('*') || kana.appliesToKanji.includes(k.text))
      const head = spellings.find(k => k.common)?.text || spellings[0]?.text || kana.text
      const senses = w.sense.filter(s => (s.appliesToKana.includes('*') || s.appliesToKana.includes(kana.text)) &&
        (s.appliesToKanji.includes('*') || s.appliesToKanji.includes(head)))
      const pos = unique(senses.flatMap(s => s.partOfSpeech).map(k => tags[k]?.split(' (')[0])).slice(0,2)
      const meaning = unique(senses.flatMap(s => s.gloss.map(g => g.text))).slice(0,8)
      db.add([kana.text, ...spellings.map(k => k.text)], head, kana.text, meaning.join('; '), pos.join(', '))
    }
  }
  db.finish()
}

const accents = {a:'āáǎà', e:'ēéěè', i:'īíǐì', o:'ōóǒò', u:'ūúǔù', ü:'ǖǘǚǜ'}
function pinyin(value) {
  return value.replace(/u:/gi, 'ü').replace(/([a-zü]+)([1-5])/gi, (_, word, tone) => {
    if (tone === '5') return word
    const i = word.search(/[ae]|ou/i) >= 0 ? word.search(/[ae]|ou/i) : word.search(/[iouü](?!.*[iouü])/i)
    if (i < 0) return word
    const marked = accents[word[i].toLowerCase()][Number(tone)-1]
    return word.slice(0,i) + (word[i] === word[i].toLowerCase() ? marked : marked.toUpperCase()) + word.slice(i+1)
  })
}

function mandarin() {
  const db = pack('zh')
  const lines = gunzipSync(readFileSync(input('zh.gz'))).toString().split(/\r?\n/)
  for (const line of lines) {
    const match = /^(\S+) (\S+) \[(.+?)\] \/(.+)\/$/.exec(line)
    if (!match) continue
    const [, traditional, simplified, phonetic, gloss] = match
    db.add([traditional, simplified], simplified, pinyin(phonetic), gloss.split('/').join('; '), '')
  }
  db.finish()
}

async function korean() {
  const db = pack('ko')
  const lines = createInterface({input: createReadStream(input('ko.jsonl')), crlfDelay: Infinity})
  for await (const line of lines) {
    if (!line.trim()) continue
    const {word, lang_code, senses, forms = [], sounds = [], pos} = JSON.parse(line)
    if (lang_code !== 'ko' || !/[가-힣]/.test(word)) continue
    const aliases = forms.filter(f => f.source === 'conjugation' && /^[가-힣]+$/.test(f.form)).map(f => f.form)
    const gloss = unique(senses.flatMap(s => s.glosses || [])).slice(0,6)
    const reading = forms.find(f => f.tags?.includes('romanization'))?.form || ''
    db.add([word, ...aliases], word, reading, gloss.join('; '), pos, sounds.find(s => s.ipa)?.ipa)
  }
  db.finish()
}

japanese()
mandarin()
await korean()
writeFileSync(out('counts.json'), JSON.stringify(counts) + '\n')
