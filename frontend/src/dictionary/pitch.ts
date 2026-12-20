export function morae(reading: string) {
  const result: string[] = []
  for (const kana of reading.normalize('NFKC')) {
    if (result.length && /[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]/.test(kana)) result[result.length-1] += kana
    else result.push(kana)
  }
  return result
}

export function pattern(reading: string, drop: number) {
  const units = morae(reading)
  const name = drop === 0 ? 'Heiban' : drop === 1 ? 'Atamadaka' : drop === units.length ? 'Odaka' : 'Nakadaka'
  // The final marker shows the following particle to distinguish flat and final drops.
  const points = [...units, '○'].map((text, i) => ({
    text, high: drop === 1 ? i === 0 : i > 0 && (!drop || i < drop)
  }))
  return { name, points }
}

let index: Promise<Record<string, number[]>> | undefined
async function load() {
  const response = await fetch('/dictionaries/pitch.bin')
  if (!response.ok || !response.body) throw new Error('Pitch data unavailable')
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
}

export async function accents(word: string, reading: string): Promise<number[]> {
  if (!word || !reading) return []
  index ??= load().catch(error => { index = undefined; throw error })
  const data = await index
  const positions = data[(word + '\t' + reading).normalize('NFKC')] ?? []
  return positions.filter(n => n <= morae(reading).length)
}
