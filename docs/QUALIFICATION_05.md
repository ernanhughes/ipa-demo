# IPA Demo Qualification 05 - v0.2.0 Institutional Release

Date: 2026-12-14. Compiled from IPA Library `d240172` (institutional discovery,
filtered intelligent retrieval, permanent rollback boundary).

## Release contents

- Production browser application with academic publication details, citation
  export (APA, Harvard, BibTeX, RIS), institutional directories, advanced
  discovery with disjunctive facets and sorting, filter-restricted semantic and
  hybrid ranking, Research Memory and extractive research.
- Authorised public knowledge bundle from the IPA institutional customer
  profile: real Government of Ireland documents plus a clearly labelled
  synthetic institutional demonstration collection (14 fixture publications
  across fictional faculties, departments and authors).

## Measured evidence

| Metric | Result |
|---|---|
| Browser/canonical mean query cosine agreement | 0.9963 |
| Minimum query cosine agreement | 0.9944 |
| Top-10 document overlap | 0.894 |
| Browser semantic Recall@10 | 1.0000 |
| Browser semantic MRR | 0.9500 |
| Browser semantic nDCG@10 | 0.9505 |
| Warm semantic query latency | 99.8 ms |
| Ten-query browser embedding batch | 223.4 ms |

Retrieval quality was measured on ten developer-labelled development queries.
These are development results, not independently validated or held-out
performance.

## Qualification summary

- IPA Demo unit tests: 52 passed.
- IPA Demo browser smoke test under `/demos/ipa-library/`: passed.
- IPA Library backend suite: 204 passed.
- Cross-runtime citations: TypeScript matches the canonical Python fixtures.
- Filtered retrieval: ranking restricted to the eligible institutional
  population in both the full application and the compiled edition
  (component-tested in the browser edition).
- Public-data integrity: fail-closed export; no private, withdrawn,
  unpublished or unlicensed documents; rollback bundles excluded at the export
  boundary.

## Known limitations

- Browser-managed generative AI is not qualified (the observed Chromium runtime
  echoed its input).
- No application-managed generative model is shipped.
- Institutional directories contain only the labelled synthetic collection;
  real IPA documents carry no faculty or department metadata.
- Dedicated browser workflow tests for every institutional control are
  incomplete.
- Original PDFs are not included by default.
- Firefox was not executed.

## Attribution

Government of Ireland documents are re-used under the PSI licence (CC BY 4.0)
with per-document attribution. Synthetic institutional fixtures are fictional
and clearly labelled. This is an independent demonstrator, not an official IPA
service.
