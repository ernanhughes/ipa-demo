# Browser AI Runtime

Implementation: `src/lib/browserAI.ts`.

## Capability detection

The adapter looks for the browser-managed Prompt API (`LanguageModel`, or
`ai.languageModel`). It calls `availability()` and maps the result:

| Browser result | Application state |
|---|---|
| API absent | `unsupported` |
| `available` | `ready` |
| `downloadable` | `downloadable` |
| `downloading` | `downloading` |
| `unavailable` | `unavailable` |
| any error | `unavailable` with the error recorded |

The application never assumes availability and never requires experimental
flags. When the API is absent, extractive research remains fully available.

## Lifecycle

1. Check capability (no download).
2. Explicit user action creates a session with a bounded system prompt.
3. Streaming prompt execution records state `running`, then `ready`.
4. Cancellation destroys the reader/session.
5. Failures record `failed` with a bounded message.

States exposed: `unsupported`, `unavailable`, `downloadable`, `downloading`,
`loading`, `ready`, `running`, `cancelled`, `failed`.

## Rules

- No silent model download: a session is created only after the user clicks.
- No cloud inference: the adapter only uses a browser-provided model object.
- No authority: browser AI output is advisory text, never an accepted library
  decision.
- Recorded traces are not presented as live executions.

## Measured in this environment

The qualification browser (Chromium headless) does not expose the Prompt API, so
the observed state was `unsupported`. Browser-managed generation is therefore
**NOT RUN**; capability detection and fallback are what was verified.

## Semantic embeddings

Document embeddings are precomputed. Query embeddings would require shipping a
browser-compatible BGE-small model; that is not in this release. Semantic search
is reported as unavailable rather than simulated.
