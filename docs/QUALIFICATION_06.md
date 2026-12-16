# IPA Demo Qualification 06 - v0.3.0 Real-Corpus Scholarly Release

Status: **packaged and validated locally; not published.** Publication to aibussin.com requires the owner.

## Corpus provenance

| Item | Value |
|---|---|
| Corpus source | Owner's backup `ipa-20261211-010121.dump` + `uploads-20261211-010121.tgz` (11 Dec 2026, 01:01), restored into an isolated database and migrated 0007 → 0009 |
| Live database | **Not used** — the Docker volume on the owner's machine was not reachable from the build environment |
| Synthetic fixtures | 14 institutional fixtures re-seeded by `backend/scripts/seed_institutional_fixtures.py`; SHA-256 of each equals the repository-generated content (verified provenance) |
| Compiler | IPA Library `6071b22879a00481d043773824b423964e33add0`, profile `ipa-institutional`, no originals |
| Embeddings | `BAAI/bge-small-en-v1.5@5c38ec7c405ec4b44b94cc5a9bb96e735b38267a`, 384-d, L2 |
| Documents / passages / embeddings | 56 / 5,804 / 5,804 (39 Irish PSI, 3 + 14 repository-authored synthetic) |
| Corpus fingerprint | `f23f3627551e9250a33b9deaf2af6ecefe2289323312af12408b97dfd8343912` |

**Fidelity to v0.2.0:** for every one of the 56 documents (matched by SHA-256), the set of passage
quote hashes is identical to v0.2.0. The 14 synthetic fixtures received new record numbers.

## Release

| Item | Value |
|---|---|
| Archive | `release/ipa-demo-v0.3.0.zip` (17,300,166 bytes, not committed) |
| SHA-256 | `c5a4545f400855f390fd6572a067540986bf8d3c6585147c50ca10300f6c9299` |
| Demo revision | `839beb59b7cda4173565cf71c1a8a30b6ebb80a2` (clean) |
| Release validator (extracted archive) | passed (`release/ipa-demo-v0.3.0-VALIDATION.json`) |
| Library bundle validator (extracted bundle) | passed; checksums verify on LF checkout |
| Forbidden markers | none (`ipas_`, `10.5072/`, `localhost`, `127.0.0.1`, `C:\Projects`) |
| Scholarly records | 56; 0 with a registered DOI, so no DataCite XML exports |

## Tests

- Unit and validator: 60 passed (Vitest).
- Browser (nested static path): 2 passed, including the compiled scholarly record and a BibTeX download.

## Resolved v0.2.0 defects

- Licence label `CC BY 4.0 (demonstration)`: resolved by explicit canonical mapping that requires
  verified repository authorship; the fail-closed policy is unchanged for every other label.
- CRLF checksum mismatches: resolved by clean regeneration with LF output, not by bypassing validation.

## Owner actions before publication

1. Confirm that the live database has no publication changes after 11 Dec 2026 that should be
   included, or recompile from it on Windows (`docs/GENERATING_THE_DEMO.md`).
2. Publish `dist/` to `aibussin.com/demos/ipa-library/` following `docs/RELEASE_PROCESS.md`.
