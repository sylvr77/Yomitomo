import { languagePrompt, codes } from './constants.js';
import { sampleFor } from './samples.js';
import openai from '../openai.js';

const fields = ['reading', 'meaning', 'partOfSpeech', 'sentence', 'translation'];
const schema = {
    type: 'object',
    properties: {
        ...Object.fromEntries(fields.map(field => [field, { type: 'string' }])),
        language: { type: 'string', enum: [...codes, 'und', 'other'] }
    },
    required: [...fields, 'language'],
    additionalProperties: false,
};

export async function vocabulary(expression, sentence, languages) {
    if (!openai) return sampleFor(expression, sentence, languages);

    const response = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
            { role: 'system', content: `Create a plain text vocabulary note. ${languagePrompt(languages)} Return the source language code (zh for Mandarin, yue for Cantonese, other for unlisted languages, und for uncertainty), reading, concise meaning, part of speech, a natural example in the source language and its translation. If a sentence is supplied, use it verbatim, translate it and explain the meaning in its context.` },
            { role: 'user', content: JSON.stringify({ expression, sentence }) }
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'vocabulary', strict: true, schema } }
    });
    const { language: detected, ...card } = JSON.parse(response.choices[0]?.message?.content ?? '{}');
    const language = languages.learning === 'auto' ? detected : languages.learning;
    if (![...codes, 'und', 'other'].includes(language) || !fields.every(field => typeof card?.[field] === 'string') || !card.meaning.trim()) {
        throw new Error('Incomplete vocabulary response');
    }
    if (sentence) card.sentence = sentence;
    if (languages.reading === 'none') card.reading = '';
    return { mock: false, language, card };
}
