import { pronunciation } from './utils/pronunciation.js';
import { createVocabulary } from './controllers/ChatControllers.js';
import express from 'express';
import { mockAI } from './openai.js';
import ChatRoutes from './routes/ChatRoutes.js';

const app = express();
const port = Number(process.env.PORT || 5000);

app.use(express.json());
app.use('/api/chat', ChatRoutes);
app.post('/api/vocabulary', createVocabulary);
app.post('/api/pronunciation', pronunciation);
app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 413) {
        return res.status(413).json({ message: 'Request too large. Select a shorter passage.' });
    }
    res.status(400).json({ message: 'Invalid JSON request.' });
});

export const server = app.listen(port, '127.0.0.1', function () {
    console.log(`Yomitomo listening on http://127.0.0.1:${this.address().port} (${mockAI ? 'mock AI' : 'live OpenAI'})`);
}).on('error', error => {
    console.error(`Cannot start Yomitomo on port ${port} (${error.code}). Check PORT and other running servers.`);
    process.exitCode = 1;
});
