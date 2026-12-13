# IPA Demo Qualification 03

Demonstration release closure. Baseline: `e0045ef`. Date: 2026-12-13.

## Verdicts

| # | Acceptance area | Verdict | Evidence |
|---:|---|---|---|
| 1 | Qualification reconciliation | **PASS** | Errata appended to `QUALIFICATION_02.md`: IPA Demo CI upgraded to PASS with verified workflow ids, 16 MB vs 60.2 MB reconciled, WASM runtime distinguished from model weights, Browser AI evidence clarified |
| 2 | Browser embedding compatibility | **PASS (bounded)** | Ten public evaluation queries: mean cosine agreement 0.9963, minimum 0.9944, mean top-10 document overlap 0.894 between browser (q8 ONNX) and canonical Python embeddings |
| 3 | Retrieval quality | **CONDITIONAL PASS** | Semantic browser = canonical on these queries (Recall@10 1.0, MRR 0.95, nDCG@10 0.9505); keyword 0.9667/0.7083/0.7385; hybrid 0.9667/0.8833/0.8829. Ten queries only |
| 4 | Stub-runtime detection | **PASS** | `classifyRuntimeOutput` distinguishes stub/echo, unavailable and generated output; the recorded Chromium echo is a regression fixture; 4 tests |
| 5 | Optional local generation | **NOT RUN** | No browser-compatible Qwen3 ONNX weights were inspected or qualified; nothing is claimed |
| 6 | Research workflow | **PASS (extractive)** | Browse → question → enable semantic → keyword/semantic/hybrid → ranked evidence → brief → source link → workspace → Markdown/JSON export, exercised by browser tests. No generative synthesis |
| 7 | Browser execution traces | **PARTIAL** | Minimal versioned trace (`ipa.browser-execution-trace.v1`) with Observatory vocabulary, timings and counts only, downloadable; generation/cancellation events are unexercised because generation did not execute |
| 8 | Versioned release archive | **PASS** | `release/ipa-demo-v0.1.0.zip` (26.4 MB) with README, attribution, release manifest and 23 SHA-256 checksums; extracted and served under `/demos/ipa-library/` (index 200, 42 documents, JS asset 200) |
| 9 | Public-data integrity | **PASS** | 42 authorised documents, 0 private documents, 0 forbidden markers in the deployable directory |
| 10 | AI Bus publication package | **PARTIAL** | Hugo product content and copy instructions prepared; staged static payload created locally; not published (no aibussin.com repository in this environment) |
| 11 | Actual demonstration video | **NOT RUN** | Script prepared; no recording capability used |
| 12 | Browser compatibility | **PARTIAL** | Core application: Chromium, Chrome channel and Edge pass; Firefox not executed; semantic search qualified in Chromium only |
| 13 | Exact-revision CI | **PASS for prior revisions** | IPA Library and IPA Demo pipelines were green at the reviewed revisions; the new revisions are verified after this push |

## Browser retrieval measurements

| Strategy | Recall@10 | MRR | nDCG@10 |
|---|---:|---:|---:|
| Keyword (BM25) | 0.9667 | 0.7083 | 0.7385 |
| Semantic (canonical vectors) | **1.0000** | **0.9500** | **0.9505** |
| Semantic (browser vectors) | **1.0000** | **0.9500** | **0.9505** |
| Hybrid (RRF, browser) | 0.9667 | 0.8833 | 0.8829 |

Query cosine agreement: mean 0.9963, minimum 0.9944.
Top-10 document overlap (canonical vs browser semantic): mean 0.894.
Browser batch embedding of 10 queries: 223.4 ms.

## Distribution composition (60.2 MB)

| Asset | Size | Loading |
|---|---:|---|
| Application JS/CSS | ~204 kB | Immediate |
| Embedding worker JS | 563 kB | On enabling semantic search |
| ONNX/WASM inference runtime | 26.9 MB | On enabling semantic search |
| Knowledge JSON | ~7.2 MB | On navigation/search |
| Passage embeddings | 8.9 MB | On enabling semantic search |
| Embedding model weights | ~33 MB (q8 ONNX) | Downloaded by the browser on explicit action, cached |

The 26.9 MB WASM asset is the inference runtime, not model weights.

## Honest limits

- Retrieval quality is measured on ten developer-labelled public queries.
- Browser-managed AI produced an echo in this environment; no live generation was qualified.
- Firefox was not tested, and semantic search was qualified only in Chromium.
- The demonstration video was not recorded.
- AI Bus was not modified; publication remains an explicit, separate action.
- The release archive is retained locally and excluded from the repository; it is reproducible from the pipeline.
