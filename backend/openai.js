import 'dotenv/config';
import OpenAI from 'openai';

const apiKey = process.env.OPENAI_API_KEY?.trim();
export const mockAI = process.argv.includes('--mock') ||
    (process.env.MOCK_AI?.toLowerCase() === 'true') || !apiKey;

export default mockAI ? null : new OpenAI({ apiKey, timeout: 20000, maxRetries: 0 });
