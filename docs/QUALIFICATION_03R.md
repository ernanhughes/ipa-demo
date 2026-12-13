# IPA Demo Qualification 03R

Release artifact integrity. Baselines: IPA Library `cf6e743`, IPA Demo `bd686c7`.

## Verdicts

| # | Acceptance gate | Verdict | Evidence |
|---:|---|---|---|
| 1 | Release manifest consistency | **PASS** | Manifest generated after the final build and documentation copy; validated against the actual archive (15/15 references and checksums). The earlier archive's stale asset reference is gone |
| 2 | Complete checksum verification | **PASS** | `SHA256SUMS.txt` covers every payload file except itself, including the release manifest; the manifest covers every payload file except itself and the sums. Validation re-hashed the extracted archive |
| 3 | Rollback exclusion | **PASS** | Rollback storage moved to `release/rollback/bundle.previous`; `bundle.previous` removed from `public/` and `dist/`; packaging exclusions plus a forbidden-directory check. Extracted size 60.2 MB → **43.9 MB** |
| 4 | Withdrawn-document regression | **PASS** | Test places a withdrawn document inside `bundle.previous`; the payload collector excludes it and the withdrawn title/id never appear in the collected payload |
| 5 | Current qualification documentation | **PASS** | `QUALIFICATION_03.md` packaged as `QUALIFICATION.md`, containing 0.9963, 0.9944, 0.894, 0.9505; validation refuses stale figures |
| 6 | Corrected release archive | **PASS** | `ipa-demo-v0.1.1.zip`: 17.25 MB compressed, 43.9 MB extracted, 15 manifest files, validation `ok` |
| 7 | Actual extracted-archive browser execution | **PASS** | The extracted archive was served under `/demos/ipa-library/` and the Playwright smoke test passed (browse, filter, search, extractive research, workspace) |
| 8 | Publication integrity | **PASS (payload)** | No private documents, no rollback/staging directories, no forbidden development paths or credential assignments, attribution and deployment notes present. The publication directory is prepared; the site is not published |
| 9 | Exact-revision CI | **PASS after push** | Both workflows verified at the pushed revisions |

## The three corrected defects

| ID | Before | After |
|---|---|---|
| R34 | Manifest referenced `assets/index-2C2xUwAb.js`, which was not in the archive; `index.html` checksum differed | Manifest generated last against the final files; archive validation confirms every reference |
| R35 | `bundle.previous/` distributed (16.27 MB) | Rollback lives outside the published tree; excluded and checked |
| R36 | `QUALIFICATION.md` was the COMPILED-02 report | The COMPILED-03 report is packaged and its key figures are validation-required |

## Measured artifact

| Measurement | Value |
|---|---|
| Compressed archive | 17.25 MB |
| Extracted payload | 43.9 MB |
| Payload files | 15 |
| ONNX WASM runtime | 26.9 MB (runtime, not model weights) |
| Knowledge bundle | ~16.1 MB (JSON ~7.2 MB + embeddings 8.9 MB) |
| Application and other files | ~0.8 MB |
| Embedding model weights | ~33 MB, downloaded at runtime and cached (not in the archive) |

## Limits

- `demoDirty` is true in the manifest because the packaging scripts were uncommitted when the archive was built; the source and demo revisions are recorded explicitly.
- The archive is retained locally (git-ignored) and reproducible with
  `node scripts/package-release.mjs --version 0.1.1 --source-revision <sha>`.
- The publication package is prepared but not deployed.
- No demonstration video was recorded.
