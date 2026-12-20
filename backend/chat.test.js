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
