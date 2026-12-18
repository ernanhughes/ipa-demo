# Browser AI qualification - IPA Demo v0.4.0

**Date:** 18 December 2026. **Distribution:** the extracted release archive
(`release/.delivery-extract`), served under `/demos/ipa-library/`.
**Instrument:** `e2e/semantic.spec.ts`, driving the application's own
qualification page, search and capabilities screens. Raw evidence:
`evaluation/results/delivery02-browser-vectors.json` and
`delivery02-retrieval-results.json`.

## 1. Semantic retrieval - executed

The actual browser embedding worker ran in the qualification browser
(transformers.js + onnxruntime-web, wasm backend):

| Property | Result |
|---|---|
| Model | `Xenova/bge-small-en-v1.5` (revision pinned by the application) |
| Model discovery/download | Succeeded from Hugging Face on first use |
| Pooling / normalisation | CLS / L2, vector norm 1.0 (±0.01) |
| Dimension | 384 - matches the compiled corpus (`embeddings.dimension`) |
| Query embedding generation | Executed for every judged query |
| Model caching | A second run after a page reload completed with the model served from the browser cache |

The vectors are produced by the production worker; ranking then uses the
application's own `searchPassages`, `semanticSearch` and `reciprocalRankFusion`
functions so the comparison is against the exact delivered code.

## 2. Retrieval evaluation

Ten queries with document-level relevance judgments made by inspecting the
compiled corpus: two exact-terminology, one paraphrase, two conceptual, one
synonym-based, three topical and one with no relevant answer
(`evaluation/browser-retrieval.queries.json`). Nine are answerable.

| Mode | Recall@10 | MRR | nDCG@10 |
|---|---|---|---|
| Keyword | 0.750 | 0.841 | 0.709 |
| **Semantic** | 0.720 | **0.895** | 0.729 |
| **Hybrid (RRF)** | 0.735 | **0.895** | **0.732** |

Interpretation, stated honestly:

- Semantic retrieval **works** and improves mean reciprocal rank and nDCG over
  keyword on the same judgments.
- Keyword is slightly ahead on Recall@10. The judgment set is title-derived and
  therefore favours queries that resemble titles; with nine answerable queries,
  small differences are not significant.
- Concrete example: for the paraphrase *"how should public bodies buy goods
  and services"*, keyword ranks the second procurement guideline at position
  10; semantic ranks it third.
- The unanswerable query still returns nearest neighbours (search always does);
  abstention belongs to the research brief, which reports insufficient
  evidence when no passage supports an answer.

This is a small, honestly limited evaluation set, not a benchmark.

## 3. Failure behaviour and fallback - executed

With all requests to the model host aborted, enabling semantic search shows the
failure notice and **keyword search continues to return results**. A model
download failure never disables the deterministic retrieval path.

Devices without Web Workers (or without the wasm feature the runtime needs)
report `unsupported` through the same explicit status. A device without WebGPU
falls back to the wasm backend, which is what the qualification browser used.

## 4. Browser-managed AI - API exposed, inference not executed

The capabilities screen detected the browser's built-in AI API as *supported*
and a session reached `ready`. Executing a bounded prompt returned:

> On-device model is not available in Chromium, this API is just echoing back
> the input

So **no genuine model inference occurred**: Chromium in this environment
exposes the API but has no on-device model. The application reports the session
state honestly and does not claim a generated answer. On a device with a real
model the same code path would generate; that cannot be claimed from this
qualification. Deterministic extractive research (no language model) is the
working, qualified research path in the demonstration.

## 5. What is claimed

- Claimed: browser semantic search executed and evaluated; hybrid fusion
  compared; graceful fallback proven.
- Not claimed: browser-managed generative AI inference; embedding quality
  beyond the small judgment set; multi-document AI synthesis (needs the model).
