---
title: "IPA Library - Compiled Browser Edition"
date: 2026-12-13
draft: true
---

# IPA Library - Compiled Browser Edition

An intelligent research library that runs entirely in your browser.

**Launch Live AI Demo:** `/demos/ipa-library/`

The compiled edition demonstrates selected capabilities of the full IPA Library:
browsing 42 public documents, searching 5,790 indexed passages, keyword and
semantic retrieval, extractive evidence-backed research and a local research
workspace with Markdown and JSON export.

## What runs where

| Layer | Where it runs |
|---|---|
| Knowledge, passages, embeddings | Compiled ahead of time by IPA Library |
| Search, ranking, citations, exports | Determinstic software in your browser |
| Language-model assistance | Your browser's own AI runtime, where the device provides one |

No backend service, database or external inference API is required. No question
is sent to a cloud inference service.

## Privacy

The application is static. Research briefs are stored in your browser's local
storage. The only network requests are for the application's own files and, when
you explicitly enable semantic search, the embedding model.

## Known limitations

- Browser-managed AI depends on the visitor's browser and device; live
  generation was not available in the qualification environment.
- Semantic ranking quality has not yet been compared with the canonical
  benchmark.
- Original PDFs are not included in this edition by default.
- This is an independent demonstrator, not an official IPA service.

## Licence and attribution

Government of Ireland documents are re-used under the PSI licence (CC BY 4.0)
with attribution shown per document. The application code is part of the
IPA Library project.
