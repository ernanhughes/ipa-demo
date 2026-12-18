---
title: "IPA Library - Compiled Browser Edition"
date: 2026-12-18
draft: true
---

# IPA Library - Compiled Browser Edition

An intelligent research library that runs entirely in your browser.

**Launch Live AI Demo:** `/demos/ipa-library/`

The compiled edition demonstrates selected capabilities of the full IPA Library:
browsing 56 public documents, searching 5,804 indexed passages, keyword, semantic
and hybrid retrieval, institutional discovery and facets, scholarly records with
citation export, extractive evidence-backed research, a local research workspace
and a bounded research history.

## What runs where

| Layer | Where it runs |
|---|---|
| Knowledge, passages, embeddings, scholarly records | Compiled ahead of time by IPA Library |
| Search, ranking, filters, citations, exports | Deterministic software in your browser |
| Extractive research briefs | Deterministic passage selection in your browser (no language model) |
| Language-model assistance | Your browser's own AI runtime, where the device provides one |

No backend service, database or external inference API is required. No question
is sent to a cloud inference service. Semantic search loads a small embedding
model into the browser on first use (cached afterwards); keyword search needs
nothing.

## What this edition does not include

The static edition is not the institutional application. Accounts, sign-in,
deposit and editorial workflows, administration, group permissions, preservation
records and institutional analytics require the IPA Library server and are
demonstrated separately through labelled walkthroughs rather than private
operational records.

## Privacy

The application is static. Research briefs and history are stored in your
browser's local storage and can be cleared at any time. The only network requests
are for the application's own files and, when you explicitly enable semantic
search, the embedding model.

## Known limitations

- Browser-managed AI depends on the visitor's browser and device; live generation
  was not available in the qualification environment.
- Semantic ranking quality in the browser has been compared with the canonical
  benchmark within the tolerances recorded in the qualification record.
- Original PDFs are not included in this edition by default; the full
  application preserves them.
- No server-side features in this edition (accounts, deposit review,
  administration, preservation, institutional analytics).
- This is an independent demonstrator, not an official IPA service.

## Licence and attribution

Government of Ireland documents are re-used under the PSI licence (CC BY 4.0)
with attribution shown per document. Synthetic demonstration fixtures are
labelled as such. The application code is part of the IPA Library project.
