# Documentation Verification

Results for IPA-COMPILED-DOCS-01. Commands were verified across separate executions in this project, not in one continuous run.

| Check | Result |
|---|---|
| Isolated export to a directory outside the demo repository | PASS: 42 documents, 5,790 passages, 5,790 embeddings, dimension 384, `validation.ok = true` |
| Bundle validation independently invoked | PASS: `{"ok": true, "errors": [], "warnings": []}` |
| Relative documentation links (README + docs/) | PASS: 20 checked, 0 broken (2 external links listed, not fetched) |
| IPA Demo unit tests | PASS |
| TypeScript checks | PASS |
| Production build | PASS |
| Nested-path browser smoke test | PASS |
| Release packaging and archive validation | PASS (`ipa-demo-v0.1.1`: 17.25 MB compressed, 43.9 MB extracted, 15 manifest files) |
| Exact-revision CI (both repositories) | PASS |

Known limits:

- The complete documented sequence was not re-executed end to end in one sitting.
- Browser-managed generative AI remains unqualified.
- Firefox was not executed.
- The public demonstration URL is not yet live at the time of the documentation commission.
