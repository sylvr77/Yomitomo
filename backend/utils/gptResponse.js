import openai from '../openai.js';
import { META_PROMPT } from './constants.js';

export async function waitingForAIResponse({
    message, previousMessages, highlightedText = '', isTranslationRequest
}) {
    if (!openai) {
        return isTranslationRequest
            ? '[Mock translation] 仕方がない — It can’t be helped.'
            : '[Mock explanation] 仕方がない (しかたがない) expresses acceptance of something beyond your control. Example: 雨だから仕方がない。';
    }

    const response = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
            { role: 'system', content: META_PROMPT },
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
