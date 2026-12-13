# Browser Embedding Qualification

## Model

| Property | Value |
|---|---|
| Model | `Xenova/bge-small-en-v1.5` (ONNX export of `BAAI/bge-small-en-v1.5`) |
| Revision | `ea104dacec62c0de699686887e3f920caeb4f3e3` |
| Runtime | transformers.js 4.3.2, onnxruntime-web (WASM), inside a Web Worker |
| Quantisation | `q8` |
| Dimension | 384 |
| Pooling | CLS (matches sentence-transformers' BGE configuration) |
| Normalisation | L2 |
| Query instruction | none (the canonical IPA adapter applies none) |
| Licence | base model MIT; the Xenova model card declares no separate licence |

The ONNX weights and tokenizer are downloaded by the browser on explicit user action and cached locally. They are not redistributed in this repository.

## Compatibility

The canonical IPA embeddings were produced by sentence-transformers with CLS pooling and L2 normalisation. The browser runtime reproduces that pipeline, but **embedding-space equivalence has not been measured**: no cosine comparison against canonical Python vectors was executed in this run. Semantic retrieval therefore executed successfully, but ranking agreement with the canonical benchmark is unverified.

## Measured browser execution

| Measurement | Value |
|---|---|
| Query embedding + exact cosine over 5,790 vectors | 99.8 ms (warm) |
| Semantic results | 60 passages in 16 documents |
| Hybrid results (RRF, k=60) | 110 passages in 26 documents |
| Browser | Chromium 160 (Playwright) |

Cold model acquisition was also exercised (first run) but its exact duration was not instrumented; it completed within the test timeout.

## Failure handling

- The capability is optional: keyword search works without the model.
- A failed load is shown in the UI; it never silently disables the application.
- The worker is terminated when the page unmounts.
