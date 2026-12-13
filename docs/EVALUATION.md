# Evaluation

Measured behaviour of the compiled edition. All figures are development results on developer-labelled data, not independently validated generalisation.

## 1. Dataset

Public Administration Retrieval (development) queries from IPA Library, filtered to those with labelled expected document ids (10 queries). Documents: the 42 authorised public documents. Relevance is document-level and was authored by one developer.

## 2. Embedding compatibility

The browser embeds a query with `Xenova/bge-small-en-v1.5` (q8 ONNX, CLS pooling, L2). The canonical vectors were produced by sentence-transformers `BAAI/bge-small-en-v1.5` (CLS pooling, L2).

| Metric | Result |
|---|---|
| Mean query cosine agreement | 0.9963 |
| Minimum query cosine agreement | 0.9944 |
| Mean top-10 document overlap (canonical vs browser) | 0.894 |

The quantised browser model preserves the embedding space closely on these queries.

## 3. Retrieval quality (top 10 documents)

| Strategy | Recall@10 | MRR | nDCG@10 |
|---|---:|---:|---:|
| Keyword (BM25) | 0.9667 | 0.7083 | 0.7385 |
| Semantic (canonical vectors) | 1.0000 | 0.9500 | 0.9505 |
| Semantic (browser vectors) | 1.0000 | 0.9500 | 0.9505 |
| Hybrid (RRF, browser) | 0.9667 | 0.8833 | 0.8829 |

On this set semantic search outperformed hybrid. This is a measured result, not a general law: combining mechanisms did not help here.

## 4. Runtime

| Measurement | Result |
|---|---|
| Browser batch embedding, 10 queries | 223.4 ms |
| Warm semantic query + exact cosine over 5,790 vectors | 99.8 ms |
| ONNX WASM runtime asset | 26.9 MB (lazy-loaded) |
| Embedding model download | ~33 MB q8 ONNX (cached after first use) |

## 5. Method

- Browser vectors were produced by the real transformers.js runtime in Chromium.
- Keyword and hybrid rankings for the comparison table are a Python port of the browser ranking contract (`scripts/evaluate_browser_retrieval.py`).
- nDCG uses binary relevance at document level.
- Raw per-query results: `../docs/BROWSER_RETRIEVAL_RESULTS.json` in the IPA Library repository.

## 6. Regression tests

| Suite | Command | Result |
|---|---|---|
| Unit | `npm test` | 27 passed |
| Browser smoke | `npm run e2e` | 1 passed |
| Packaging | `npx vitest run scripts/release-manifest.test.mjs` | 7 passed |
| CI | GitHub Actions | Verified green at the pushed revision |

## 7. Limitations

- Ten queries, document-level labels, one annotator.
- No held-out evaluation of the compiled edition.
- Semantic ranking was qualified only in Chromium.
- Browser-managed generative AI was not qualified: the observed runtime echoed its input.
- Retrieval latency varies with device and cold start.
