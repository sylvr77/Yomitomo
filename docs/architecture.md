# Yomitomo v1 architecture

[Setup and screenshots](../README.md) · [Reading](#reading-a-page) · [Dictionaries](#offline-dictionaries) · [AI](#ai-and-languages) · [Anki](#anki-notes) · [Storage](#state-and-storage) · [Maintenance](#maintenance)

Start with [Overlay.tsx](../frontend/src/overlay/Overlay.tsx#L23). This component runs in Chrome’s **native side panel**. It turns the current page selection into the expression used by Lookup, Chat and Anki. The floating definition is a separate piece of UI on the webpage.

The extension can read offline with both local services stopped. Express handles optional AI requests. Anki Desktop owns decks, templates, notes, media and scheduling. There is no Yomitomo database.

```mermaid
flowchart TD
    Page["Webpage · contentScript.js"] -->|reader port| Panel["Side panel · Overlay.tsx"]
    Page <-->|tooltip message and reply| Worker["Service worker · background.ts"]
    Worker --> Data["Bundled dictionaries and pitch data"]
    Panel --> Data
    Popup["Toolbar popup"] -->|Open Yomitomo| Panel
    Popup -->|Blank note| Editor["Editor.tsx · panel or window"]
    Panel -->|Review draft| Editor
    Panel -->|Quick add| Save["save.ts · submit"]
    Editor --> Save
    Save --> Client["client.ts"]
    Editor -->|Decks, models and fields| Client
    Client --> Anki["AnkiConnect · 127.0.0.1 port 8765"]
    Panel -->|Chat or vocabulary| API["Express · 127.0.0.1 port 5000"]
    Editor -->|Vocabulary or pronunciation| API
    API -->|Live mode| AI["OpenAI"]
    API -->|Mock text| Samples["samples.js"]
```

## Boot and entry points

The root [package.json](../package.json) coordinates two npm workspaces. [Vite](../frontend/vite.config.ts) builds three HTML pages and a module service worker into `frontend/dist`. It copies `frontend/public` there, including the plain JavaScript content script, icons, manifest and binary dictionaries. Edit the sources, since builds replace the output.

| Where to start | What it controls |
| --- | --- |
| [Manifest V3](../frontend/public/manifest.json) | Registers the toolbar action, panel, worker, commands, page script, storage and loopback access. Keep both icon maps in sync with [the artwork](../frontend/public/icons/yomitomo.svg) and its PNG exports. |
| [Popup entry](../frontend/src/popup/main.tsx) → [Popup.tsx](../frontend/src/Popup.tsx) | Reads the popup language, checks Anki connectivity and opens the panel for the current window or launches a blank editor. |
| [Side panel entry](../frontend/src/overlay/mainOverlay.tsx) → [Overlay.tsx](../frontend/src/overlay/Overlay.tsx#L183) | Mounts React, loads shared styles and switches between Lookup, Chat and Anki. |
| [Standalone entry](../frontend/src/anki/main.tsx) → [Editor.tsx](../frontend/src/anki/Editor.tsx) | Reconstructs a draft from a one-time handoff and mounts the same editor used inside the panel. |
| [background.ts](../frontend/src/background.ts) | Handles tooltip requests and the `toggle_overlay` command. Tracks open windows in memory when Chrome supplies panel events. Falls back to opening the panel when closing is unavailable. |
| [Shortcuts.tsx](../frontend/src/Shortcuts.tsx) | Displays the actual Chrome key assignments, first-run help and floating toggle in both popup and panel. Chrome owns the two extension commands. The page handles Shift and Esc, while Chat handles Enter. |
| [Express entry](../backend/server.js) | Binds to loopback, parses JSON, registers three POST endpoints and reports malformed or oversized requests. [Backend scripts](../backend/package.json) start it with nodemon. |

## Reading a page

### Trace a selection from the webpage to the reader

1. [`useSelection`](../frontend/src/overlay/selection.ts#L6) queries the active tab in the current window and opens a Chrome port named `reader`. It clears stale selections on tab changes or navigation, reconnects after loading and disconnects on cleanup. Locking stops tracking while leaving the current selection in React.
2. [`capture` and `schedule`](../frontend/public/contentScript.js#L78) read the current selection when the port connects and debounce subsequent selection changes by 150 ms. They skip collapsed selections and common editable controls. The expression is capped at 1,000 characters.
3. The content script searches the surrounding text block for sentence boundaries, considering up to 400 characters on each side. It skips oversized blocks and drops context longer than 1,000 characters. It sends the [`Passage`](../frontend/src/overlay/selection.ts#L3) below to the panel. The source keeps the origin and path, dropping query parameters and fragments.
4. [`Overlay` derives the draft](../frontend/src/overlay/Overlay.tsx#L49). A matching AI result takes precedence over the selected dictionary entry. Without either, the expression and optional context still support a manual note. The identity check on `lookup.selection` stops a previous AI result from appearing on a new selection.

```ts
// Example message delivered by the reader port
const passage = {
  expression: "図書館",
  sentence: "土曜日の朝、私は駅の近くにある図書館へ行きました。",
  source: "https://example.org/reading",
  // A pointer lookup can also include hover: { text, offset }.
}
```

[Typing in the expression box](../frontend/src/overlay/Overlay.tsx#L196) starts from a blank passage and drops the old URL and sentence. [`chooseWord`](../frontend/src/overlay/Overlay.tsx#L102) keeps the source and uses the original sentence or passage as context. The [sentence checkbox](../frontend/src/overlay/Overlay.tsx#L203) controls page context in the lookup draft. Chat has its own request format.

### Why Shift-hover works with the panel closed

[`onMove`](../frontend/public/contentScript.js#L120) waits 180 ms after a trusted Shift-mousemove, checks the text under the pointer and builds a single-character range. This starts two independent paths.

| Destination | Path |
| --- | --- |
| Floating definition | [`lookup`](../frontend/public/contentScript.js#L63) sends a short text window and offset to [`tooltip`](../frontend/src/background.ts#L15). The worker finds the longest matching surface, adds Japanese pitch when available and replies. [`showTooltip`](../frontend/public/contentScript.js#L20) renders text in a closed shadow root and positions it within the viewport. |
| Open, unlocked panel | Each attached reader calls `capture(range)`. The passage carries an offset in the surrounding block. [`useDictionary`](../frontend/src/dictionary/useDictionary.ts#L39) independently expands the character into a word, retaining sentence context and alternative entries. |

Disabling floating definitions skips only the first path. Locking the panel pauses only the second. [`dismiss`](../frontend/public/contentScript.js#L13) clears timers, removes the tooltip and increments a request counter so a late reply cannot reopen it. For tooltip layout, edit `showTooltip`. The older `ui/TranslateTooltip.tsx` is unused by these entry points.

## Offline dictionaries

The worker and panel use the same [engine implementation](../frontend/src/dictionary/engine.ts#L93) with **separate in-memory caches**. A worker restart can discard its cache. Each instance reloads personal dictionary settings from Chrome storage.

| Stage | Code and behavior |
| --- | --- |
| Choose languages | [`candidates`](../frontend/src/dictionary/engine.ts#L14) honors an explicit supported language. Auto uses Hangul for Korean, kana for Japanese and tries Mandarin and Japanese for Han text. Kana in the sentence changes their order. An unsupported preset gives no local candidates. |
| Find entries | [`lookup`](../frontend/src/dictionary/engine.ts#L164) normalizes the text with NFKC and rejects empty or over-100-character queries. [`search`](../frontend/src/dictionary/engine.ts#L98) tries [`forms`](../frontend/src/dictionary/engine.ts#L59) in order, including common Japanese inflections and Korean endings. It ranks personal entries and literal headwords highly. |
| Expand a pointer or split a sentence | [`longest`, `words` and `underPointer`](../frontend/src/dictionary/engine.ts#L124) try prefixes of up to 14 letters. Pointer lookup checks starts up to seven positions back. Suggestions scan up to 160 characters and 40 words using dictionary matches and `Intl.Segmenter`. These are heuristics. |
| Present choices | [`useDictionary`](../frontend/src/dictionary/useDictionary.ts#L14) waits 130 ms for ordinary queries, schedules hover immediately and discards stale results. [DictionaryChoices](../frontend/src/dictionary/DictionaryChoices.tsx) handles ambiguous languages, entries and suggested words. [Overlay](../frontend/src/overlay/Overlay.tsx#L220) lets the user choose a meaning. A miss never triggers AI automatically. |
| Import a personal list | [DictionarySettings](../frontend/src/dictionary/DictionarySettings.tsx) checks the 1 MiB cap, calls [`parseTSV`](../frontend/src/dictionary/engine.ts#L36) and replaces that language’s list. Storage changes update both search paths. |

A [`Match`](../frontend/src/dictionary/engine.ts#L7) distinguishes **surface** (the form the reader saw) from **head** (the dictionary form). For 食べました, the note can keep 食べました while the reading belongs to 食べる. The panel avoids putting a headword reading directly above a different surface form.

### Data format and pitch

- [`scripts/dictionaries.mjs`](../scripts/dictionaries.mjs#L12) converts [Japanese](../scripts/dictionaries.mjs#L46), [Mandarin](../scripts/dictionaries.mjs#L75) and [Korean](../scripts/dictionaries.mjs#L87) sources into `ja.bin`, `zh.bin` and `ko.bin`. Each contains 65 little-endian offsets and 64 gzip blocks. The first code point of each normalized alias modulo 64 selects its block.
- The runtime fetches the entire compressed file once per language and engine instance, then [unpacks](../frontend/src/dictionary/engine.ts#L50) individual blocks on demand. It keeps at most ten block promises. Change the writer and reader together if you change the row order, block count or compression.
- [`scripts/pitch.mjs`](../scripts/pitch.mjs) builds a separate gzip index. [`accents`](../frontend/src/dictionary/pitch.ts#L27) matches normalized headword plus reading. [`morae` and `pattern`](../frontend/src/dictionary/pitch.ts#L1) group kana and compute pitch levels, including a trailing particle marker. [PitchGraph](../frontend/src/dictionary/PitchGraph.tsx) draws every available drop. Missing pitch leaves definitions usable.
- See the [README maintenance instructions](../README.md#development) for inputs and rebuild commands. Keep [data credits](../frontend/public/dictionaries/sources.html) current when changing datasets.

## AI and languages

[The shared language catalog](../languages.json) supplies names, locales, reading defaults and samples. [languages.ts](../frontend/src/languages.ts) defines the frontend preferences and voice selection. [LanguageSettings](../frontend/src/LanguageSettings.tsx) edits them. [`languageSettings` and `languagePrompt`](../backend/utils/constants.js) validate learning, explanation, translation and reading settings and build shared instructions. The popup’s Japanese toggle is independent. Adding a catalog entry makes a preset available but requires separate work for offline data and mock samples.

[openai.js](../backend/openai.js) reads the backend environment at startup. `--mock`, `MOCK_AI=true` or a missing key select mock mode. The live text client uses `OPENAI_MODEL` (default `gpt-6-luna`), a 20-second timeout and zero SDK retries. The Luna-specific reasoning option lives here. Keep keys in `backend/.env`. These are repository defaults, and live access depends on the configured account.

### HTTP contracts

All three calls originate in the extension. [server.js](../backend/server.js#L10) mounts Chat through [ChatRoutes](../backend/routes/ChatRoutes.js) and registers the other two handlers directly.

| POST endpoint | Request and caller | Processing and result |
| --- | --- | --- |
| `/api/chat` | [`ChatSection.send`](../frontend/src/overlay/ChatSection.tsx#L14) sends `message`, `highlightedText`, up to five `previousMessages`, `languages` and `isTranslationRequest`. | [`chatWithGPT`](../backend/controllers/ChatControllers.js#L5) validates inputs. [`waitingForAIResponse`](../backend/utils/gptResponse.js) builds the tutor or translation prompt and maps bot history to assistant roles. Returns `{ sender, message, timestamp }`. |
| `/api/vocabulary` | [`generateVocabulary`](../frontend/src/anki/vocabulary.ts#L4) sends `expression`, `sentence` and `languages` from Lookup or the editor. Each text field is limited to 1,000 characters. | [`createVocabulary`](../backend/controllers/ChatControllers.js#L25) validates inputs. [`vocabulary`](../backend/utils/vocabulary.js) requests strict JSON, checks the meaning and preserves a supplied sentence. Returns `{ language, mock, card }`. The client merges reading, meaning, part of speech, sentence and translation into the draft, retaining expression and URL. |
| `/api/pronunciation` | [`AudioClip.prepare`](../frontend/src/anki/AudioClip.tsx#L23) sends `text` (up to 300 characters) and `language`. | [`pronunciation`](../backend/utils/pronunciation.js#L70) validates the request. [`synthesize`](../backend/utils/pronunciation.js#L23) uses the separate `OPENAI_AUDIO_MODEL` over a Realtime WebSocket. It collects bounded 24 kHz mono PCM chunks and [wraps completed audio as WAV](../backend/utils/pronunciation.js#L6). The response is binary audio. |

**What is shared.** Chat sends the current expression and recent conversation, without a separate page sentence or URL. A selected passage can itself be the expression. Vocabulary sends the sentence currently in the draft. The original page URL stays out of these request bodies and can reach Anki through field mapping. Changing the selection leaves Chat history in place. Use **Clear** to start a new conversation.

**Mock and error behavior.** [samples.js](../backend/utils/samples.js) matches fixed expressions. An unsupported sample gives a Chat hint or HTTP 422 for vocabulary. Mock pronunciation returns 503. [Controller error handling](../backend/controllers/ChatControllers.js) maps provider failures to 429 or 502 without returning upstream credentials. The frontend waits 25 seconds for text and 28 seconds for audio. If changing the backend port, update all three callers above.

## Anki notes

The main boundary is [`Draft`](../frontend/src/anki/note.ts#L1). Its seven strings are `expression`, `reading`, `meaning`, `partOfSpeech`, `sentence`, `translation` and `source`. This is editable study material. Anki expects a deck, note type, named fields, tags and optional audio. The mapping layer converts one into the other. Anki itself generates cards from the note type’s templates.

### Three ways to start

- **Review in Anki** calls [`edit(true)`](../frontend/src/overlay/Overlay.tsx#L107) to copy the current result into the editor. Opening the Anki tab calls `edit()`, which can keep an existing draft. A dirty draft prompts before explicit replacement. [The revision key](../frontend/src/overlay/Overlay.tsx#L252) remounts the editor on replacement. Otherwise Chat and the editor stay mounted while hidden.
- **New Anki note** opens a blank standalone editor. **Open window** copies the panel draft. [`openEditor`](../frontend/src/anki/save.ts#L37) encodes draft fields, language and mock status in the extension URL fragment. A clip travels through session storage under a random key. [`main.tsx`](../frontend/src/anki/main.tsx#L7) clears the fragment, consumes the clip and loads preferences. The windows have separate draft state. Later edits do not synchronize.
- **Quick add** goes through [`run(true)`](../frontend/src/overlay/Overlay.tsx#L117) and [`quickAdd`](../frontend/src/anki/save.ts#L26). It rereads the profile, checks the deck and model against the displayed destination and requires a saved mapping for every current field. It then submits text only. In the same panel handler, `run(false)` requests AI vocabulary instead.

### Editor lifecycle

| Segment | Responsibility |
| --- | --- |
| [Editor connection effects](../frontend/src/anki/Editor.tsx#L32) | On language change or reconnect, load [Anki metadata](../frontend/src/anki/client.ts#L27) and the [saved profile](../frontend/src/anki/profile.ts#L8) together. Require API v6+, fetch deck and model names, prefer a remembered deck or the only available deck, and fall back to Basic or the first model. |
| [Field loading and persistence](../frontend/src/anki/Editor.tsx#L56) | Fetch ordered field names when the model changes, apply saved mappings and persist preferences for a concrete language once fields and deck are available. Preferences can change before a note is saved. |
| [`installTemplate`](../frontend/src/anki/Editor.tsx#L84) | Asks for confirmation before [`createJapaneseModel`](../frontend/src/anki/client.ts#L50) writes the seven-field recognition template to the active Anki profile. Editing that code affects newly created models. Existing models need a separate update in Anki. |
| [`generate`](../frontend/src/anki/Editor.tsx#L97) and [form controls](../frontend/src/anki/Editor.tsx#L139) | AI can refill the draft and trigger profile reloading after language detection. Users can edit fields manually. Changing the expression discards a generated clip. Check that a manually attached recording still matches. |
| [`mapFields`](../frontend/src/anki/note.ts#L52) and [`defaultMapping`](../frontend/src/anki/note.ts#L9) | Prefer a recognized saved mapping. Otherwise match common field names, including Japanese aliases. Unknown fields default by position to expression, combined answer, then blank. Standard Cloze has its own defaults. |
| [`preview`](../frontend/src/anki/note.ts#L25) and [Preview.tsx](../frontend/src/anki/Preview.tsx) | Produce field text and a flip preview. Basic usually maps Front to expression and Back to nonempty answer lines. Cloze wraps the first exact occurrence in `{{c1::…}}`. The preview approximates the card without executing custom templates. |

### What happens after Add to Anki

```mermaid
sequenceDiagram
    participant UI as Editor or Quick add
    participant Save as save.ts
    participant Rules as note.ts
    participant Client as client.ts
    participant Anki as AnkiConnect
    UI->>Save: submit draft and destination
    Save->>Rules: validateDraft, preview, buildNote
    Rules-->>Save: Named fields, tags and options
    Save->>Client: addNote with optional audio
    Client->>Anki: canAddNotes
    alt Accepted
        Client->>Anki: addNote
        Anki-->>Client: Numeric note ID
        Client-->>Save: ID
        Save->>Save: Update local recent list
        Save-->>UI: Confirm success
    else Rejected
        Client-->>UI: Show error without writing
    end
```

1. [`Editor.save`](../frontend/src/anki/Editor.tsx#L117) and Quick add converge on [`submit`](../frontend/src/anki/save.ts#L9). [`validateDraft`](../frontend/src/anki/note.ts#L60) checks required values, rejects Image Occlusion and enforces Cloze and meaning rules.
2. [`buildNote`](../frontend/src/anki/note.ts#L42) escapes field text, converts newlines to HTML breaks, deduplicates whitespace-separated tags and disables duplicates. For audio, `submit` verifies the destination field and adds a base64 payload, filename and field list.
3. [`client.call`](../frontend/src/anki/client.ts#L3) sends `{ action, version: 6, params }` directly to AnkiConnect with a seven-second timeout. [`addNote`](../frontend/src/anki/client.ts#L38) requires an affirmative preflight and a numeric ID from the write. **If a write times out, check Anki before retrying.** The note may already exist.
4. Success updates the last ten local saves on a best-effort basis. A storage failure cannot turn a confirmed note into a failed save. **Mock AI still writes to the active Anki collection.**

### Playback and attached audio

The reader’s [`speak`](../frontend/src/overlay/Overlay.tsx#L132) uses browser speech synthesis, [voice matching](../frontend/src/languages.ts#L23) and optional Chrome language detection. It produces playback only. The editor’s [AudioClip](../frontend/src/anki/AudioClip.tsx#L23) accepts a local file or generated WAV, checks the MP3/WAV header and 2,000,000-byte size limit, tests decoding and prepares a base64 clip. A local file bypasses Express. Choose a field rendered by the Anki template so playback is available on the card.

## State and storage

| Lifetime | Keys and owners |
| --- | --- |
| React component lifetime | Selection, lock, selected entry, AI result, chat history, unsaved draft and current clip. Switching panel tabs preserves Chat and an open editor. Closing the panel can discard unsaved work. |
| `chrome.storage.local` UI | [Popup](../frontend/src/Popup.tsx) stores `jp`. [Shortcuts](../frontend/src/Shortcuts.tsx) stores `seenShortcuts` and `floating`. [Overlay](../frontend/src/overlay/Overlay.tsx#L41) manages `dark`, `languages`, `context` and `furigana`. |
| `chrome.storage.local` dictionaries | [DictionarySettings](../frontend/src/dictionary/DictionarySettings.tsx) writes `dictionaries`, a map of language codes to personal TSV text. Bundled data stays in extension files. |
| `chrome.storage.local` Anki | [profile.ts](../frontend/src/anki/profile.ts) defines `ankiProfile:<language>` for deck, model and tags and `ankiMapping:<language>:<model>` for field choices. Legacy global keys are fallbacks for Japanese only. [save.ts](../frontend/src/anki/save.ts#L9) writes `recent` with expression, deck and note ID. |
| `chrome.storage.session` | `clip:<uuid>` temporarily holds audio during the standalone editor handoff. |
| Anki Desktop | The active Anki profile owns saved content. Yomitomo preference keys distinguish languages and models but omit the Anki profile name. After switching profiles, refresh the editor and verify the destination. |

## Maintenance

### Where to make common changes

| Goal | Edit and verify |
| --- | --- |
| Restyle popup, panel or editor | [reader.css](../frontend/src/overlay/reader.css) styles the panel and popup. [editor.css](../frontend/src/anki/editor.css) is shared by all three entry points. Check both themes and a narrow panel. The tooltip has isolated styles in [contentScript.js](../frontend/public/contentScript.js#L20). |
| Change hover behavior | Edit [`onMove`](../frontend/public/contentScript.js#L120) for timing and script detection, [`underPointer`](../frontend/src/dictionary/engine.ts#L148) for word boundaries and [Shortcuts](../frontend/src/Shortcuts.tsx) for instructions. Check locked, unlocked and closed panel states. |
| Add a language | Update [languages.json](../languages.json), [prompt rules](../backend/utils/constants.js) and optionally [mock examples](../backend/utils/samples.js). For offline support add source conversion, engine candidates, hover detection and dictionary fixtures. |
| Add a generated note field | Update [labels and mappings](../frontend/src/anki/note.ts), [emptyDraft](../frontend/src/anki/vocabulary.ts), [local draft construction](../frontend/src/overlay/Overlay.tsx#L52), [JSON schema and prompt](../backend/utils/vocabulary.js) and [samples](../backend/utils/samples.js). Decide whether to include it in the combined answer and Japanese template. Test both editors and Quick add. |
| Change model or prompts | Review [text options](../backend/openai.js), [chat instructions](../backend/utils/gptResponse.js), [vocabulary schema](../backend/utils/vocabulary.js) and [voice configuration](../backend/utils/pronunciation.js#L23). Restart the backend after configuration changes. |
| Diagnose an issue | Inspect the webpage for capture or tooltip problems, the side panel for React state and network requests, the extension service worker for tooltip matching and commands, and the backend terminal for mode and HTTP errors. |

### Verification after edits

Run from the repository root after `npm ci`.

```sh
npm test
npm run lint
npm run build
```

- [Dictionary tests](../frontend/dictionary.test.mjs) cover the lookup engine and pitch. [Anki tests](../frontend/anki.test.mjs) exercise note construction and simulated AnkiConnect responses.
- [Chat and vocabulary tests](../backend/chat.test.js), [language tests](../backend/languages.test.js) and [pronunciation tests](../backend/pronunciation.test.js) exercise backend behavior without requiring paid requests.
- `npm run dev:mock` starts Express with samples and watches the extension. `npm run dev` uses the configured backend mode. Watch builds skip type checking. Reload the unpacked extension in `chrome://extensions/` and refresh the webpage after rebuilding. Restart the development command after changing shared root configuration such as `languages.json`.

For an end-to-end check, use the [README sample](../README.md#install-in-chrome). Try 図書館 with the panel closed and open, test ambiguous 学生, select 먹었어요 and lock the panel across a tab change. Try mock Chat with 仕方がない. In a disposable Anki deck, review a Basic note, attach a clip, verify playback in Anki and try the same first field again to check duplicate handling. Then try Quick add with a different word. Live AI and actual Anki writes require separate manual verification.
