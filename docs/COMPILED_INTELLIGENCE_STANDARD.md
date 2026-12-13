# Compiled Intelligence Standard

## Definition

**Compiled Intelligence** is a static web application that combines:

1. **Precomputed intelligence** - knowledge, embeddings, indexes and metadata
   built ahead of time by a full application.
2. **Deterministic intelligence** - retrieval, ranking, filtering, citation and
   evidence management executed by ordinary software.
3. **Runtime intelligence** - language-model operations executed on the
   visitor's device, only where the device and browser volunteer the capability.

The expensive preparation happens once on our infrastructure. The static
distribution carries the result. The visitor's browser supplies the runtime.

## Bundle contract

`compiled-intelligence.bundle.v1`:

```json
{
  "schema": "compiled-intelligence.bundle.v1",
  "application": {"id": "ipa-library", "name": "IPA Library"},
  "application_revision": "<git sha>",
  "compiler_version": "ipa-compiler/1",
  "bundle_version": "1.0.0",
  "compiled_at": "<iso timestamp>",
  "profile": "public-demo",
  "corpus_fingerprint": "<sha256>",
  "export_policy": {"fail_closed": true, "rule": "...", "decisions": []},
  "documents": [],
  "passage_manifest": {"file": "library/passages.json", "count": 0},
  "embeddings": {"file": "library/embeddings.f32", "dimension": 384, "dtype": "float32", "count": 0, "normalisation": "L2"},
  "search": {},
  "capabilities": {"supported": [], "experimental": [], "unavailable_in_this_release": []},
  "runtime_requirements": {},
  "attribution": {},
  "evaluation_evidence": {},
  "checksums": {"<relative path>": "<sha256>"}
}
```

Requirements:

- The bundle is self-describing and versioned.
- Every file is checksummed.
- Embeddings are row-major little-endian float32 with explicit dimension,
  normalisation and model identity.
- Capabilities are explicitly classified as supported, experimental or
  unavailable.
- The application must remain useful if optional capabilities are absent.

## Export safety

Public visibility is not redistribution permission. A document is exported only
when it is:

- published;
- in a non-private collection;
- covered by an explicit redistributable licence;
- content-addressed by checksum.

The bundle is built in staging, validated (schema, checksums, passage/document
traceability, embedding count), and only then promoted. The previous accepted
bundle is retained for rollback.

## Application requirements

- Relative asset paths; works under any subdirectory.
- Lazy loading of large assets.
- No server-side routing.
- An explicit capability panel.
- Clear distinction between live execution and recorded traces.
- Attribution and licence display.

## Privacy

No private document, embedding, passage, credential, user record or
administrative record may be exported. Visitor questions are not transmitted to
cloud inference by the compiled application.

## Economics

Static hosting plus client execution avoids dedicated servers and per-request
inference charges for this class of application. Storage, bandwidth, development
and the visitor's device resources are real costs and are not claimed to be zero.

## Scope

This document defines a method, not a framework repository. Each application
compiles its own bundle and owns its own domain logic.
