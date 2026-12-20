export const sources = {
  ja: 'JMdict',
  zh: 'CC-CEDICT',
  ko: 'Wiktionary'
}
export type Code = keyof typeof sources
export type Match = {
  language: Code, surface: string, head: string, reading: string, meaning: string, pos: string, ipa: string, custom?: boolean
}
type Row = [string[], string, string, string, string, string]
type Block = Map<string, Match[]>
export type Imports = Partial<Record<Code, string>>

export function candidates(text: string, sentence: string, learning: string): Code[] {
  if (learning !== 'auto') return Object.prototype.hasOwnProperty.call(sources, learning) ? [learning as Code] : []
  if (/[가-힣ㄱ-ㅎ]/u.test(text)) return ['ko']
  if (/[ぁ-ヿ]/u.test(text)) return ['ja']
  if (!/\p{Script=Han}/u.test(text)) return []
  if (/[ぁ-ヿ]/u.test(sentence)) return ['ja', 'zh']
  return ['zh', 'ja']
}

function index(rows: Row[], language: Code, custom = false) {
  const map: Block = new Map()
  for (const [keys, head, reading, meaning, pos, ipa] of rows) {
    const record = { language, surface: head, head, reading, meaning, pos, ipa, custom }
    for (const key of keys) {
      const entries = map.get(key)
      if (entries) entries.push(record)
      else map.set(key, [record])
    }
  }
  return map
}

export function parseTSV(data: string, language: Code) {
  const rows: Row[] = []
  for (const [i, line] of data.split(/\r?\n/).entries()) {
    if (!line.trim() || line.startsWith('#')) continue
    const [head, reading, meaning, pos = ''] = line.split('\t').map(value => value.trim())
    if (!head || !meaning || head.length > 100 || line.length > 3000) {
      throw new Error('Invalid row ' + (i + 1) + '. Use word, reading and definition separated by tabs.')
    }
    rows.push([[head.normalize('NFKC')], head, reading, meaning, pos, ''])
  }
  if (!rows.length) throw new Error('No dictionary entries found.')
  return index(rows, language, true)
}

async function unpack(data: ArrayBuffer, bucket: number, language: Code) {
  const header = new DataView(data)
  const start = header.getUint32(bucket * 4, true)
  const end = header.getUint32((bucket + 1) * 4, true)
  const bytes = new Blob([data.slice(start, end)])
  const stream = bytes.stream().pipeThrough(new DecompressionStream('gzip'))
  return index(await new Response(stream).json(), language)
}

function forms(word: string, language: Code) {
  const variants = new Set([word])
  if (language === 'ko') {
    variants.add(word.replace(/(에서는|에게서|으로|에서|에게|까지|부터|처럼|보다|하고|입니다|이에요|은|는|이|가|을|를|에|도|만|와|과|의|로)$/, ''))
    if (word.endsWith('요')) variants.add(word.slice(0,-1))
  }
  if (language === 'ja') {
    const rules: [RegExp, string[]][] = [
      [/(している|しています|した|して|しました|しません|しない|します)$/, ['する']],
      [/来(た|て|ました|ます|ない)$/, ['来る']],
      [/(った|って)$/, ['う','つ','る']], [/(いた|いて)$/, ['く']], [/(いだ|いで)$/, ['ぐ']],
      [/(んだ|んで)$/, ['む','ぶ','ぬ']], [/(した|して)$/, ['す']],
      [/(かった|くない|くなかった|くて)$/, ['い']],
      [/(た|て|ない|なかった|ている|ています|られる|られた)$/, ['る']],
      [/(ました|ませんでした|ません|ます|たい|ましょう)$/, ['る']],
    ]
    for (const [suffix, endings] of rules) {
      if (suffix.test(word)) for (const ending of endings) variants.add(word.replace(suffix, ending))
    }
    if (/で(いる|います|いた|いました)$/.test(word)) {
      const plain = word.replace(/(いる|います|いた|いました)$/, '')
      for (const ending of ['む','ぶ','ぬ']) if (plain.endsWith('んで')) variants.add(plain.slice(0,-2) + ending)
      if (plain.endsWith('いで')) variants.add(plain.slice(0,-2) + 'ぐ')
    }
    const stem = word.replace(/(ました|ませんでした|ません|ます|たい|ましょう|なかった|ない)$/, '')
    if (stem !== word) {
      const last = 'いきぎしちにびみりわかがさたなばまら'.indexOf(stem.slice(-1))
      if (last >= 0) variants.add(stem.slice(0,-1) + 'うくぐすつぬぶむるうくぐすつぬぶむる'[last])
    }
    if (/行っ[たて]$/.test(word)) variants.add(word.slice(0,-2) + 'く')
  }
  return [...variants].filter(v => v && v[0] === word[0])
}

