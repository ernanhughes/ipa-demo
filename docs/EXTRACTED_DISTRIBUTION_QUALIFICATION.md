# Extracted distribution browser qualification - IPA Demo v0.4.0

**Date:** 18 December 2026. **Purpose:** prove that the *actual release archive* -
not the development server - works when extracted and served under the intended
deployment path.

## Artefact

| | |
|---|---|
| Archive | `ipa-demo-v0.4.0.zip` |
| Archive validation | `release/ipa-demo-v0.4.0-VALIDATION.json`: `validation.ok = true`, 16 manifest files, manifest version `0.4.0` |
| Source revision (IPA Library) | `d1d15b831926bf7e6071159f1a04eea4cdefb8ff` |
| Demo revision | `4b06dc12d17d9728050bc300113166792865ef75` |
| Extraction | `release/.delivery-extract` (fresh extraction of the zip, not the build directory) |
| Serving | `node scripts/serve-nested.mjs release/.delivery-extract` at `http://127.0.0.1:5299/demos/ipa-library/` |

## Browser workflows (Playwright, chromium, serial)

Executed against the extracted archive under the nested path:

| # | Workflow | Result |
|---|---|---|
| 1 | Compiled application works under a nested static path: initial load, document count, library browsing, title filter, keyword search, extractive research, workspace; **no console errors** | passed |
| 2 | Collections filter the library; document discovery and metadata inspection; deep-link refresh under the subpath; missing source (`#/documents/999999`) reports "Document not found in this compiled edition."; responsive layout at 390x844 still navigates | passed |
| 3 | Compiled scholarly record shown; BibTeX citation downloaded with the expected filename and content | passed |

**3 passed, 0 failed** (3.4 s).

## Honest scope of this qualification

- **Precomputed / deterministic**: document text, metadata, passage embeddings, scholarly records, ranking, citations and exports are compiled or deterministic and were exercised.
- **Runtime AI**: browser-managed AI is capability-detected and device-dependent. It was not executed here (no browser AI runtime in the qualification browser), and the page correctly reports the capability state. Extractive research is deterministic and does not use a language model.
- **Semantic search**: the UI and embedding runtime assets are present; actually enabling semantic search would download the embedding model. That download was not exercised in this offline qualification and is not claimed as passed. Keyword retrieval was executed.
- **PDF preview and citation-to-page**: originals are not distributed in this compiled edition by default. These workflows are qualified in the full IPA Library application (`frontend/e2e/source-navigation.spec.ts`), not in this static edition.
- **Responsive layout**: checked at a phone-sized viewport for navigation, not a full accessibility audit.

## Reproduction

```powershell
cd C:\Projects\ipa-demo
npm test
npm run build
node scripts/package-release.mjs --version 0.4.0 --source-revision d1d15b831926bf7e6071159f1a04eea4cdefb8ff --skip-build
New-Item -ItemType Directory release\.delivery-extract
tar -xf release\ipa-demo-v0.4.0.zip -C release\.delivery-extract
node scripts/serve-nested.mjs release/.delivery-extract
# in another terminal:
npx playwright test
```
