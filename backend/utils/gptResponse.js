import openai from '../openai.js';
import { sampleFor } from './samples.js';
import { languagePrompt } from './constants.js';

export async function waitingForAIResponse({
    message, previousMessages, highlightedText = '', isTranslationRequest, languages
}) {
    if (!openai) {
        const example = sampleFor(highlightedText.trim(), '', languages);
        const label = isTranslationRequest ? 'translation' : 'explanation';
        if (!example) return `[Mock ${label}] Choose a sample word in Lookup or switch to live AI.`;
        const { meaning, sentence, translation } = example.card;
        return `[Mock ${label}] ${highlightedText} — ${meaning}. ${sentence} ${translation}`;
    }

    const response = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
            { role: 'system', content: `You are a language tutor. Explain grammar, vocabulary and usage clearly in under 200 words unless asked for detail. ${languagePrompt(languages)} ${isTranslationRequest ? 'Translate only the highlighted material into the selected translation language.' : 'Honor explicit requests for another language or transcription.'}` },
            ...previousMessages.slice(-5).map(msg => ({
                role: msg.sender === 'user' ? 'user' : 'assistant',
                content: msg.message,
            })),
            { role: 'user', content: `Highlighted text: ${highlightedText}\nQuestion: ${message}` },
        ],
        temperature: 0.7,
        presence_penalty: 0.1,
    });
    const text = response.choices[0]?.message?.content;
    if (!text?.trim()) throw new Error('Empty AI response');
    return text;
}
