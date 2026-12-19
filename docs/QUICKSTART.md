# Quick Start

The shortest reliable route from checkout to a working local application.

## Prerequisites

- Node.js 20 or newer and npm.
- A compiled bundle in `public/bundle/` (one is committed; regenerate with
  [GENERATING_THE_DEMO.md](GENERATING_THE_DEMO.md)).
- Optional: Python 3 for a static file server.

## 1. Install

```powershell
git clone https://github.com/ernanhughes/ipa-demo.git
cd ipa-demo
npm ci
```

Expected: dependencies installed from `package-lock.json`.

## 2. Run the development server

```powershell
npm run dev
```

Expected output includes a local URL such as `http://localhost:5173/`. The
application loads `public/bundle/` at startup.

## 3. Try the core workflow

1. Open **Library** and filter documents.
2. Open **Search**, search for `open data`. Hybrid is the default: keyword
   results appear immediately while intelligent search prepares the embedding
   model (~33 MB, cached afterwards) automatically.
3. Open **Research**, ask a question, choose **Create research brief**, save it
   to the workspace and export Markdown or JSON.
4. Open **Workspace**, import the Ireland example workspace, then open the
   children's brief and choose **Ask about this brief**.
5. In **IPA Research Assistant**, follow the on-screen status: **AI setup
   required** shows one **Enable AI Assistant** button; **AI available** lets
   you ask a question; **AI unavailable** explains the limitation and offers
   alternatives. **Setup help** opens the Help Centre guide.
6. Use **Advanced Diagnostics** inside the assistant only for capability,
   session and short diagnostic prompt checks and troubleshooting reports.

## 4. Build and serve the production distribution

```powershell
npm run build
node scripts/serve-nested.mjs dist
```

Expected: `serving dist at http://127.0.0.1:5299/demos/ipa-library/`.
Open that URL. It deliberately exercises a nested deployment path.

## 5. Test

```powershell
npm test          # Vitest
npm run e2e       # Playwright against the built app on a nested path
```

## Common first-run problems

| Symptom | Cause | Fix |
|---|---|---|
| "Could not load the compiled bundle" | No `public/bundle/manifest.json` | Regenerate or restore the bundle |
| Intelligent search does not become ready | Network blocked or model download failed | Keyword search still works; see Search details |
| Blank page under a subpath | Assets served with an absolute base | Use the provided build (`base: "./"`) and hash routing |
| AI setup required | Browser reports the model must be downloaded | Click **Enable AI Assistant** on an unmetered connection |
| AI unavailable / answer withheld | No built-in AI model or echo response detected | Use the alternative research tools; see `/help/assistant` |
