# Browser AI qualification - IPA Demo v0.7.0 candidate

**Date:** 19 December 2026. **Distribution:** production build and independently
extracted release archive (`release/.validate/ipa-demo-v0.7.0`), served under
`/demos/ipa-library/`. **Instruments:** `e2e/assistant.spec.ts`,
`e2e/browser-ai-real.spec.ts`, `e2e/semantic.spec.ts`, unit tests in
`src/lib/browserAI.test.ts` and `src/lib/assistant.test.ts`.

## 1. Semantic retrieval - executed and evaluated

The actual browser embedding worker ran in the qualification browser
(transformers.js + onnxruntime-web, WASM backend):

| Property | Result |
|---|---|
| Model | `Xenova/bge-small-en-v1.5` (revision pinned by the application) |
| Model discovery/download | Succeeded from Hugging Face on first use of Search |
| Initialisation | Automatic when the Search page opens; no manual enable step |
| Pooling / normalisation | CLS / L2, vector norm 1.0 (±0.01) |
| Dimension | 384 - matches the compiled corpus (`embeddings.dimension`) |
| Query embedding generation | Executed for every judged query |
| Model caching | Reload used the browser cache (12 first-load model-host requests → 0 after reload) |

Ten developer-labelled development queries measured on the delivered ranking
code:

| Mode | Recall@10 | MRR | nDCG@10 |
|---|---|---|---|
| Keyword | 0.750 | 0.841 | 0.709 |
| Semantic | 0.720 | 0.895 | 0.729 |
| Hybrid (RRF) | 0.735 | 0.895 | 0.732 |

Inherited browser/canonical embedding qualification (same committed bundle and
embedding runtime, first measured for v0.2.0): mean query cosine agreement
**0.9963**, minimum **0.9944**, top-10 document overlap **0.894**, browser
semantic nDCG@10 **0.9505**. These are development measurements on a small
judgment set, not a benchmark or independently judged relevance study.

## 2. Failure behaviour and fallback - executed

With all requests to the model host aborted, the Search page reports
**Intelligent search unavailable - keyword search remains available** and
keyword results continue to work. Keyword results are also usable while the
embedding model is still starting. A model download failure never disables the
deterministic retrieval path.

## 3. IPA Research Assistant activation experience - simulated API states

These tests use a controlled `LanguageModel` implementation. They prove the
product behaviour for every official browser availability state and failure
path; they are **not** evidence of genuine model inference.

| Scenario | Result | Evidence |
|---|---|---|
| Automatic capability detection and available-model auto-initialisation | Pass | `e2e/assistant.spec.ts` |
| Same language/modality options passed to `availability()` and `create()`; system prompt; monitor and abort signal | Pass | `src/lib/browserAI.test.ts`, `e2e/assistant.spec.ts` |
| Download-required activation: no session/download before **Enable AI Assistant** | Pass | `e2e/assistant.spec.ts` |
| Download progress: indeterminate until browser reports; exact reported percentages; loading state after 100% | Pass | `e2e/assistant.spec.ts` |
| In-progress browser download (`downloading`) monitored and reported | Pass | `e2e/assistant.spec.ts` |
| Unsupported browser and `unavailable` model explain limitation and offer alternatives | Pass | `e2e/assistant.spec.ts` |
| Download failure: actionable message, help link, Try again recovers | Pass | `e2e/assistant.spec.ts` |
| Permission refusal (`NotAllowedError`) returns to activation with help and recovers | Pass | `e2e/assistant.spec.ts` |
| Session creation failure, and model failure after initialisation, recover via Try again | Pass | `e2e/assistant.spec.ts` |
| Echo/stub output detected, withheld and never shown as a research answer | Pass | `e2e/assistant.spec.ts`, `src/lib/browserAI.test.ts` |
| Research context integration: selected workspace excerpts only, unused excerpts excluded, workspace unchanged | Pass | `e2e/assistant.spec.ts`, `src/lib/assistant.test.ts` |
| Citation validation: unknown ID, fabricated quote, embedded reference/URL rejected; valid finding/proposal separated and shown | Pass | `e2e/assistant.spec.ts`, `src/lib/assistant.test.ts` |
| External AI handoff explicit in Workspace; privacy: no conversation transmitted, troubleshooting report contains no prompts/questions | Pass | `e2e/assistant.spec.ts` |
| Help Centre navigation, screenshots, administrator/developer section | Pass | `e2e/assistant.spec.ts` |
| Keyboard accessibility and 390 px responsive layout without horizontal overflow | Pass | `e2e/assistant.spec.ts` |
| First-time journey: import Ireland workspace, choose brief, activate assistant and ask | Pass | `e2e/assistant.spec.ts` |

## 4. Genuine browser observation - no mock

`e2e/browser-ai-real.spec.ts` runs without mocks against the production build
and records the result in `evaluation/results/ai-ux-01-genuine-browser.json`.

| Qualification browser | API exposed | `availability()` | Application state | What was executed |
|---|---|---|---|---|
| Playwright Chromium 160.0.8195.19 (headless) | `LanguageModel` function | `downloadable` | **AI setup required** with **Enable AI Assistant** button, download explanation and alternatives; no question form | Real capability detection and activation screen only; a large unattended model download was **not** initiated |
| Installed Chrome 158.0.8127.108 (headless probe) | `LanguageModel` function | `unavailable` | **AI unavailable** / alternative route | Real capability detection and unavailable handling |

**Precise limitation:** genuine browser-managed inference was not executed
because no on-device model was installed on the available qualification
hardware/browser. The browser reported `downloadable` in Playwright Chromium and
`unavailable` in installed Chrome; automated qualification does not initiate a
large model download unattended. Earlier Chromium qualification created a
session and received an explicit echo/no-model message; that output remains a
regression fixture and is rejected by the application. **No claim is made that
browser-managed generative AI inference is operational.**

## 5. What is claimed

- Claimed: intelligent search executed and evaluated; hybrid fusion compared;
  graceful fallback proven.
- Claimed: the IPA Research Assistant activation experience, status model,
  progress/error/recovery behaviour, echo rejection, citation validation,
  research-context integration, privacy boundary, alternatives, Help Centre,
  keyboard accessibility and responsive layout are implemented and qualified
  through API-state simulation and unit tests; real browser capability states
  were observed.
- Not claimed: genuine browser-managed generative AI inference; embedding
  quality beyond the small judgment set; multi-document AI synthesis (needs a
  genuine model); Firefox execution.
