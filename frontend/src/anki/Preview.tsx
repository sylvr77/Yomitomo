import { useState } from 'react'

export function Preview({ rows }: { rows: [string, string][] }) {
  const [back, setBack] = useState(false)
  const front = rows[0]?.[1] || '…'
  const text = back ? rows.slice(1).map(r => r[1]).filter(Boolean).join('\n') : ''
  return <button className="flash" type="button" onClick={() => setBack(!back)}>
    <small>{back ? 'BACK' : 'FRONT'}</small>
    <strong>{front.replace(/\{\{c1::(.+?)\}\}/g, back ? '$1' : '[…]')}</strong>
    {text && <span>{text}</span>}
    <small>↻ Flip card</small>
  </button>
}
