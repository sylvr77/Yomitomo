import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

process.env.PORT = '0';
process.env.MOCK_AI = 'true';
process.env.OPENAI_API_KEY = 'unused-test-key';
const { server } = await import('./server.js');
after(() => server.close());
if (!server.listening) await once(server, 'listening');

function post(body, path = 'chat') {
    return fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
}

for (const isTranslationRequest of [true, false]) {
    const mode = isTranslationRequest ? 'translation' : 'explanation';
    test(`returns a labeled mock ${mode} even with a key`, async () => {
        const response = await post({ message: 'Example', previousMessages: [], isTranslationRequest });
        assert.equal(response.status, 200);
        const data = await response.json();
        assert.equal(data.sender, 'bot');
        assert.ok(data.message.startsWith(`[Mock ${mode}]`));
    });
}

test('rejects empty questions and malformed conversation history', async () => {
    for (const body of [{ message: ' ', previousMessages: [] }, { message: 'Example', previousMessages: [null] }]) {
        const response = await post(body);
        assert.equal(response.status, 400);
        assert.ok((await response.json()).message);
    }
});


test('vocabulary returns a labeled sample without contacting OpenAI', async () => {
    const response = await post({ expression: '仕方がない' }, 'vocabulary');
    assert.equal(response.status, 200);
    const { mock, card } = await response.json();
    assert.equal(mock, true);
    assert.equal(card.reading, 'しかたがない');
    assert.ok(card.meaning && card.sentence && card.translation && card.partOfSpeech);
});

test('vocabulary rejects empty and excessively long selections', async () => {
    for (const expression of ['', 'a'.repeat(1001)]) {
        const response = await post({ expression }, 'vocabulary');
        assert.equal(response.status, 400);
    }
});


test('mock lookup preserves context without inventing a translation', async () => {
    const sentence = 'それは仕方がない。';
    const response = await post({ expression: '仕方がない', sentence }, 'vocabulary');
    const { card } = await response.json();
    assert.equal(card.sentence, sentence);
    assert.equal(card.translation, '');
});

test('invalid sentence context is rejected', async () => {
    const response = await post({ expression: '猫', sentence: 99 }, 'vocabulary');
    assert.equal(response.status, 400);
});


test('detects mock languages and returns language-specific readings', async () => {
    for (const [expression, code, reading] of [
        ['hola', 'es', '/ˈola/'], ['你好', 'zh', 'nǐ hǎo'], ['多謝', 'yue', 'do1 ze6'],
        ['bonjour', 'fr', '/bɔ̃.ʒuʁ/'], ['안녕하세요', 'ko', 'annyeonghaseyo']
    ]) {
        const data = await (await post({ expression }, 'vocabulary')).json();
        assert.equal(data.language, code);
        assert.equal(data.card.reading, reading);
    }
});

test('explicit source and reading preferences affect sample generation', async () => {
    const body = { expression: '안녕하세요', languages: { learning: 'ko', reading: 'hangul' } };
    assert.equal((await (await post(body, 'vocabulary')).json()).card.reading, body.expression);
    body.languages.reading = 'none';
    assert.equal((await (await post(body, 'vocabulary')).json()).card.reading, '');
    body.languages.learning = 'es';
    assert.equal((await post(body, 'vocabulary')).status, 422);
});

test('both endpoints reject unknown settings before constructing prompts', async () => {
    const body = { expression: 'hola', message: 'test', previousMessages: [], languages: { translation: 'unsupported' } };
    assert.equal((await post(body)).status, 400);
    assert.equal((await post(body, 'vocabulary')).status, 400);
});


test('pronunciation validates input and never bills in mock mode', async () => {
    assert.equal((await post({ text: '', language: 'ja' }, 'pronunciation')).status, 400);
    assert.equal((await post({ text: '食べる', language: 'ja' }, 'pronunciation')).status, 503);
});
