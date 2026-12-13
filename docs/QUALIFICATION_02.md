# IPA Demo Qualification 02

Browser intelligence and public demonstration readiness.
Baseline: `f95ef35`. Date: 2026-12-13.

## Verdicts

| # | Acceptance gate | Verdict | Evidence |
|---:|---|---|---|
| 1 | Embedding model acquisition | **PASS** | `Xenova/bge-small-en-v1.5` at pinned revision `ea104dac…`, ONNX q8, transformers.js 4.3.2, licence recorded (base MIT; card declares none) |
| 2 | Embedding-space compatibility | **NOT RUN** | CLS pooling + L2 match the canonical adapter, but cosine agreement against canonical Python vectors was not measured |
| 3 | Browser query embeddings | **PASS** | Real Web Worker execution in Chromium: model acquired, query embedded, vectors returned |
| 4 | Semantic retrieval | **CONDITIONAL PASS** | Exact cosine over 5,790 compiled vectors: 60 passages/16 documents at 99.8 ms. Ranking quality not compared with the canonical benchmark |
| 5 | Hybrid retrieval | **CONDITIONAL PASS** | Reciprocal rank fusion (k=60): 110 passages/26 documents. No quality comparison yet |
| 6 | Actual Browser AI execution | **FAIL** | Prompt API exposed and availability `downloadable`; a session and prompt executed, but the output stated "On-device model is not available in Chromium, this API is just echoing back the input". No live inference |
| 7 | Browser AI research integration | **NOT RUN** | Generation unavailable in the qualification browser; extractive research remains fully usable |
| 8 | Citation integrity | **PASS (extractive)** | Verbatim quotations, passage ids and quote SHA-256 in briefs and exports. Browser-AI citation validation not run |
| 9 | Unsupported-runtime fallback | **PASS** | Edge exposes no Prompt API; the core application works and the capability panel reports the state |
| 10 | Observatory-compatible traces | **NOT RUN** | No event stream implemented |
| 11 | Public-data integrity | **PASS** | Fail-closed export policy, live export test, and release inspection (0 private documents, 0 forbidden markers) |
| 12 | Browser compatibility | **PARTIAL** | Core app: Chromium, Chrome channel, Edge pass. Semantic search tested in Chromium only. Firefox not run |
| 13 | IPA Demo CI | **PARTIAL** | Workflow added (locked install, typecheck, tests, bundle validation, build, browser smoke, secret scan); local equivalents pass; remote run not verified |
| 14 | Repeatable compilation | **PASS** | `python -m scripts.compile_demo --demo-root …`: export, validate, build, unit + browser tests, integrity inspection, release manifest, staging; no unattended publication |
| 15 | Static release archive | **PARTIAL** | `dist/` (60.2 MB incl. 26.9 MB ONNX WASM and 16 MB bundle) plus `RELEASE_MANIFEST.json`; versioned downloadable archive not created |
| 16 | AI Bus publication readiness | **PARTIAL** | Product page content and copy instructions prepared under `docs/aibus-publication/`; not published, no local website repository |
| 17 | Actual demonstration video | **NOT RUN** | Script prepared; no footage recorded |

## Measured facts

| Measurement | Value |
|---|---|
| Bundle | 42 documents · 5,790 passages · 5,790 embeddings |
| Semantic query + ranking (warm) | 99.8 ms |
| Semantic results | 60 passages / 16 documents |
| Hybrid results | 110 passages / 26 documents |
| IPA Demo unit tests | 13 passed |
| IPA Demo browser test | 1 passed |
| Release inspection | 0 private documents, 0 forbidden markers |
| Prompt API | exposed in Chromium/Chrome channel; absent in Edge |
| Prompt API availability | `downloadable` |
| Executed output | echo, not inference |

## Honest limits

- Browser AI did not perform live inference. The API was present but the
  on-device model was not, and the output was an echo. This is recorded, not
  hidden.
- Embedding-space equivalence is unmeasured.
- Semantic and hybrid ranking quality are unmeasured against the canonical
  evaluation queries.
- Only Chromium was used for semantic testing; Firefox was not tested.
- The demonstration video and the AI Bus deployment were not produced.
- The ONNX runtime WASM asset (26.9 MB) is large; it is lazy-loaded only when
  semantic search is enabled.

## Errata (IPA-COMPILED-03)

- **Gate 13, IPA Demo CI: PASS.** Verified workflows: IPA Library `49153782881` at `fb5a309`; IPA Demo `49154597048` at `e0045ef`.
- **Distribution size reconciled.** The earlier 16 MB figure was the compiled knowledge bundle alone. The current complete `dist/` is **60.2 MB**:
  - application JavaScript/CSS: ~204 kB;
  - embedding worker JavaScript (transformers.js): 563 kB;
  - ONNX/WASM inference runtime asset: 26.9 MB;
  - knowledge JSON (documents, passages, collections, authors, subjects): ~7.2 MB;
  - compiled passage embeddings (5,790 x 384 float32): 8.9 MB;
  - remaining static assets and the bundle manifest.
- **The 26.9 MB asset is the inference runtime (WASM), not model weights.** Embedding model weights (~33 MB q8 ONNX) are downloaded by the browser on explicit request and cached; they are not part of `dist`. No optional generative model weights are shipped.
- **Browser AI evidence clarified.** In Chromium the Prompt API was exposed and availability was `downloadable`; a session was created and a prompt returned output. The output itself stated that no on-device model was available and that the input was being echoed. API presence and a non-empty response do not establish inference, and the recorded output is retained as a stub-runtime regression fixture.
