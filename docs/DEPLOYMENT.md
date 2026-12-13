# Deployment

## Build

```powershell
cd C:\Projects\ipa-demo
npm install
npm test
npm run build
```

`dist/` is a complete static directory: `index.html`, hashed assets and
`bundle/`. No backend, database or API is required.

## Local verification

```powershell
# Serve a nested path to prove relative URLs
New-Item -ItemType Directory -Force "$env:TEMP\ipa-site\demos\ipa-library" | Out-Null
Copy-Item dist\* "$env:TEMP\ipa-site\demos\ipa-library" -Recurse
python -m http.server 5199 --bind 127.0.0.1 --directory "$env:TEMP\ipa-site"
```

Open `http://127.0.0.1:5199/demos/ipa-library/`.

## Target publication layout

```
aibussin.com/
├── content/products/ipa-library/*.md
└── static/demos/ipa-library/
    ├── index.html
    ├── assets/
    └── bundle/
```

Public URL: `https://aibussin.com/demos/ipa-library/`.

The AI Bus repository was **not available** in this environment
(`C:\Projects` contains no aibussin.com checkout), so publication is
**NOT RUN**. The prepared `dist/` is the deployable artifact.

## Release checklist

1. Export a validated bundle from IPA Library.
2. `npm test` and `npm run build`.
3. Verify the nested-path browser smoke test.
4. Record the release manifest and checksums.
5. Compare against the previous accepted release.
6. Copy `dist/` to the website's static directory only after approval.
7. Keep the previous release for rollback.

## Rollback

Keep the last accepted directory (`static/demos/ipa-library.previous/`) and
restore it by renaming. No database state is involved.

## Limits

- Original PDFs are not included by default (160 MB public corpus). The export
  compiler supports `--include-originals` when hosting capacity is confirmed.
- Browser-managed AI depends on the visitor's browser.
- The demo is an independent demonstrator, not an official IPA service.
