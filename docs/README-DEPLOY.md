# IPA Demo - Deployment

This directory is the complete static application. It requires no backend,
database or inference server.

## Serve locally

```powershell
python -m http.server 5301
```

Place the directory under `demos/ipa-library/` and open
`http://127.0.0.1:5301/demos/ipa-library/`. The application uses relative URLs,
so any subdirectory works.

## Deploy

Copy the directory contents to the website's static path, for example
`aibussin.com/static/demos/ipa-library/`. The public URL is then
`https://aibussin.com/demos/ipa-library/`.

Do not copy rollback bundles, staging directories or previous releases.

## Capabilities

- Always: browsing, keyword search, passage retrieval, cited research briefs,
  workspace import/export, Research Projects, history and explicit external AI
  handoff.
- Intelligent search: starts automatically on the Search page and downloads the
  embedding model once (cached by the browser); keyword search works while it
  prepares or if it fails.
- IPA Research Assistant: product activation experience for browser-managed AI.
  If the browser reports an installed model, it initialises automatically. If a
  model download is required, one **Enable AI Assistant** button starts it with
  genuine browser progress. Unsupported or unavailable devices get clear
  explanations and alternative research tools. Echo/stub responses and
  unverifiable citations are withheld.
- Help Centre: `/help/assistant` covers setup, compatibility, download,
  workflows, privacy, troubleshooting, alternatives and diagnostics.

## Privacy

All computation is local to the visitor's browser. No question is transmitted
to a cloud inference service. Saved research stays in browser storage and
assistant conversations stay in memory.

## Qualification

See `QUALIFICATION.md` in this package (copied from the latest qualification
record). Genuine browser-managed inference was not observed in the
qualification browser and is not claimed; compatibility and evidence are in
`ipa-demo/docs/BROWSER_AI_COMPATIBILITY_MATRIX.md` and
`BROWSER_AI_QUALIFICATION.md`.
