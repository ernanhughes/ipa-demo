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
  Assistant.tsx        IPA Research Assistant activation, conversation, help article
  main.tsx             React entry
  styles.css           IPA colour palette, no UI framework dependency
  assistant.css        assistant, status indicator and help layout
  lib/
    bundle.ts          bundle reader: manifest, lazy assets, embeddings, validation
    search.ts          tokenisation, BM25 passage ranking, document aggregation, highlights
    research.ts        cited research brief, Markdown/JSON export
    workspace.ts       local workspace persistence
    browserAI.ts       browser-managed Prompt API adapter with automatic capability detection
    assistant.ts       research context selection, prompt contract, citation validation
    *.test.ts          Vitest unit tests
  workers/             browser embedding worker
public/bundle/         compiled knowledge bundle (from IPA Library export)
public/guide/          Help Centre product screenshots
dist/                  deployable static directory (npm run build)
```

## Runtime levels

| Level | Capability | Status in this release |
|---|---|---|
| 0 | Compiled application: browse, keyword search, filters, cited research briefs, workspace/projects, exports | Implemented |
| 1 | Intelligent search with a browser query-embedding model | Implemented; initialises automatically on Search with keyword fallback |
| 2 | Browser-managed generative AI via the Prompt API (IPA Research Assistant) | Product activation UX; capability-detected; available only where the browser provides an installed model |
| 3 | Optional application-managed model | Not implemented |
| 4 | Agent-accessible tools (WebMCP) | Not implemented |

The application remains useful at Level 0 without any model.

## Intelligence forms

- **Precomputed**: document metadata, passages, embeddings, corpus fingerprint.
- **Deterministic**: BM25 ranking, filters, grouping, citations, hashes, exports.
- **Runtime**: intelligent search embeddings; browser-managed AI only where
  genuinely available, with one-button activation when a download is required.

## Data flow

1. IPA Library exports an authorised public bundle (`scripts/export_demo.py`).
2. The bundle is copied to `public/bundle/`.
3. Vite builds a static `dist/` with relative asset paths.
4. The browser fetches `manifest.json`, then lazily loads documents, passages and
   embeddings. No server, database or API is required.

## Privacy

All computation happens in the visitor's browser. Saved research stays in
`localStorage`. Assistant conversations stay in memory and are never sent to a
cloud inference service by this application. External AI handoff is an explicit
copy/export action in Workspace. The bundle contains only published public
documents with explicit redistributable licences.

## Bundle structure (`compiled-intelligence.bundle.v1`)

```
bundle/
├── manifest.json            identity, policy, manifests, capabilities, checksums
└── library/
    ├── documents.json       authorised public metadata
    ├── passages.json        passage text, chunk ids, sections, pages, quote hashes
    ├── embeddings.f32       row-major float32, 384 dims, L2, embedding_index order
    ├── collections.json
    ├── authors.json
    └── subjects.json
```

Optional originals live in `originals/` only when a release profile includes them.

## Data flow

1. IPA Library queries published, non-private, licensed documents.
2. The compiler writes a staging bundle, validates it and promotes it atomically.
3. IPA Demo loads `manifest.json` at startup and lazily fetches documents and passages.
4. Intelligent search loads its embedding model on first use of Search and caches it in the browser; keyword ranking works immediately.
5. Keyword ranking (BM25) always works; semantic ranking uses exact cosine; hybrid uses RRF.
6. Research briefs are built deterministically, saved to `localStorage`, copied into Research Projects, and exported as Markdown/JSON or research context.

## Why no server is required

Every operation is either precomputed (knowledge, vectors) or executed by local software (ranking, grouping, hashing, export) or by the visitor's browser runtime (query embeddings, optional browser-managed generation). There is no server-side state: the workspace is local and the bundle is static.
