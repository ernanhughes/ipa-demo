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
npm install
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
2. Open **Search**, search for `open data`. Keyword results appear immediately.
3. Click **Enable semantic search** to download the embedding model (~33 MB,
   cached afterwards), then switch to `semantic` or `hybrid`.
4. Open **Research**, ask a question, run extractive research, save it to the
   workspace and export Markdown or JSON.
5. Open **Capabilities** to see exactly what this browser supports.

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
| Semantic button does not become ready | Network blocked or model download failed | Check the capability panel; keyword search still works |
| Blank page under a subpath | Assets served with an absolute base | Use the provided build (`base: "./"`) and hash routing |
| Browser AI says unavailable | No Prompt API or no on-device model | Use extractive research; this is expected |
