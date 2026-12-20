# Yomitomo (読み友)

Yomitomo means “reading buddy” in Japanese. Highlight text on a webpage, translate it into English, or ask a question about vocabulary or grammar in a Chrome sidebar. Lock the selection to keep it while reading further. Anki flashcards and dictionary imports are planned.

![Yomitomo sidebar](frontend/src/assets/Yomitomo_Screenshot.png)

## Start developing

Use Chrome, Git, and a recent Node.js LTS release with npm. Run all commands from the repository root.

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
4. Highlight text and click translate or ask a question. Mock mode always returns labeled samples about 仕方がない, regardless of the selection. It makes no OpenAI requests.

**After editing** React, CSS, the manifest, or extension scripts, wait for Vite to rebuild, click **Reload** on Yomitomo in `chrome://extensions/`, then refresh the webpage. Backend code changes restart the API automatically. Stop development with Ctrl+C.

## Use live AI

Create `backend/.env` from [backend/.env.example](backend/.env.example) if it does not already exist. Keep your key in that ignored file. Never put it in the frontend or commit it.

```dotenv
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4o-mini
PORT=5000
```

Stop any running development command, then run `npm run dev`. Check the startup message for **live OpenAI**. Live requests send your selection, question and up to five previous chat messages to OpenAI and may incur charges. Use trusted pages for development. The current overlay communicates through page-visible window messages.

With a missing or blank key, `npm run dev` falls back to mock mode. Set `MOCK_AI=true` or use `npm run dev:mock` to force sample replies even with a key. Restart after changing configuration.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the backend and continuously build the extension |
| `npm run dev:mock` | Run the same workflow with fixed local AI samples |
| `npm run start:backend` | Run just the local Express API |
| `npm run start:frontend` | Open the Vite UI preview, usually at http://localhost:5173/src/overlay/overlay.html |
| `npm run build` | Type-check and build the extension once into `frontend/dist` |
| `npm test` | Run local chat API tests using mock replies |
| `npm run lint` | Lint frontend TypeScript and React code |

The [popup preview](http://localhost:5173/src/popup/index.html) and sidebar preview are for layout work. Chrome messaging and chat require the unpacked extension. Watch builds skip type checking, so run `npm run build` before submitting changes.

## Troubleshooting

- **Cannot reach Yomitomo** — Check that the server started on port 5000. The service worker posts to `http://127.0.0.1:5000/api/chat`. If you change the backend port, update [background.js](frontend/public/background.js) too and reload the extension.
- **Shortcut does nothing** — Check `chrome://extensions/shortcuts`. The suggested shortcuts are Ctrl+Shift+Y for the popup and Ctrl+Shift+K for the sidebar. Try a regular website outside Chrome settings and the Chrome Web Store.
- **Old UI or disconnected extension** — Verify Chrome loaded `frontend/dist`, reload the extension, and refresh the tab.
- **Unexpected sample replies** — Check the terminal mode, the key in `backend/.env`, and any `MOCK_AI` override. Stop `dev:mock` before starting `dev`.

## Project layout

- [frontend/src](frontend/src) contains the React popup and sidebar built with TypeScript, Tailwind CSS, Framer Motion and Vite.
- [frontend/public](frontend/public) contains the Chrome Manifest V3 configuration, content script and background service worker.
- [backend](backend) contains the Express chat API, language prompt and OpenAI client.

## Authors

- Ronin Silvestre — 7sr7
- Haoyuan Chen — ChenHY1217
