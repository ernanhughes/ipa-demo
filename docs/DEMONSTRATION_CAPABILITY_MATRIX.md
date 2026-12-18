# Demonstration capability matrix - IPA Demo v0.4.0

Every advertised capability, classified by how it works and whether it is
available in the delivered static demonstration. "Tested" means executed in
the extracted release distribution during DELIVERY-01/02 qualification.

| Capability | Class | Available | Tested | Evidence / note |
|---|---|---|---|---|
| Browse documents and collections | Deterministic | Yes | Yes | `e2e/demo.spec.ts` (collections filter, library listing) |
| Metadata and academic details | Precomputed | Yes | Yes | Document page metadata card |
| Keyword search | Deterministic | Yes | Yes | Search workflow; 0.750 Recall@10 on the judgment set |
| Semantic search | **Live AI inference (embedding)** | Yes, after a one-time model download | Yes | Browser worker executed; 384-dim vectors; 0.720 Recall@10 / 0.895 MRR |
| Hybrid search | Deterministic fusion over live semantic + keyword | Yes | Yes | RRF; 0.735 Recall@10 / 0.895 MRR / 0.732 nDCG@10 |
| Scholarly record and citation export | Precomputed + deterministic | Yes | Yes | BibTeX download workflow; other formats in the record |
| Extractive research brief | Deterministic (no language model) | Yes | Yes | Research workflow; evidence groups and limitations |
| Research workspace and export | Deterministic (local storage) | Yes | Yes | Workspace workflow |
| Bounded research history | Deterministic (local storage) | Yes | Yes | History page |
| Institutional discovery and facets | Precomputed | Yes | Yes | Institutions page; search filters |
| Browser-managed generative AI | **Runtime AI** | API detected, **no on-device model in the qualification browser** | Attempted | Session reached ready; prompt echoed with an explicit "model not available" message. Not claimed. |
| Original PDF preview / PDF page navigation | Not distributed | No | No | Originals are excluded by default from the compiled edition; qualified in the full application |
| Deposit, review, accounts, administration, preservation, analytics | Server application only | No | N/A | Demonstrated by the full IPA Library, not the static edition |

Classifications: **Live AI inference** (a model runs in the visitor's browser),
**Deterministic** (fixed algorithms), **Precomputed** (compiled artefacts), or
**Runtime AI** (optional device-provided model). The product page states the
same split and never advertises unavailable functionality.
