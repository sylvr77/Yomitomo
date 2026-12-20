# Yomitomo (読み友)

Yomitomo means “reading buddy” in Japanese. Highlight text on a webpage, translate it into English, or ask a question about vocabulary or grammar in a Chrome sidebar. Lock the selection to keep it while reading further. Create editable Anki notes from a selection or start with a blank note. Japanese, Mandarin and Korean dictionaries ship with the extension.

![Yomitomo sidebar](frontend/src/assets/Yomitomo_Screenshot.png)

## Start developing

Use Chrome 116 or newer, Git, and Node.js 22.13+ (or a newer LTS release) with npm. Run all commands from the repository root.

```sh
git clone https://github.com/sylvr77/Yomitomo.git
cd Yomitomo
npm ci
npm run dev:mock
```

The single root lockfile covers both npm workspaces. If you already have the repository, skip cloning. Use `npm install` when changing dependencies.

1. Wait for the terminal to show `mock AI` and the first Vite build to finish. Leave the terminal running.
2. Open `chrome://extensions/`, enable **Developer mode**, choose **Load unpacked**, and select **frontend/dist**.
3. Open or refresh an ordinary webpage. Press **Ctrl+Shift+K** or choose **Open Yomitomo** from the extension popup.
4. Highlight text and click translate or ask a question. Mock mode provides fixed English samples for 仕方がない, 你好, 多謝, 안녕하세요, hello, hola, bonjour, hallo, ciao and olá. It makes no OpenAI requests.

**After editing** React, CSS, the manifest, or extension scripts, wait for Vite to rebuild, click **Reload** on Yomitomo in `chrome://extensions/`, then refresh the webpage. Backend code changes restart the API automatically. Stop development with Ctrl+C.

## Shortcuts and floating lookup

The popup and side panel show a first-run guide. Click **Shortcuts** to reopen it, toggle floating definitions, or customize Chrome bindings. Chrome reports the actual shortcuts there, including unassigned commands.

| Default shortcut | Action |
| --- | --- |
| Hold Shift and hover | Show a local Japanese, Mandarin or Korean definition near the cursor, even with the panel closed |
| Release Shift or press Esc | Hide the floating definition |
| Ctrl+Shift+K | Open the reading panel or toggle it on supported Chrome versions |
| Ctrl+Shift+Y | Open the extension popup |
| Enter in Chat | Send |
| Shift+Enter in Chat | Insert a line break |

The floating definition is an offline preview. To choose a different reading, review a sentence or make a card, open the panel and hover again. Locking the panel pauses selection tracking while the tooltip remains independent.

Japanese results with an exact headword and reading match show accent numbers in the tooltip and a pitch graph in the panel. These are dictionary patterns, including alternative drops when available. They describe the base form, which can differ from a conjugation in context. The final circle indicates the pitch of a following particle. To rebuild the index run `node scripts/pitch.mjs PATH_TO_ACCENTS_TXT` using the Kanjium data linked in [sources](frontend/public/dictionaries/sources.html).

## Offline lookup

Run `npm ci` and `npm run build` once, then load `frontend/dist` as described above. No API key, running server, or dictionary download is needed for local definitions.

Open Lookup and select text, type in the expression box, or hold **Shift** while hovering over a word in an ordinary webpage. The side panel searches automatically. Lock a selection to pause page tracking.

| Language | Try | Coverage |
| --- | --- | --- |
| Japanese | 食べました | JMdict spellings, kana, common conjugations and dictionary forms |
| Mandarin | 学习 or 學習 | CC-CEDICT simplified and traditional spellings with tone-marked Pinyin |
| Korean | 먹었어요 | English Wiktionary Hangul entries, conjugated aliases, common particles, romanization and available IPA |

- If a term such as 学生 appears in both Japanese and Mandarin, choose the language or set it in Settings. When a whole passage has no match, click a suggested word. Splitting uses longest dictionary matches and browser word boundaries. It considers up to 160 characters and 40 tokens. Conjugation and segmentation are approximate.
- Choose a dictionary entry and optionally a single meaning for Anki. The draft preserves the selected spelling and page context. The displayed reading for inflected forms belongs to the headword. Use **Look up** followed by that headword to switch to the base form.
- Bundled definitions are in English. **Explain with AI** and **Use AI lookup** are explicit requests for the configured backend. They send the expression and included sentence. No automatic AI request occurs on a miss. **Back to dictionary** restores the local result.
- **Settings → Offline dictionaries** accepts one local UTF-8 TSV file per language, each up to 1 MiB. Use one line per term with tab-separated word, reading, definition and optional part of speech. Leave the reading column empty if unknown. Skip a line with a leading `#`. Importing replaces the personal list for that language. Personal matches appear first and can be removed without changing bundled files.

