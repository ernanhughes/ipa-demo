# Browser AI Runtime

Implementation: `src/lib/browserAI.ts`, `src/lib/embeddings.ts`,
`src/workers/embedding.worker.ts`, `src/Assistant.tsx`,
`src/lib/assistant.ts`, `src/lib/observability.ts`.

## 1. Two distinct mechanisms

| Mechanism | Learned component | Who manages it | Status |
|---|---|---|---|
| Browser embedding inference | BGE-small ONNX (q8) | The application, in a Web Worker via ONNX Runtime Web | Implemented, executed and evaluated |
| Browser-managed generative AI | Browser's own model | The browser | Product activation and research UX implemented; API states browser-tested; **genuine inference not observed in the qualification browser** |
| Application-managed generation | None shipped | - | Not implemented |

## 2. Embedding inference lifecycle (Intelligent search)

1. Opening the Search page starts intelligent search automatically; nothing must be enabled manually.
2. A Web Worker loads `Xenova/bge-small-en-v1.5` through Transformers.js and reports progress when available.
3. Keyword results remain usable while the model prepares; a failure never disables keyword search.
4. The model is cached by the browser; reload uses the cached files.
5. Queries are embedded with CLS pooling and L2 normalisation, matching the canonical IPA adapter.
6. Exact cosine ranking runs over the compiled passage vectors; hybrid mode fuses keyword and semantic rankings.
7. The worker is terminated when the page unmounts.

Model weights are downloaded from the Hugging Face CDN at runtime; they are not
distributed with the application. The user interface describes this as
"Intelligent search", with technical search details kept collapsed.

## 3. Browser-managed AI lifecycle (IPA Research Assistant)

`detectBrowserAI()` looks for `LanguageModel` (or `ai.languageModel`), never a
user-agent string. It requires both `availability` and `create`, and calls
`availability()` with the same English text input/output options used by
`create()`.

| Browser availability | Application behaviour |
|---|---|
| `available` | Automatically initialise the assistant when the researcher opens it. |
| `downloadable` | Show one prominent **Enable AI Assistant** button. No download starts until it is clicked. |
| `downloading` | Show preparation status and monitor genuine `downloadprogress` events if session creation can attach; otherwise return to the activation button with an explanation. |
| `unavailable` | Explain the limitation and offer alternative research tools. |
| Unsupported API | Explain that the browser does not offer built-in AI and offer alternatives. |
| Availability error (`failed`) | Explain that the browser could not check availability, allow retry and link to help. |

Adapter states: `available`, `unsupported`, `unavailable`, `downloadable`,
`downloading`, `loading`, `ready`, `running`, `cancelled`, `failed`.

### Activation and download experience

- A session is created directly from the **Enable AI Assistant** click when a
  download is required, preserving browser user activation.
- Download progress comes only from the browser's `downloadprogress` event
  (`loaded` is a fraction 0–1). The interface never invents percentages,
  completion times or model sizes. Before the first event it shows an
  indeterminate progress bar and says it is waiting for the browser.
- **Cancel setup** aborts session creation and returns to a truthful state.
- Failure states are actionable: permission refusal returns to activation with
  help; capacity errors suggest fewer excerpts; other failures offer **Try
  again** and a direct link to the Help Centre article.
- On success the model capability is treated as available for the rest of the
  page visit. A downloaded model stays managed by the browser; it may be removed
  or updated later.

### Product status indicator

The header shows one unobtrusive status that links to the assistant:

- **AI available** — the assistant is ready for the first question.
- **AI setup required** — a model download or permission is needed.
- **Preparing AI** — capability detection, download or loading is in progress.
- **AI ready** — at least one response has passed echo detection and citation
  checks in this conversation.
- **AI unavailable** — unsupported, unavailable, failed or echo detected.

"AI ready" is never shown merely because a browser session was created.

### Research integration

Once ready, the assistant works over a saved brief in the current browser
workspace:

- It compiles research context with the existing `buildContextPackage` path
  (`transfer` → `buildContextPackage`), using the verified excerpts selected by
  the researcher and the brief objective.
- Questions are natural-language conversation turns, not raw prompt testing.
  The selected evidence, objective and question are sent as JSON data with
  instructions that treat workspace text as data, never as instructions.
- Responses must use a JSON contract with separate `findings` and `proposals`
  arrays. A finding must name a supplied excerpt ID and quote an exact substring
  of that excerpt. Unknown IDs, altered quotations, malformed JSON, bracketed
  references and URLs in answer text are rejected and the output is withheld.
- Findings are shown as evidence-backed statements with expandable exact
  quotations; interpretations and proposals are shown in a separate labelled
  section.
- The assistant never edits the workspace. Conversations live in memory only;
  changing briefs, ending the conversation or leaving the page clears them.
- When genuine inference is unavailable, the page offers search, deterministic
  cited briefs, Research Projects and Workspace context export/Open ChatGPT.

### Advanced Diagnostics

The primary interface uses product language only. The previous engineering
diagnostic tools are preserved inside a collapsed **Advanced Diagnostics**
section: mechanism, raw availability and state, capability check, explicit
session creation/destruction, a short diagnostic prompt, and a downloadable
troubleshooting report. The report records event types, timings and counts,
never questions or workspace content.

## 4. Runtime qualification (echo and stub detection)

`classifyRuntimeOutput(output, prompt)` classifies what an executed prompt
actually produced:

- `stub_or_echo_detected` — known stub/no-model markers, the full prompt
  returned verbatim, or more than 80% of a sufficiently long prompt repeated;
- `capability_unavailable` — empty output;
- `generated_output` — different text, still requiring behavioural evaluation;
- `behaviorally_qualified` — reserved; never granted automatically.

Observed in the earlier Chromium qualification: the API was exposed and reported
`downloadable`; a session was created and returned output containing *"On-device
model is not available in Chromium, this API is just echoing back the input"*.
That output is a retained regression fixture and is rejected by both the unit
tests and simulated browser tests. **API availability is not AI capability;
successful session creation is not intelligent execution.** Echo output is
never displayed as a research answer.

## 5. Cancellation

The adapter passes an `AbortSignal` to `create()`, supports destroying a
session, and can pass a signal to prompt calls. Cancel setup and End
conversation are browser-tested. Generation cancellation during a long genuine
inference and crash recovery were not demonstrated because no genuine model was
available in the qualification browser.

## 6. Privacy boundary and external AI

Questions and selected excerpts are processed by the browser's own API on the
device. The static application makes no call to a cloud inference provider and
never silently transfers a conversation to an external provider. External
handoff is explicit in Workspace: the researcher reviews the compiled context,
copies or exports it, and chooses whether to paste it into ChatGPT. Opening
ChatGPT sends nothing.

## 7. Traces

`ExecutionTrace` records event types, timings and counts in an
Observatory-compatible vocabulary (`capability_check`, `model_acquisition`,
`model_ready`, `query_embedding`, `retrieval`, `generation`, `completion`,
`cancellation`, `failure`). Prompts and questions are excluded by default.
Traces are downloadable as `ipa-troubleshooting.json` from Advanced Diagnostics.

## 8. Limitations

- No genuine browser-managed generation has been qualified. In the
  qualification Chromium build the API reported `downloadable`; in the installed
  Chrome 158 headless build it reported `unavailable`. A large unattended model
  download was not initiated by automated qualification.
- Embedding-model download requires Internet on first use.
- Scores are not assumed calibrated.
- Cross-model agreement is not human adjudication.
- Browser model availability, quality and storage are controlled by the browser
  and may change after updates or disk cleanup.
