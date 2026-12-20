// Kanjium raw accents.txt, see frontend/public/dictionaries/sources.html.
import { gzipSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'

const index = new Map()
for (const line of readFileSync(process.argv[2], 'utf8').split(/\r?\n/)) {
  const [word, reading, positions] = line.split('\t')
  if (!word || !reading || !positions) continue
  const key = (word + '\t' + reading).normalize('NFKC')
  const drops = positions.split(',').filter(n => /^\d+$/.test(n)).map(Number)
  if (drops.length) index.set(key, [...new Set([...(index.get(key) ?? []), ...drops])])
}
if (!index.size) throw new Error('Expected tab-separated Kanjium accents')
writeFileSync(new URL('../frontend/public/dictionaries/pitch.bin', import.meta.url),
  gzipSync(JSON.stringify(Object.fromEntries(index))))
console.log(index.size, 'pitch entries')
