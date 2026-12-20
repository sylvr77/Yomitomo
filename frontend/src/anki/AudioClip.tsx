import { useEffect, useState } from 'react'
import type { Source } from '../languages'

export type Clip = { data: string, filename: string, field: string, generated: boolean }
type Props = {
  fields: string[], expression: string, language: Source, clip?: Clip,
  change: (clip?: Clip) => void, loading: (pending: boolean) => void
}

export function AudioClip({ fields, expression, language, clip, change, loading }: Props) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [field, setField] = useState(clip?.field || '')
  const preferred = fields.find(f => /^(audio|sound|pronunciation|音声)$/i.test(f))
  const fallback = fields.find(f => /^(back|meaning|definition|back extra)$/i.test(f))
  const target = fields.includes(field) ? field : preferred || fallback || fields[1] || fields[0] || ''
  const extension = clip?.filename.split('.').pop()
  const url = clip ? 'data:audio/' + (extension === 'mp3' ? 'mpeg' : 'wav') + ';base64,' + clip.data : ''
  useEffect(() => {
    if (clip && clip.field !== target && target) change({ ...clip, field: target })
  }, [target, clip, change])

  async function prepare(file?: File) {
    setError('')
    setPending(true)
    loading(true)
    try {
      let blob: Blob
      if (file) blob = file
      else {
        const response = await fetch('http://127.0.0.1:5000/api/pronunciation', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language, text: expression }), signal: AbortSignal.timeout(28000)
        }).catch(() => { throw new Error('Start the live backend or choose a local clip.') })
        if (!response.ok) throw new Error((await response.json()).message)
        blob = await response.blob()
      }
      if (blob.size > 2000000 || !blob.size) throw new Error('Choose a nonempty MP3 or WAV of up to 2 MB.')
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const header = String.fromCharCode(...bytes.slice(0,12))
      const ext = header.startsWith('RIFF') && header.endsWith('WAVE') ? 'wav' :
        header.startsWith('ID3') || (bytes[0] === 255 && bytes[1] >= 224) ? 'mp3' : ''
      if (!ext) throw new Error('Choose an MP3 or WAV recording.')
      const context = new OfflineAudioContext(1, 1, 24000)
      await context.decodeAudioData(bytes.buffer.slice(0)).catch(() => { throw new Error('This recording cannot be played.') })
      let binary = ''
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i+8192))
      change({ data: btoa(binary), filename: 'yomitomo-' + crypto.randomUUID() + '.' + ext, field: target, generated: !file })
    } catch (e) { setError((e as Error).message) }
    finally { setPending(false); loading(false) }
  }

  return <section className="audioClip">
    <h2>Pronunciation audio</h2>
    <p className="hint">Attach an MP3 or WAV locally, or send the expression to OpenAI to generate an AI voice. Generation may incur charges.</p>
    <input aria-label="Choose audio" type="file" accept=".mp3,.wav" onChange={e => {
      const file = e.target.files?.[0]
      if (file) prepare(file)
      e.target.value = ''
    }} />
    <button disabled={pending || !expression.trim() || expression.length > 300} onClick={() => prepare()}>
      {pending ? 'Preparing…' : 'Generate AI audio'}
    </button>
    {error && <p role="alert" className="error">{error}</p>}
    {clip && <>
      <small>{clip.generated ? 'AI-generated voice' : 'Local recording'}</small>
      <audio controls src={url} />
      <label>Attach to field<select value={target} onChange={e => setField(e.target.value)}>
        {fields.map(name => <option key={name}>{name}</option>)}
      </select></label>
      <div className="line"><a href={url} download={clip.filename}>Download {extension?.toUpperCase()}</a>
        <button onClick={() => { change(undefined); setError('') }}>Remove audio</button></div>
    </>}
  </section>
}
