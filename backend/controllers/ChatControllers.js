import { languageSettings } from '../utils/constants.js';
import { vocabulary } from '../utils/vocabulary.js';
import { waitingForAIResponse } from '../utils/gptResponse.js';

export async function chatWithGPT(req, res) {
    const languages = languageSettings(req.body?.languages);
    if (!languages) return res.status(400).json({ message: 'Invalid language settings.' });
    const { message, previousMessages, highlightedText = '' } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ message: 'Message cannot be empty.' });
    }
    if (typeof highlightedText !== 'string' || !Array.isArray(previousMessages) ||
        !previousMessages.every(m => ['user', 'bot'].includes(m?.sender) && typeof m.message === 'string')) {
        return res.status(400).json({ message: 'Invalid selection or chat history. Refresh the page and retry.' });
    }

    try {
        const text = await waitingForAIResponse({ ...req.body, languages });
        res.json({ sender: 'bot', message: text, timestamp: Date.now() });
    } catch (error) {
        aiError(res, error);
    }
}

export async function createVocabulary(req, res) {
    const expression = req.body?.expression;
    if (typeof expression !== 'string' || !expression.trim() || expression.length > 1000) {
        return res.status(400).json({ message: 'Enter an expression of up to 1,000 characters.' });
    }
    try {
        const sentence = req.body.sentence ?? '';
        if (typeof sentence !== 'string' || sentence.length > 1000) {
            return res.status(400).json({ message: 'Use a sentence of up to 1,000 characters.' });
        }
        const languages = languageSettings(req.body.languages);
        if (!languages) return res.status(400).json({ message: 'Invalid language settings.' });
        const entry = await vocabulary(expression.trim(), sentence.trim(), languages);
        if (!entry) return res.status(422).json({ message: 'Mock mode supports fixed examples. Try a suggested word or start live AI.' });
        res.json(entry);
    } catch (error) {
        aiError(res, error);
    }
}

function aiError(res, error) {
    // Avoid sending upstream credentials or provider error details to the page.
    console.error('AI request failed', error.name, error.status);
    if (error.status === 401 || error.status === 403) {
        return res.status(502).json({ message: 'Check OPENAI_API_KEY and model access in backend/.env, then restart the backend.' });
    }
    if (error.status === 429) {
        return res.status(429).json({ message: 'OpenAI usage limit reached. Retry later or check your quota.' });
    }
    res.status(502).json({ message: 'No response from OpenAI. Check your connection and OPENAI_MODEL or run npm run dev:mock.' });
}
