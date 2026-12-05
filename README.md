# Aurora — AI chat

A minimal, fast AI chat built with React, TypeScript and Vite, hosted as a Cloudflare Worker with static assets.

Two providers, switchable in **Settings**:

- **Puter** (default) — replies stream through [Puter.js](https://docs.puter.com/AI/chat/). The user signs in with their Puter account; there is no API key to manage.
- **Groq** — replies stream from Groq through a Cloudflare Worker, so the API key stays on the server. Groq's free tier is rate limited.

Chats and preferences are saved in the browser. There is no account system and no database.

## Features

- **Saved chats** — sidebar history grouped by day, search across titles and message text, inline rename, delete with undo, Markdown export.
- **Settings** — pick the provider, sign in to or out of Puter, check the Groq deployment, and delete all chats.
- **Real streaming** — token-by-token replies with stop mid-answer, retry/regenerate, copy, and clear rate-limit or sign-in errors.
- **Rich replies** — spaced paragraphs, headings, lists, quotes, `**bold**`, `*italic*`, `==highlight==`, links, emoji, and fenced code blocks with a language label and copy button.
- **Modes** — Build / Plan / Mission / Skills change the system prompt sent with each request.
- Voice dictation where the Web Speech API is available, plus `⌘K` (focus composer) and `⌘⇧O` (new chat).
- Responsive: persistent sidebar on desktop, focus-trapped drawer on mobile.

## Run locally

```bash
npm install
npm run dev
```

Vite serves the UI at the URL it prints. Puter works here because it runs in the browser.

The Groq route (`/api/chat`) only exists in the Worker, so use the Worker dev server to test Groq:

```bash
cp .dev.vars.example .dev.vars   # then paste a Groq key into .dev.vars
npm run dev:worker               # builds, then runs wrangler dev
```

## Deploy to Cloudflare

The repo is a single Worker: static assets from `dist/` plus `/api/chat`.

```bash
npx wrangler login
npm run deploy
```

Add the Groq key as a Worker secret — either in the dashboard (Workers & Pages → `aurora-chat` → Settings → Variables and Secrets) or with:

```bash
npx wrangler secret put GROQ_API_KEY
```

Optional: `npx wrangler secret put GROQ_MODEL` to override the model. The default is `openai/gpt-oss-120b`; the older Llama 3.3 models were retired by Groq in August 2026.

`GROQ_API_KEY` is only read inside the Worker. It is never bundled into the browser build.

## Notes

- Chats live under the `aurora-chat:v4` key in `localStorage`. Data from `aurora-chat:v3` and `v2` is migrated automatically.
- Unknown paths serve a standalone `404.html` with a real 404 status; unknown `/api/*` routes return JSON 404.
- Puter.js is loaded from `js.puter.com` on demand, when Settings opens or the first Puter message is sent.
- Groq rate limits surface as a readable message in the reply, with the option to switch back to Puter.
- `worker/index.js` validates every request: 1–60 text messages, 48k characters total, and a 200 kB body limit.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (UI and Puter) |
| `npm run dev:worker` | Build, then `wrangler dev` (full stack, Groq included) |
| `npm run build` | Type-check and build `dist/` |
| `npm run deploy` | Build and deploy the Worker |
| `npm test` | Vitest |