export function createEngine(load: (language: Code) => Promise<ArrayBuffer>) {
  const files = new Map<Code, Promise<ArrayBuffer>>()
  const cache = new Map<string, Promise<Block>>()
  const custom = new Map<Code, Block>()

  async function search(word: string, language: Code) {
    const bucket = word.codePointAt(0)! % 64
    const key = language + bucket
    let block = cache.get(key)
    if (!block) {
      if (!files.has(language)) files.set(language, load(language))
      block = files.get(language)!.then(data => unpack(data, bucket, language))
      cache.set(key, block)
      if (cache.size > 10) cache.delete(cache.keys().next().value!)
    }
    const dictionary = await block.catch(error => {
      cache.delete(key)
      files.delete(language)
      throw error
    })
    for (const form of forms(word, language)) {
      const records = [...(custom.get(language)?.get(form) ?? []), ...(dictionary.get(form) ?? [])]
      if (!records.length) continue
      // Prefer literal headwords to conjugated aliases, and common words to proper names.
      const score = (m: Match) => (m.custom ? 100 : 0) + (m.head === form ? 5 : 0) -
        (language === 'zh' && /^[A-Z]/.test(m.reading) ? 2 : 0)
      return records.sort((a,b) => score(b) - score(a)).map(record => ({ ...record, surface: word }))
    }
    return []
  }

  async function longest(text: string, language: Code) {
    const prefix = text.match(/^[\p{L}\p{M}々ー]{1,14}/u)?.[0] ?? ''
    const letters = [...prefix]
    while (letters.length) {
      const part = letters.join('')
      if ((await search(part, language)).length) return part
      letters.pop()
    }
    return ''
  }

  return {
    async words(text: string, language: Code) {
      const result: string[] = []
      let remaining = text.trim().slice(0, 160)
      const segmenter = new Intl.Segmenter(language, { granularity: 'word' })
      while (remaining && result.length < 40) {
        const match = await longest(remaining, language)
        const first = segmenter.segment(remaining).containing(0)!
        if (match || first.isWordLike) result.push(match || first.segment)
        remaining = remaining.slice((match || first.segment).length).trimStart()
      }
      return result
    },
    async underPointer(text: string, offset: number, language: Code) {
      let best = ''
      for (let i = offset; i >= Math.max(0, offset - 7); i--) {
        if (!/[\p{L}\p{M}々ー]/u.test(text[i])) break
        const word = await longest(text.slice(i), language)
        if (i + word.length > offset && word.length > best.length) best = word
      }
      return best
    },
    configure(imports: Imports) {
      custom.clear()
      for (const lang of Object.keys(sources) as Code[]) {
        const data = imports[lang]
        if (data) custom.set(lang, parseTSV(data, lang))
      }
    },
    async lookup(text: string, langs: Code[]) {
      const word = text.trim().normalize('NFKC')
      if (!word || word.length > 100) return []
      return (await Promise.all(langs.map(lang => search(word, lang)))).flat()
    }
  }
}
