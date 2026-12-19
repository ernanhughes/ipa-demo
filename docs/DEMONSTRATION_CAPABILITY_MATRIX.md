# Demonstration capability matrix - IPA Demo v0.7.0 candidate

Every advertised capability, classified by how it works and whether it is
available in the delivered static demonstration. "Simulated API states" means a
controlled browser `LanguageModel` implementation exercised the UI; "executed"
means the production code ran in the browser against the compiled bundle.

| Capability | Class | Available | Qualified status | Evidence / note |
|---|---|---|---|---|
| Browse documents and collections | Deterministic | Yes | Executed | `e2e/demo.spec.ts` |
| Metadata, academic details and scholarly records | Precomputed | Yes | Executed | Document page; citation download |
| Keyword search | Deterministic | Yes | Executed | Search workflow |
| Intelligent search (semantic embeddings) | Live browser AI inference (embedding model) | Yes, automatic on Search with one-time model download | Executed | Worker ran; 0.720 Recall@10 / 0.895 MRR on development queries |
| Hybrid search | Deterministic fusion over keyword + semantic | Yes, falls back to keyword | Executed | RRF; keyword remains usable during preparation/failure |
| Cited research brief | Deterministic (no language model) | Yes | Executed | Research page; verbatim evidence groups |
| IPA Research Assistant activation, status, progress, recovery and alternatives | Product UI around browser-managed AI | Yes | Simulated API states + real state observation | 16 Playwright tests; `e2e/browser-ai-real.spec.ts` |
| IPA Research Assistant genuine inference | Runtime AI | Only where browser provides an installed on-device model | **Not observed in qualification browser** | Playwright Chromium reported `downloadable`; Chrome 158 headless `unavailable`. No genuine answer claimed. |
| Echo/stub withholding | Deterministic classifier | Yes | Executed | Retained Chromium echo fixture rejected; assessed in simulated browser test |
| Citation validation and findings/proposals separation | Deterministic | Yes | Executed | Unit + simulated browser tests |
| Research workspace import, merge, export and project transfer | Deterministic (browser storage) | Yes | Executed | Portable workspace journeys |
| Research Projects workbench | Deterministic (browser storage) | Yes | Executed | Project journey |
| External AI handoff (Workspace copy/export prompt + blank ChatGPT link) | Deterministic export | Yes | Executed | Nothing sent until researcher pastes and submits |
| IPA Research Assistant Help Centre guide | Static documentation | Yes | Executed | `/help/assistant`, four product screenshots; navigation tested |
| Original PDF preview / PDF page navigation | Not distributed | No | No | Originals excluded by default; qualified in full application |
| Deposits, review, accounts, administration, preservation, analytics | Server application only | No | N/A | Full IPA Library application |

Classifications: **Live AI inference** (a model runs in the visitor's browser),
**Deterministic** (fixed algorithms), **Precomputed** (compiled artefacts), or
**Runtime AI** (optional device-provided model). The product page states the
same split and never advertises unavailable functionality.

Compatibility and official browser requirements:
[BROWSER_AI_COMPATIBILITY_MATRIX.md](BROWSER_AI_COMPATIBILITY_MATRIX.md).
