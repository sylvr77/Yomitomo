import 'dotenv/config';
import OpenAI from 'openai';

const model = process.env.OPENAI_MODEL?.trim() || 'gpt-6-luna';
export const textOptions = model === 'gpt-6-luna' ? { model, reasoning_effort: 'none' } : { model };

const apiKey = process.env.OPENAI_API_KEY?.trim();
export const mockAI = process.argv.includes('--mock') ||
    (process.env.MOCK_AI?.toLowerCase() === 'true') || !apiKey;

export default mockAI ? null : new OpenAI({ apiKey, timeout: 20000, maxRetries: 0 });
