import { vocabulary } from '../utils/vocabulary.js';
import { waitingForAIResponse } from '../utils/gptResponse.js';

export async function chatWithGPT(req, res) {
    const { message, previousMessages, highlightedText = '' } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ message: 'Message cannot be empty.' });
    }
    if (typeof highlightedText !== 'string' || !Array.isArray(previousMessages) ||
        !previousMessages.every(m => ['user', 'bot'].includes(m?.sender) && typeof m.message === 'string')) {
        return res.status(400).json({ message: 'Invalid selection or chat history. Refresh the page and retry.' });
    }

    try {
        const text = await waitingForAIResponse(req.body);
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
        res.json(await vocabulary(expression.trim()));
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
