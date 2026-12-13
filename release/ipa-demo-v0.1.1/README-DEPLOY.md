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

- Always: browsing, keyword search, passage retrieval, extractive research,
  workspace persistence, Markdown/JSON export.
- On explicit request: semantic search (downloads a ~33 MB embedding model once,
  cached by the browser).
- Where the browser genuinely provides it: browser-managed AI. The API can be
  present while the on-device model is absent; the application detects and
  reports this rather than pretending generation occurred.

## Privacy

All computation is local to the visitor's browser. No question is transmitted
to a cloud inference service. Saved research stays in browser storage.
