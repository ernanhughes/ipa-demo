# IPA Demo Qualification 01

Compiled browser edition of IPA Library. Baseline: `87b6a00` plus this work.
Date: 2026-12-13. Chromium (Playwright), Windows.

## Verdicts

| # | Acceptance area | Verdict | Evidence |
|---:|---|---|---|
| 1 | Repository separation | **PASS** | Separate `ipa-demo` repository; no Python internals imported; boundary is the bundle contract |
| 2 | Export compiler | **PASS** | `ipa-library/backend/scripts/export_demo.py`: 42 documents, 5,790 passages, 5,790 embeddings (384-d), validated |
| 3 | Bundle contract | **PASS** | `compiled-intelligence.bundle.v1` manifest with identity, policy, manifests, capabilities, attribution, checksums; documented in `COMPILED_INTELLIGENCE_STANDARD.md` |
| 4 | Public-data integrity | **PASS** | Fail-closed policy; 17 export tests including a live test that private, unlicensed and unpublished documents are absent and embedding indexes are complete |
| 5 | Standalone static execution | **PASS** | `dist/` served by `python -m http.server` under `/demos/ipa-library/`; browser smoke test passes with zero console errors |
| 6 | Library browsing | **PASS** | Document list with collection filter and title filter; browser test filters "Open Data" |
| 7 | Keyword retrieval | **PASS** | BM25 passage ranking, document aggregation and highlighting; unit and browser tests |
| 8 | Browser embeddings | **NOT RUN** | No browser query-embedding model is shipped; capability reported unavailable, not simulated |
| 9 | Semantic retrieval | **NOT RUN** | Depends on 8; document embeddings are present in the bundle |
| 10 | Evidence-backed research | **PASS** | Extractive brief with verbatim quotations, passage ids, quote SHA-256, Markdown/JSON export; no generated interpretation claimed |
| 11 | Browser-managed AI | **NOT RUN** | Adapter implemented; the test browser exposes no Prompt API, so no generation was executed |
| 12 | Capability detection and fallback | **PASS** | Capability panel reports `unsupported` and extractive research remains fully usable |
| 13 | Research workspace | **PASS** | localStorage persistence with add/remove/export; 13 Vitest tests and browser navigation |
| 14 | PDF citations | **PARTIAL** | Page/section references are exported and displayed; original PDFs are not distributed by default (160 MB corpus, hosting limits unverified) |
| 15 | Observatory-compatible traces | **NOT RUN** | Event vocabulary not implemented; only explicit UI state is recorded |
| 16 | Website subdirectory deployment | **PASS** | Verified under a nested path with relative asset URLs |
| 17 | Browser compatibility | **PARTIAL** | Chromium verified; Edge and Firefox not executed |
| 18 | Demonstration video | **NOT RUN** | No video captured |
| 19 | Repeatable compilation | **PARTIAL** | Export → validate → build → test → stage steps exist and are documented; release comparison/admission automation and nightly execution are not enabled |
| 20 | Engineering regression and CI | **PARTIAL** | IPA Demo: 13 unit tests + 1 Playwright smoke test pass; IPA Library: full backend suite passes. IPA Demo has no CI workflow; remote CI for the pushed IPA Library revision is verified in its own record |

## Measured facts

| Measurement | Value |
|---|---|
| Bundle documents | 42 |
| Bundle passages | 5,790 |
| Embeddings | 5,790 × 384 float32 (8.7 MB) |
| Bundle size (no originals) | ~16 MB |
| Built JS | 191.8 kB (61.9 kB gzip) |
| Built CSS | 3.1 kB |
| IPA Demo unit tests | 13 passed |
| Browser smoke test | 1 passed, zero console errors |
| Chrome Prompt API in test browser | unsupported |

## Honest limits

- Semantic search, browser-managed generation, WebMCP and the Observatory trace
  format are **NOT RUN**.
- Only Chromium was tested.
- Originals are excluded by default; PDF viewing therefore links only when a
  release includes them.
- AI Bus publication was not performed because no local aibussin.com repository
  exists in this environment.
- The demo demonstrates selected capabilities of the full application, not all
  of them.
