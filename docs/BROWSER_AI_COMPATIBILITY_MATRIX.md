# Browser compatibility and capability matrix

**Product:** IPA Library compiled demonstration (IPA Research Assistant)
**Checked against official documentation:** Chrome Prompt API documentation and
Web Machine Learning Prompt API explainer, December 2026. Availability is always
detected through the browser API (`LanguageModel.availability()` or
`ai.languageModel.availability()`), never inferred from the user-agent string.

## 1. Browser and device compatibility

Chrome's documented requirements for Prompt API built-in AI (other browsers may
differ and are detected at runtime):

| Requirement | Chrome documentation |
|---|---|
| Browser | Current desktop Chrome with the Prompt API (documented as Chrome 148+) |
| Operating system | Windows 10 or 11; macOS 13+; Linux; ChromeOS on Chromebook Plus |
| Profile storage | At least 22 GB free on the volume containing the Chrome profile (not the download size) |
| GPU | More than 4 GB VRAM, or |
| CPU | 16 GB+ RAM and 4+ CPU cores |
| Network | Unlimited or unmetered connection for the initial model download; not required for subsequent use |
| Not supported currently | Chrome for Android, iOS, and ChromeOS on non-Chromebook Plus devices for foundation-model APIs |
| Other browsers | Prompt API is not exposed in Firefox or Safari as of the checked documentation; Edge and other browsers are detected via the API where implemented |
| Optional browser flags | Not normally required on supported devices; the application does not rely on flags |

Source: <https://developer.chrome.com/docs/ai/prompt-api> and
<https://github.com/webmachinelearning/prompt-api>. Requirements can change;
the browser's own availability response is authoritative.

## 2. Availability state behaviour

| Browser `availability()` | Application state | What the researcher sees | Session creation |
|---|---|---|---|
| API absent or missing methods | `unsupported` / **AI unavailable** | Explanation + alternative research tools | Never attempted |
| `unavailable` | `unavailable` / **AI unavailable** | Explanation + alternative research tools | Never attempted |
| `downloadable` | `downloadable` / **AI setup required** | One prominent **Enable AI Assistant** button and download explanation | Only on explicit click |
| `downloading` | `downloading` / **Preparing AI** | Preparation status; progress only if the browser reports it; Cancel setup | Monitoring begins when opened; falls back to activation if permission is required |
| `available` | `available` → `loading` → `ready` / **AI available** | Automatic initialisation; question form when ready | Automatic, no download needed |
| Availability call throws | `failed` / **AI unavailable** | Honest failure message, Try again, help link | Not attempted until retry |

Other handled states: initialisation failure, permission refusal
(`NotAllowedError`), capacity error (`QuotaExceededError`), model failure after
initialisation, echo/stub response, and cancellation.

Status indicators: **AI available**, **AI setup required**, **Preparing AI**,
**AI ready** (only after at least one response passes echo detection and
citation checks), **AI unavailable**.

## 3. Capability matrix

| Capability | Class | Requirement | Qualified status |
|---|---|---|---|
| Browse, filter, collections, authors, subjects, institutions | Deterministic | Any modern browser with JavaScript | Executed in browser tests |
| Keyword search (BM25) | Deterministic | Any modern browser | Executed in browser tests |
| Intelligent search (semantic embeddings, exact cosine) | Browser AI inference (embedding model) | WebAssembly + Web Workers; model downloaded from Hugging Face CDN on first use | Executed in qualification browser; retrieval metrics recorded in `BROWSER_AI_QUALIFICATION.md` |
| Hybrid search (RRF over keyword + semantic) | Deterministic fusion | Same as intelligent search; keyword fallback always available | Executed in browser tests |
| Cited research brief | Deterministic | Any modern browser | Executed in browser tests |
| Research Projects and workspace import/export | Deterministic, browser storage | `localStorage`; workspace file import | Executed in browser tests |
| IPA Research Assistant — capability detection, activation, download progress, failure/recovery, unsupported/unavailable alternatives | Browser Prompt API | Prompt API availability states | **Simulated API-state tests passed** in Playwright (all states and failures); real API state observed in qualification browser |
| IPA Research Assistant — available-model automatic initialisation | Browser Prompt API + on-device model | `availability() === "available"` | Simulated API-state test passed; no on-device model available in qualification browser |
| IPA Research Assistant — genuine inference and evidence-grounded answer | Browser-managed generative model | Genuine on-device model | **Not observed in qualification browser** — see §4; app detects/withholds echo |
| IPA Research Assistant — citation validation, echo detection, privacy, alternatives | Deterministic checks around browser AI | Any supported browser | Executed in unit and simulated browser tests; echo fixture rejected |
| External ChatGPT handoff via Workspace (copy/export context, open blank site) | Deterministic export | Clipboard / download / browser tab | Executed in browser tests; nothing sent automatically |
| Optional hosted inference provider boundary | Institution-managed | Full IPA Library application only | Not part of public static application; no credentials shipped |

## 4. Qualification evidence: simulated vs genuine

| Evidence | Location | What it proves |
|---|---|---|
| API-state simulation tests (16 Playwright tests) | `e2e/assistant.spec.ts` | Product activation UI, status copy, progress, failure/retry, echo withholding, citation checks, context selection, privacy, help, keyboard and responsive behaviour under controlled `LanguageModel` implementations, including every official availability state. **Not evidence of genuine inference.** |
| Unit tests for adapter, prompt/citation logic and echo classifier (27 tests) | `src/lib/browserAI.test.ts`, `src/lib/assistant.test.ts` | Lifecycle options, progress events, streaming handling, output classifier, context selection, citation rejection rules. |
| Genuine browser observation (no mock) | `e2e/browser-ai-real.spec.ts` → `evaluation/results/ai-ux-01-genuine-browser.json` | Records actual browser API state without mocking. In qualification (Playwright Chromium 160.0.8195.19): API exposed, `availability()` reported `downloadable`, UI showed **AI setup required** with the Enable button and alternatives; no download was initiated unattended. Installed Chrome 158.0.8127.108 headless reported `unavailable`. No genuine model inference was observed. |
| Retained Chromium echo fixture | `src/lib/browserAI.test.ts`; earlier `BROWSER_AI_QUALIFICATION.md` | Echo/stub implementation is detected and never presented as an answer. |

**Precise limitation:** genuine browser-managed inference could not be executed
on the available hardware/browser because the prompt API reported either
`downloadable` (a large model download was not initiated by automated
qualification) or `unavailable`. The product therefore does not claim
browser-managed generative AI is operational. It provides the completed
activation experience and the verified alternatives. Genuine inference must be
qualified on a device with an installed model before any operational claim is
made.

## 5. Known browser limitations

- First intelligent-search use downloads the embedding model from Hugging Face;
  if blocked, keyword search still works.
- Browser-managed AI requires a secure context and top-level window (not a Web
  Worker).
- The browser may remove or update its model after storage pressure or browser
  updates; the activation flow handles the next visit again.
- Prompt API expectations and hardware rules may change; the application always
  trusts the live API response.
- Firefox was not executed.
