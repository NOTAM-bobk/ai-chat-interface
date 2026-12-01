# Aurora — AI chat interface

A clean, minimal AI chat interface built with React, TypeScript and Vite. Conversations, preferences and daily activity are stored in the browser — there is no backend and nothing leaves the device.

Replies are **simulated locally** in this build; no model is connected yet. The interface is ready for a real API when you want one.

## Features

- **Local conversation history** — chats, titles, messages and preferences persist in `localStorage`; reload or reopen the tab and everything is still there.
- **A real streak** — the flame counts consecutive days on which you actually sent a message, and the week strip reflects real activity. Best streak is shown in the sidebar footer.
- **Chat management** — search, rename inline, delete with undo, and export any conversation as Markdown.
- **Composer tools** — Build / Plan / Mission / Skills modes, a model picker (keyboard navigable), file chips (local demo only) and voice dictation where the browser supports the Web Speech API.
- **Simulated streaming replies** with stop and regenerate, copy-to-clipboard and timestamps.
- **Responsive** — a persistent sidebar on desktop, a focus-trapped drawer on mobile, and a composer that restacks its toolbar on small screens.
- Accessible labels, live-region status, visible focus styles, reduced-motion support and AA-contrast metadata.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (default http://localhost:5173).

## Production build

```bash
npm run build
npm run preview
```

`npm run build` type-checks with TypeScript and emits a static site to `dist/`.

## Deploy to Vercel

This repository is ready to import as-is:

1. Import the repository in Vercel.
2. Keep the detected **Vite** preset (the included `vercel.json` also pins the build command and `dist` output).
3. Deploy. No environment variables are required.

Any static host works the same way — serve `dist/`.

## Notes

- Data lives under the `aurora-chat:v2` key in `localStorage`. Clearing site data clears your chats.
- Attachments are listed locally and never uploaded; they are not part of the message.
- Replies come from a small local template engine in `src/lib/demo.ts`. Swap `generateReply` for a real request to connect a model.
