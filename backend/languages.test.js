import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.OPENAI_MODEL = '';
process.env.MOCK_AI = 'false';
process.env.OPENAI_API_KEY = 'local-test-only';
const { default: client } = await import('./openai.js');
const { vocabulary } = await import('./utils/vocabulary.js');
const { waitingForAIResponse } = await import('./utils/gptResponse.js');

test('live request builders respect three independent language settings', async t => {
    const calls = [];
    const content = JSON.stringify({ language: 'ja', meaning: 'Hallo', reading: 'ola', partOfSpeech: 'Gruß', sentence: 'Hola', translation: 'Bonjour' });
    t.mock.method(client.chat.completions, 'create', async request => {
        calls.push(request);
        return { choices: [{ message: { content } }] };
    });
    const languages = { learning: 'es', explanation: 'de', translation: 'fr', reading: 'none' };
    const entry = await vocabulary('hola', '', languages);
    assert.equal(entry.language, 'es');
    assert.equal(entry.card.reading, '');
    await waitingForAIResponse({ languages, message: 'Translate', previousMessages: [], isTranslationRequest: true });
    for (const request of calls) {
        assert.equal(request.model, 'gpt-6-luna');
        assert.equal(request.reasoning_effort, 'none');
        assert.equal('temperature' in request, false);
        const prompt = request.messages[0].content;
        assert.match(prompt, /Spanish/);
        assert.match(prompt, /labels in German/);
        assert.match(prompt, /translations into French/);
    }
    assert.match(calls[1].messages[0].content, /Translate only/);
    assert.ok(calls[0].response_format.json_schema.schema.required.includes('language'));
});
