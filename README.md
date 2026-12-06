# Aurora — AI chat

A minimal, fast AI chat built with React, TypeScript and Vite, hosted as a Cloudflare Worker with static assets. Installs as a PWA.

Models are switchable from the message bar:

- **Puter** (default) — replies stream through [Puter.js](https://docs.puter.com/AI/chat/). Sign in once, no API key.
- **Groq** — GPT-OSS 120B, Llama 3.3 70B and Llama 4 Maverick, streamed through a Cloudflare Worker so the key stays on the server. Free tier is rate limited.
- **Gemini** — 2.5 Flash and 2.5 Pro with your own Google AI Studio key. The only way to read images with Gemini.

Chats, daily activity and preferences are saved in the browser. There is no account system and no database.

## Features

- **Message bar** — model picker, personality switcher, attach button for images and files, web search toggle, voice dictation, and modes (Build / Plan / Mission / Skills).
- **Welcome** — a greeting that rotates through questions and time-of-day lines, and uses your name once you set one in **Settings → You**.
- **Reply notifications** — a desktop notification when a reply finishes while you are in another tab or another chat. Ask for permission on your first send.
- **Computer access** — Aurora can run short JavaScript in a sandboxed worker thread to do maths, reshape data or build files. Off by default; rate limited (see below).
- **Personalities** — Balanced, Concise, Creative, Tutor, Engineer and Coach change Aurora's voice and depth, layered on top of the mode.
- **Web search** — turn on the globe and Aurora looks the question up before answering, then cites its sources under the reply.
- **Attachments** — drag, paste or pick images and text/code files. Documents are folded into the prompt; images go to the vision models (Puter Auto, Gemini or Llama 4 Maverick).
- **Saved chats** — sidebar history grouped by day, search, inline rename, delete with undo, Markdown export.
- **Real streaming** — token-by-token replies with stop mid-answer, retry/regenerate, copy, and clear rate-limit or sign-in errors.
- **PWA** — installable with offline app shell, custom icon and theme colour.
- `⌘K` (focus composer), `⌘⇧O` (new chat), `Esc` (close the history drawer, then stop a reply).

## Web search API

`/api/search` runs on the Worker and tries, in order:

1. **Tavily** — if `TAVILY_API_KEY` is set. Free tier: **1,000 searches/month**, built for LLM grounding. Get a key at <https://tavily.com>.
2. **DuckDuckGo Instant Answer** — keyless, good for facts and topics.
3. **Wikipedia search API** — keyless, always answers from a Worker.

So search works with no key at all; adding a Tavily key upgrades it to full web results. Set it once and redeploy:

```bash
npx wrangler secret put TAVILY_API_KEY
npm run deploy
```

## Computer access (free, no API)

Aurora's computer tool uses no third-party API and costs nothing: it runs the code it writes inside a
disposable **Web Worker** in your browser. The sandbox has no DOM, no storage, no network, no imports,
and it is terminated when the run ends.

Limits, enforced in `src/lib/computer.ts`:

- 3 seconds per run, terminated after that
- 4,000 characters of output, 20,000 characters of code
- 3 runs per reply, 30 runs per hour (tracked in this browser)

Turn it on in **Settings → AI provider → Computer access**. If you ever want a real VM or browser
automation, the free options are E2B (monthly free credits) and StackBlitz WebContainers (free tier,
needs an API key). Both need keys and server-side work, so this build ships the local sandbox instead.

## Run locally

```bash
npm install
npm run dev
```

Vite serves the UI at the URL it prints. Puter and Gemini work here because they run in the browser.

The Groq and search routes only exist in the Worker, so use the Worker dev server to test them:

```bash
cp .dev.vars.example .dev.vars   # paste a Groq key into .dev.vars
npm run dev:worker               # builds, then runs wrangler dev
```

## Deploy to Cloudflare

The repo is a single Worker: it serves the Vite build from `dist/` and owns `/api/chat`, `/api/search` and `/api/health`. `wrangler.jsonc` has no zone routes, so it publishes on:

```
https://aurora-chat.<your-account-subdomain>.workers.dev
```

Static assets use Workers Static Assets with `not_found_handling: "single-page-application"`, and `run_worker_first: ["/api/*"]` sends API calls to the Worker before the asset server can answer with the HTML shell.

### Automatic deploys (GitHub Actions)

`.github/workflows/deploy.yml` builds and deploys on every push to `main`, and can also be started from **Actions → Deploy to Cloudflare → Run workflow**. It fails with a clear error if the repository secrets are missing. One-time setup:

1. Create a Cloudflare API token: **My Profile → API Tokens → Create Token → Edit Cloudflare Workers** template. It needs `Workers Scripts: Edit`, `Workers KV Storage: Edit` and access to your account's Workers subdomain. Copy the token once.
2. Copy your **Account ID** from **Workers & Pages → Account details** in the Cloudflare dashboard.
3. In GitHub: **Settings → Secrets and variables → Actions → New repository secret**, and add both:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. Add the Worker's runtime secrets (below) in Cloudflare, then push to `main`.

### Secrets the Worker reads

Set these in **Cloudflare dashboard → Workers & Pages → aurora-chat → Settings → Variables and Secrets**, or with Wrangler. Vercel uses the same names.

| Name | Required | Purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | for Groq models | Server-side Groq key. It never reaches the browser. |
| `TAVILY_API_KEY` | optional | Full web results. Without it, search falls back to keyless DuckDuckGo answers and Wikipedia. |
| `GROQ_MODEL` | optional | Overrides the default `openai/gpt-oss-120b`. |

```bash
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put TAVILY_API_KEY   # optional
npm run deploy
```

### Deploy by hand

```bash
npm ci
npm run deploy          # build, then wrangler deploy
npm run deploy:dry-run  # build the bundle and assets without credentials
```

`npm run dev:worker` runs the built app and the API together at http://localhost:8787 and reads `.dev.vars`.

## Vercel fallback

If the existing Vercel project is re-enabled, `vercel.json` plus `api/chat.js`, `api/search.js` and `api/health.js` keep the same API working there. They import `worker/index.js`, so there is one implementation of both routes. Add `GROQ_API_KEY` (and optionally `TAVILY_API_KEY`, `GROQ_MODEL`) in **Vercel → Project → Settings → Environment Variables**, then redeploy. Vercel's Node functions cap request bodies at 4.5 MB, so very large image attachments can fail there; the Cloudflare Worker accepts up to 12 MB.

## Checks

```bash
npm run typecheck
npm test
npm run build
```
