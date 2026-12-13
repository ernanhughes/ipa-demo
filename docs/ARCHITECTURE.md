# IPA Demo Architecture

The compiled browser edition of IPA Library. Repository: `ipa-demo`.
Source of knowledge: `ipa-library`. Publication: AI Bus (not modified here).

## Ownership boundary

| Repository | Owns |
|---|---|
| `ipa-library` | Canonical documents, metadata, embeddings, ingestion, full research, evaluation, export compiler, export authorisation |
| `ipa-demo` | Browser frontend, bundle reader, browser search, browser inference adapters, workspace, static build |
| `aibussin.com` | Product presentation, documentation, release distribution, demonstration media |

`ipa-demo` does not import Python application internals. The boundary is the
versioned contract `compiled-intelligence.bundle.v1`.

## Application structure

```
src/
  App.tsx              routes and pages (HashRouter for static hosting)
  main.tsx             React entry
  styles.css           IPA colour palette, no UI framework dependency
  lib/
    bundle.ts          bundle reader: manifest, lazy assets, embeddings, validation
    search.ts          tokenisation, BM25 passage ranking, document aggregation, highlights
    research.ts        extractive brief, Markdown/JSON export
    workspace.ts       local workspace persistence
    browserAI.ts       browser-managed Prompt API adapter with explicit lifecycle
    *.test.ts          Vitest unit tests
public/bundle/         compiled knowledge bundle (from IPA Library export)
dist/                  deployable static directory (npm run build)
```

## Runtime levels

| Level | Capability | Status in this release |
|---|---|---|
| 0 | Compiled application: browse, keyword search, viewer, filters, extractive research, exports | Implemented |
| 1 | Semantic intelligence with a browser query-embedding model | Not shipped (document embeddings are present; no query embedder) |
| 2 | Browser-managed generative AI via the Prompt API | Capability-detected adapter; available only if the browser provides it |
| 3 | Optional application-managed model | Not implemented |
| 4 | Agent-accessible tools (WebMCP) | Not implemented |

The application remains useful at Level 0.

## Intelligence forms

- **Precomputed**: document metadata, passages, embeddings, corpus fingerprint.
- **Deterministic**: BM25 ranking, filters, grouping, citations, hashes, exports.
- **Runtime**: browser-managed AI, only with explicit user activation.

## Data flow

1. IPA Library exports an authorised public bundle (`scripts/export_demo.py`).
2. The bundle is copied to `public/bundle/`.
3. Vite builds a static `dist/` with relative asset paths.
4. The browser fetches `manifest.json`, then lazily loads documents, passages and
   embeddings. No server, database or API is required.

## Privacy

All computation happens in the visitor's browser. Saved research stays in
`localStorage`. Questions are never sent to a cloud inference service by this
application. The bundle contains only published public documents with explicit
redistributable licences.
