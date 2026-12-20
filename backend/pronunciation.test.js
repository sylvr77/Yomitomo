import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';

process.env.OPENAI_API_KEY = 'local-test-only';
const { synthesize } = await import('./utils/pronunciation.js');

class Socket extends EventEmitter {
    constructor() {
        super();
        queueMicrotask(() => this.emit('message', '{"type":"session.created"}'));
    }
    send(payload) {
        this.request = JSON.parse(payload);
        for (const delta of ['AQI=', 'AwQ=']) {
            this.emit('message', JSON.stringify({ type: 'response.output_audio.delta', delta }));
        }
        this.emit('message', JSON.stringify({ type: 'response.done', response: { status: 'completed' } }));
    }
    close() { this.emit('close'); }
}

test('pronunciation builds a single WAV from ordered audio events', async () => {
    const clip = await synthesize('猫', 'Japanese', new AbortController().signal, Socket);
    assert.equal(clip.toString('ascii', 0, 4), 'RIFF');
    assert.equal(clip.toString('ascii', 8, 12), 'WAVE');
    assert.equal(clip.readUInt32LE(24), 24000);
    assert.equal(clip.readUInt32LE(40), 4);
    assert.deepEqual([...clip.subarray(44)], [1,2,3,4]);
});

test('interrupted audio is never returned as a valid clip', async () => {
    class Interrupted extends Socket {
        send() {
            this.emit('message', '{"type":"response.output_audio.delta","delta":"AQI="}');
            this.emit('close');
        }
    }
    await assert.rejects(synthesize('猫', 'Japanese', new AbortController().signal, Interrupted), /unavailable/);
});
