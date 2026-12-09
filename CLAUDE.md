# Shorts Hub — notes for Claude

Owner: Jessie (GitHub `thmarine24-blip`). He isn't a programmer: explain results in plain words, and do the
work and push it rather than handing back manual steps.

## What this is
The phone-friendly control panel for the private **ai-shorts-pipeline** repo (see its CLAUDE.md for how videos
are made and the content rules). Static site on GitHub Pages: https://thmarine24-blip.github.io/shorts-hub/
Local copy on Jessie's PC: `C:\Users\thmar\Projects\shorts-hub`.

- `index.html` + `js/app.js` (UI), `js/studio-core.js` (shared logic: auto-approve, cast, etc.),
  `js/studio.js`, `js/cast.js`, `styles/`. Installable PWA (`manifest.webmanifest`).
- Writes scripts with the free writers (Gemini → Groq → OpenRouter), dispatches `render.yml` in the pipeline
  repo, and reads finished videos from that repo's `media` branch (share, download, YouTube upload, posted, delete).
- Nothing posts automatically: Jessie reviews every video first.

## Rules
- Keys and tokens live only in each device's browser storage. Never put a key, token or secret in this public repo,
  and never ask Jessie to paste one into chat.
- The look is Jessie's lavender/pink glass design, matched to his reference images; the header is the app title
  and tools only (no hero message). Don't restyle without being asked.
- Keep it one self-contained static site: no build step, no server.

## Check before pushing
`for f in tests/*.test.cjs; do node "$f"; done` must pass, then open the page and check it on a phone-sized
screen. A push to `main` goes live on GitHub Pages within a minute or two.
