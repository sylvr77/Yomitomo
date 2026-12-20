import { useEffect, useState } from 'react'
import { accents, pattern } from './pitch'

export function PitchGraph({ word, reading }: { word: string, reading: string }) {
  const [drops, setDrops] = useState<number[]>([])
  useEffect(() => {
    let active = true
    setDrops([])
    accents(word, reading).then(result => { if (active) setDrops(result) }).catch(() => {})
    return () => { active = false }
  }, [word, reading])
  if (!drops.length) return null
  return <div className="pitch">
    <small>JAPANESE PITCH · {word}</small>
    {drops.map(drop => {
      const { name, points } = pattern(reading, drop)
      return <div className="pitchRow" key={drop}>
        <div lang="ja" className="contour">{points.map(({text, high}, i) =>
          <span className={high ? 'high' : ''} key={i}>{text}</span>)}</div>
        <span>{name} [{drop}]</span>
      </div>
    })}
    <details><summary>How to read pitch</summary>
      A raised line marks high pitch. The number counts sound units before the drop. Zero means no drop. ○ represents a following particle.
      {' '}<a href="/dictionaries/sources.html" target="_blank" rel="noreferrer">Kanjium</a>
    </details>
  </div>
}
