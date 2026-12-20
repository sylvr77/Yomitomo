import { languages, type Preferences } from '../languages'
import { useEffect, useRef, useState } from 'react'
import { FiSend, FiTrash2 } from 'react-icons/fi'

type Message = { sender: 'bot' | 'user', message: string }
export default function ChatSection({ text, preferences }: { text: string, preferences: Preferences }) {
  const [history, setHistory] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [history, pending])

  async function send(message: string, translate = false) {
    if (!message.trim() || pending) return
    setError('')
    setPending(true)
    if (!translate) setInput('')
    const next: Message[] = [...history, { sender: 'user', message }]
    setHistory(next)
    try {
      const response = await fetch('http://127.0.0.1:5000/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ languages: preferences, message, highlightedText: text, previousMessages: history.slice(-5), isTranslationRequest: translate }),
        signal: AbortSignal.timeout(25000)
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message)
      setHistory([...next, { sender: 'bot', message: data.message }])
    } catch (e) {
      setError(e instanceof TypeError ? 'Cannot reach Yomitomo. Start npm run dev.' : (e as Error).message)
    } finally { setPending(false) }
  }

  const translateLabel = 'Translate to ' + languages[preferences.translation].name
  return <div className="chat">
    <div className="between"><strong>Conversation</strong>
      <button disabled={!history.length || pending} title="Clear conversation" onClick={() => { setHistory([]); setError('') }}><FiTrash2 /> Clear</button>
    </div>
    <div className="thread">
      {!history.length && <div className="intro"><h2>Ask about this passage</h2>
        <p>Explore a grammar point, a nuance, or another way to say it.</p>
        {['Explain the grammar', 'Give me two examples'].map(q =>
          <button key={q} disabled={!text} onClick={() => send(q)}>{q}</button>)}</div>}
      {history.map((m, i) => <div dir="auto" key={i} className={m.sender}>{m.message}</div>)}
      {pending && <p role="status">Thinking…</p>}
      {error && <p className="error">{error}</p>}
      <div ref={end} />
    </div>
    <button className="translate" disabled={!text || pending} onClick={() => send(translateLabel, true)}>{translateLabel}</button>
    <form onSubmit={e => { e.preventDefault(); send(input) }}>
      <textarea dir="auto" aria-label="Question" rows={2} value={input} placeholder="Ask a question…" onChange={e => setInput(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input) } }} />
      <button className="primary" aria-label="Send" disabled={!input.trim() || pending}><FiSend /></button>
    </form>
  </div>
}
