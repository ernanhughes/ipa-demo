# Demonstration corpus - provenance and qualification

This is the corpus distributed in the compiled IPA Library demonstration
(v0.4.0 payload). It is the previously compiled and validated public bundle; it
was not regenerated from the operational database in this delivery, because
publication of a regenerated bundle requires the owner's corpus approval.

## Identity

| | |
|---|---|
| Documents | 56 |
| Indexed passages | 5,804 |
| Embedding dimension | 384 (`BAAI/bge-small-en-v1.5`, revision pinned) |
| Corpus fingerprint | `f23f3627551e9250a33b9deaf2af6ecefe2289323312af12408b97dfd8343912` |
| Compiled at | 2026-12-16T15:16:31 |
| Bundle schema | `compiled-intelligence.bundle.v1` |

## Distribution rights

| Licence | Documents | Basis |
|---|---|---|
| CC BY 4.0 (Irish PSI licence) | 39 | Government of Ireland publications re-used under the Irish PSI licence, attributed per document |
| CC-BY-4.0 (demonstration) | 17 | Repository-authored synthetic fixtures with verified provenance, labelled as demonstration material in the application |

Every document in the bundle passed the fail-closed export policy: published,
not embargoed, not in a private collection, open access level, explicitly
redistributable licence and a recorded checksum. Excluded documents are
identified only by id and reason in `export_policy`; their titles never enter
the bundle.

## What is not present

No accounts, identities, sessions, grants, review cases, comments, notification
records, analytics events, credentials, private documents, drafts, embargoed
material or restricted originals. Both the library validator and the IPA Demo
release validator enforce these boundaries.

## Approval status

The bundle is the previously accepted public demonstration corpus. Regenerating
it from the operational database (with the current compiler) requires the
owner's confirmation that the operational corpus is approved for public
distribution. Until then this delivery reuses the validated corpus and changes
only the application around it.
