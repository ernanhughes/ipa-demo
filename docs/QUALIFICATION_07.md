# IPA Demo Qualification 07 - v0.7.0 IPA Research Assistant UX candidate

Date: 2026-12-19. Status: **product-ready candidate prepared and locally
qualified; not published.** Publication to aibussin.com requires explicit owner
authorisation.

This candidate builds on IPA-WORKSPACE-IMPORT-01 (v0.6.0) and the
IPA-RESEARCH-02 programme. It replaces the diagnostic-first browser AI screen
with the product-facing **IPA Research Assistant**, automatic capability
detection, one-button activation where a download is required, genuine browser
progress, actionable recovery, echo/citation withholding, research-context
integration, the Help Centre guide and collapsed Advanced Diagnostics.

## Release contents

- Static production application built with Vite, served under
  `/demos/ipa-library/` with relative paths and hash routing.
- Unchanged committed public knowledge bundle: 56 documents, 5,804 indexed
  passages, 384-dimensional `BAAI/bge-small-en-v1.5` embeddings; corpus
  fingerprint `f23f3627551e9250a33b9deaf2af6ecefe2289323312af12408b97dfd8343912`.
- IPA Research Assistant (`/assistant`; legacy `/capabilities` maps to it):
  automatic capability detection; available-model auto-initialisation;
  download-required **Enable AI Assistant** activation; progress only from
  browser `downloadprogress`; cancel/retry; unsupported/unavailable explanations;
  AI status indicator; research brief selection and excerpt selection;
  evidence-grounded conversation with separate findings and proposals;
  citation/excerpt validation; echo/stub withholding; explicit external AI
  handoff; in-memory conversation only; Advanced Diagnostics.
- Help Centre guide `/help/assistant` with four product screenshots.
- Intelligent search already initialises automatically on the Search page with
  keyword fallback; product copy aligned across search, research, projects,
  workspace, related research, history and overview.

## Qualification summary

| Instrument | Result |
|---|---|
| IPA Demo unit tests (Vitest) | **114 passed** (15 files), including 27 new tests for the browser AI adapter, prompt/citation logic and echo classifier |
| IPA Demo Playwright against production build | **29 passed** - demo (4), portable workspace (2), research workbench (1), semantic/intelligent search (5), Research Assistant simulated API states (16), genuine browser observation (1) |
| Browser API state simulation | All four official availability states (`available`, `downloadable`, `downloading`, `unavailable`) plus unsupported, availability error, download failure, permission refusal, session creation failure, post-init model failure, echo, invalid citations, cancellation/recovery paths exercised |
| Genuine browser observation | Playwright Chromium 160.0.8195.19: API exposed, `availability()` = `downloadable`, UI showed **AI setup required** with activation button and alternatives; no unattended large download initiated. Installed Chrome 158.0.8127.108 headless: API exposed, `availability()` = `unavailable`, UI showed **AI unavailable** and alternatives. **No genuine model inference observed.** |
| Echo fixture | Recorded Chromium echo/no-model output rejected by unit and simulated browser tests; never displayed as an answer |
| Help Centre | `/help/assistant` navigation, sections, screenshots and administrator/developer disclosure tested |
| Accessibility/responsive | Keyboard activation and checkbox selection, focus handling, 390 px mobile layout without horizontal overflow tested |
| Extracted release archive | Independent archive extraction and checksum validation performed by `scripts/package-release.mjs`; validation report `release/ipa-demo-v0.7.0-VALIDATION.json` |

## Inherited retrieval qualification

The bundle, corpus and embedding runtime are unchanged from v0.6.0/v0.5.0. The
production semantic evaluation was re-executed on 2026-12-19 against the same
ten development queries:

| Mode | Recall@10 | MRR | nDCG@10 |
|---|---|---|---|
| Keyword | 0.750 | 0.841 | 0.709 |
| Semantic | 0.720 | 0.895 | 0.729 |
| Hybrid (RRF) | 0.735 | 0.895 | 0.732 |

Browser/canonical embedding qualification (ten developer-labelled development
queries, same committed runtime): mean query cosine agreement **0.9963**,
minimum **0.9944**, top-10 document overlap **0.894**, browser semantic
nDCG@10 **0.9505**. These are development results, not independently validated
or held-out performance. Keyword search remains available while intelligent
search prepares and when the model host is blocked.

## Known limitations

- Genuine browser-managed generative AI inference was not observed in the
  available qualification browsers; no generated research answer is claimed.
  A real device with an installed browser model is required to qualify that
  path. The activation, progress, echo rejection, citation and alternative
  routes are qualified.
- The first intelligent-search query downloads the embedding model from the
  Hugging Face CDN in the browser; the embedding model weights are not
  distributed in the static archive.
- Browser-managed AI depends on the visitor's browser, device, storage and
  permissions; compatibility and official requirements are documented in
  `BROWSER_AI_COMPATIBILITY_MATRIX.md`.
- Original PDFs are not included in the static edition by default.
- No application-managed generative model or hosted provider is present in the
  public static edition; credentials are never shipped.
- Firefox was not executed.
- Independent demonstrator; not an official IPA service and not evidence of
  procurement compliance.

## Attribution

Government of Ireland documents are re-used under the PSI licence (CC BY 4.0)
with per-document attribution. Repository-authored synthetic demonstration
fixtures are labelled synthetic. This is an independent demonstrator, not an
official IPA service.