### Dictionary maintenance

See [credits and data licenses](frontend/public/dictionaries/sources.html). The bundled indexes use CC BY-SA 4.0. Data licensing is separate from the code license. The extension loads compressed files on demand and decompresses individual blocks in memory. These assets add about 25 MB.

To regenerate with `npm run dictionaries -- PATH_TO_INPUT_FOLDER`, supply the following inputs in a separate directory. The maintenance command is optional. Rebuild and reload Chrome after regeneration.

- `jmdict-eng-3.6.2.json` extracted from the [JMdict Simplified English release](https://github.com/scriptin/jmdict-simplified/releases/tag/3.6.2%2B20261215195728).
- `zh.gz` from the [MDBG CC-CEDICT UTF-8 gzip download](https://www.mdbg.net/chinese/dictionary?page=cc-cedict).
- `ko.jsonl` from [Kaikki Korean](https://kaikki.org/dictionary/Korean/), the English Wiktionary postprocessed export. This upstream format is deprecated. Verify it and update the credits before refreshing dictionary data.

## Use live AI

Create `backend/.env` from [backend/.env.example](backend/.env.example) if it does not already exist. Keep your key in that ignored file. Never put it in the frontend or commit it.

```dotenv
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-6-luna
OPENAI_AUDIO_MODEL=gpt-realtime-2.1-mini
PORT=5000
```

Stop any running development command, then run `npm run dev`. Check the startup message for **live OpenAI**. Live requests send your selection, question and up to five previous chat messages to OpenAI and may incur charges. Use trusted pages for development. The native side panel connects to a content script on the active tab. The Anki editor also works in a separate window.

With a missing or blank key, `npm run dev` falls back to mock mode. Set `MOCK_AI=true` or use `npm run dev:mock` to force sample replies even with a key. Restart after changing configuration.

## Language settings

Click the gear or the language badge above the selection. The settings apply to learning content. Popup interface language is separate.

- **Learning language** defaults to Auto-detect. Live lookup uses the expression and optional context. Choose a language explicitly for short or ambiguous selections. See [languages.json](languages.json) for the 26 presets.
- **Explanations** sets the language of definitions, part-of-speech labels and chat answers. **Translations** sets the destination for example sentences and the Chat translation button. Both default to English. Use live AI for customized output languages and vocabulary outside local dictionary coverage.
- **Reading system** defaults to Japanese kana, Mandarin Pinyin, Cantonese Jyutping, Korean Revised Romanization and IPA elsewhere. Choose IPA or None explicitly, or Hangul when learning Korean.
- **Pronunciation** matches the learning language or uses a chosen voice language. Before lookup Chrome can sometimes identify the selection locally. If it cannot, run Lookup first or choose a language manually.
- **Anki** remembers each language's deck, note type, tags and per-type field mappings in Chrome. Earlier global preferences are used for Japanese only. Pick a deck in the editor before using Quick add. If detection is inconclusive, Quick add stays hidden. Confirm the language and destination in the editor. Yomitomo never creates a deck automatically.

## Read in the side panel

Click **Open Yomitomo** or press Ctrl+Shift+K. Drag the Chrome panel edge to resize it. Lock a selection to keep it across tabs. The sun/moon button toggles dark mode. Settings controls readings, sentence capture and local history.

- **Lookup** accepts highlighted or typed text. It captures up to 1,000 characters of the expression and tries to find the surrounding sentence in the same text block. Review the context checkbox before requesting an AI lookup. Local lookups run inside the extension. The speaker uses browser speech synthesis with available voices, preferring a matching local voice.
- **Chat** uses the selection for questions or one-click translation. Clear the conversation to reset history. Switching sidebar tabs preserves chat and edited drafts while the panel stays open.
- **Anki** opens the embedded editor. Use **Review in Anki** to transfer a lookup or **Open window** for the standalone editor. The popup also creates blank notes. **Quick add** saves directly using remembered preferences and duplicate checks. The ten most recent successfully saved expressions, deck names and IDs are stored locally. Clearing this list leaves Anki intact.

## Create Anki notes

1. Open Anki Desktop with [AnkiConnect](https://ankiweb.net/shared/info/2055492159) installed. The editor expects the local v6 API at `http://127.0.0.1:8765` without an API key. Open the intended profile first.
2. Select a word and switch to **Anki**, or use **Review in Anki** after a lookup. Review the prefilled source URL, which excludes the query and fragment.
3. Choose a deck and note type. Basic uses Expression and Combined answer. **Create Japanese note type** asks before installing a seven-field recognition template in the active Anki profile. Standard **Cloze** masks the first exact occurrence of the expression in the sentence. Image Occlusion is unsupported.
4. Enter fields manually or choose **Generate with AI**. This sends the expression and current sentence to `POST /api/vocabulary` and fills the reading, meaning, part of speech, sentence and translation. Use a model supporting structured JSON. For mock generation try **hola** with Auto-detect or Spanish. Custom mock sentences have no generated translation.
5. Click the card to flip the text preview. It approximates front and back without executing custom template HTML. Expand **Field mapping** to inspect each field. Edit the draft, separate tags with spaces, and review the text mapped to each Anki field. Choose **Leave empty** to skip a field. Chrome remembers the deck, note type, tags and per-type mapping locally.
6. **Add to Anki** checks the note with `canAddNotes` and submits it with `addNote` only if accepted. The editor displays the note ID on success. Anki creates cards according to the chosen note type.

**Mock AI still saves to your real Anki collection.** Close the editor before clicking Add to Anki or Quick add if you only want to preview. Manual editing and saving work without the Express server. Use **Reconnect** after opening Anki or **Refresh** after changing decks or profiles.

## Pronunciation audio for Anki

Open **Review in Anki** or the standalone editor. In **Pronunciation audio**, choose an MP3 or WAV up to 2 MB. The file stays local. Alternatively, **Generate AI audio** explicitly sends the expression (up to 300 characters) and language to the backend for paid OpenAI Realtime synthesis. The default text model is GPT-6 Luna. Voice generation uses a separate speech-capable model and requires live API access.

Preview the recording, download it if desired, and select the destination field. Choose a field rendered by the note template. Audio is sent with the note through AnkiConnect after duplicate validation. Quick add stays text-only. Browser speech playback does not attach audio. Mock mode supports local files but never generates paid speech.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the backend and continuously build the extension |
| `npm run dev:mock` | Run the same workflow with fixed local AI samples |
| `npm run start:backend` | Run just the local Express API |
| `npm run start:frontend` | Open the Vite UI preview, usually at http://localhost:5173/src/overlay/overlay.html |
| `npm run build` | Type-check and build the extension once into `frontend/dist` |
| `npm test` | Run chat, vocabulary, offline dictionary and Anki tests with simulated AI and Anki responses |
| `npm run lint` | Lint frontend TypeScript and React code |

The [popup preview](http://localhost:5173/src/popup/index.html) and sidebar preview are for layout work. Chrome messaging and chat require the unpacked extension. Watch builds skip type checking, so run `npm run build` before submitting changes.

## Troubleshooting

- **Cannot reach Yomitomo** — Check that the server started on port 5000. The panel posts to `http://127.0.0.1:5000/api/chat`. If you change the backend port, update [ChatSection.tsx](frontend/src/overlay/ChatSection.tsx) and [vocabulary.ts](frontend/src/anki/vocabulary.ts) too and reload the extension.
- **Shortcut does nothing** — Check `chrome://extensions/shortcuts`. The suggested shortcuts are Ctrl+Shift+Y for the popup and Ctrl+Shift+K for the sidebar. Try a regular website outside Chrome settings and the Chrome Web Store.
- **Old UI or disconnected extension** — Verify Chrome loaded `frontend/dist`, reload the extension, and refresh the tab.
- **Unexpected sample replies** — Check the terminal mode, the key in `backend/.env`, and any `MOCK_AI` override. Stop `dev:mock` before starting `dev`.

## Project layout

- [frontend/src](frontend/src) contains the React popup and native side panel built with TypeScript, CSS and Vite.
- [frontend/public](frontend/public) contains the Chrome Manifest V3 configuration, content script and background service worker.
- [backend](backend) contains the Express chat and vocabulary APIs, language prompt and OpenAI client.
- [frontend/src/anki](frontend/src/anki) contains the editor, field mapping and AnkiConnect client. The panel and standalone editor share the same Anki client.

## Authors

- Ronin Silvestre — 7sr7
- Haoyuan Chen — ChenHY1217
