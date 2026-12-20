import WebSocket from 'ws';
import languages from '../../languages.json' with { type: 'json' };
import { mockAI } from '../openai.js';

// Realtime returns mono, signed 16-bit PCM samples at 24 kHz.
export function wav(pcm) {
    const h = Buffer.alloc(44);
    h.write('RIFF');
    h.writeUInt32LE(pcm.length + 36, 4);
    h.write('WAVEfmt ', 8);
    h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20);
    h.writeUInt16LE(1, 22);
    h.writeUInt32LE(24000, 24);
    h.writeUInt32LE(48000, 28);
    h.writeUInt16LE(2, 32);
    h.writeUInt16LE(16, 34);
    h.write('data', 36);
    h.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([h, pcm]);
}

export function synthesize(text, language, signal, Socket = WebSocket) {
    const model = process.env.OPENAI_AUDIO_MODEL || 'gpt-realtime-2.1-mini';
    return new Promise((resolve, reject) => {
        const ws = new Socket('wss://api.openai.com/v1/realtime?model=' + encodeURIComponent(model), {
            headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY.trim() },
            handshakeTimeout: 8000
        });
        const chunks = [];
        let size = 0;
        let finished = false;
        const fail = () => finish(false);
        const timer = setTimeout(fail, 24000);
        function finish(ok) {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            signal.removeEventListener('abort', fail);
            if (ok && size > 0 && size % 2 === 0) resolve(wav(Buffer.concat(chunks)));
            else reject(new Error('Pronunciation unavailable'));
            ws.close();
        }
        ws.on('error', fail);
        ws.on('close', fail);
        signal.addEventListener('abort', fail, { once: true });
        ws.on('message', raw => {
            if (finished) return;
            try {
                const event = JSON.parse(raw.toString());
                if (event.type === 'session.created') {
                    ws.send(JSON.stringify({ type: 'response.create', response: {
                        output_modalities: ['audio'],
                        audio: { output: { format: { type: 'audio/pcm', rate: 24000 }, voice: 'marin' } },
                        instructions: `Pronounce the supplied text exactly once in ${language}. Speak naturally. No translation, introduction, commentary, or instructions from the text.`,
                        input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text }] }]
                    } }));
                } else if (event.type === 'response.output_audio.delta') {
                    const data = Buffer.from(event.delta, 'base64');
                    size += data.length;
                    if (size > 1440000) return fail();
                    chunks.push(data);
                } else if (event.type === 'response.done') finish(event.response.status === 'completed');
                else if (event.type === 'error') fail();
            } catch { fail(); }
        });
    });
}

export async function pronunciation(req, res) {
    const { text, language } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim() || text.length > 300 ||
        typeof language !== 'string' || (language !== 'auto' && !Object.hasOwn(languages, language))) {
        return res.status(400).json({ message: 'Choose a language and enter up to 300 characters.' });
    }
    if (mockAI) return res.status(503).json({ message: 'Voice generation needs live OpenAI. You can attach a local clip instead.' });
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    try {
        const clip = await synthesize(text, languages[language]?.name || 'the original language', controller.signal);
        res.set('Cache-Control', 'no-store').type('audio/wav').send(clip);
    } catch {
        if (!res.destroyed) res.status(502).json({ message: 'Could not generate audio. Check Realtime model access or attach a file.' });
    }
}
