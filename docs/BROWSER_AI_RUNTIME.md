# Browser AI Runtime

Implementation: `src/lib/browserAI.ts`, `src/lib/embeddings.ts`, `src/workers/embedding.worker.ts`, `src/lib/observability.ts`.

## 1. Two distinct mechanisms

| Mechanism | Learned component | Who manages it | Status |
|---|---|---|---|
| Browser embedding inference | BGE-small ONNX (q8) | The application, running in a Web Worker via ONNX Runtime Web | Implemented and executed |
| Browser-managed generative AI | Browser's own model | The browser | Adapter implemented; **live inference not qualified** |
| Application-managed generation | None shipped | - | Not implemented |

## 2. Embedding inference lifecycle

1. The visitor clicks **Enable semantic search** (explicit action).
2. A Web Worker loads `Xenova/bge-small-en-v1.5` through Transformers.js; progress is shown.
3. The model is cached by the browser.
4. Queries are embedded with CLS pooling and L2 normalisation, matching the canonical IPA adapter.
5. Exact cosine ranking runs over the compiled vectors.
6. The worker is terminated when the page unmounts.

Failure never disables keyword search. Model weights are downloaded from the Hugging Face CDN at runtime; they are not distributed with the application.

## 3. Browser-managed AI lifecycle

`detectBrowserAI()` looks for `LanguageModel` (or `ai.languageModel`) and calls `availability()`. States: `unsupported`, `unavailable`, `downloadable`, `downloading`, `loading`, `ready`, `running`, `cancelled`, `failed`.

A session is created only after an explicit click. The adapter never requires experimental flags, never downloads silently, and never contacts a cloud service.

## 4. Runtime qualification (stub detection)

`classifyRuntimeOutput(output, prompt)` classifies what an executed prompt actually produced:

- `stub_or_echo_detected` - known stub markers, or more than 80% of a sufficiently long prompt repeated verbatim;
- `capability_unavailable` - empty output;
- `generated_output` - different text, still requiring behavioural evaluation;
- `behaviorally_qualified` - reserved; never granted automatically.

Observed in Chromium: the API was exposed and reported `downloadable`; a session was created and returned output containing *"On-device model is not available in Chromium, this API is just echoing back the input"*. That output is a retained regression fixture. **API availability is not AI capability; successful execution is not intelligent execution.**

## 5. Cancellation

The adapter supports destroying a session. Generation cancellation during an in-flight prompt and crash recovery were not demonstrated.

## 6. Traces

`ExecutionTrace` records event types, timings and counts in an Observatory-compatible vocabulary (`capability_check`, `model_acquisition`, `model_ready`, `query_embedding`, `retrieval`, `generation`, `completion`, `cancellation`, `failure`). Prompts and questions are excluded by default. Traces are downloadable from the Capabilities page.

## 7. Limitations

- No live browser-managed generation has been qualified.
- Embedding-model download requires Internet on first use.
- Scores are not assumed calibrated.
- Cross-model agreement is not human adjudication.
