# IPA Demo

The **compiled browser edition** of [IPA Library](https://github.com/ernanhughes/ipa-library): an intelligent research library that runs entirely in the visitor's browser.

[![CI](https://github.com/ernanhughes/ipa-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/ernanhughes/ipa-demo/actions/workflows/ci.yml)

## What this is

IPA Library is a full intelligent research repository backed by PostgreSQL, pgvector, FastAPI and local models. IPA Demo is a **static application** compiled from a subset of that knowledge. It solves a practical distribution problem: a visitor can experience real library intelligence without an account, a backend, a database or an inference server.

It is the first implementation of the **Compiled Intelligence** pattern:

- **Precomputed intelligence** - authorised documents, passages and embeddings compiled ahead of time.
- **Deterministic intelligence** - retrieval, ranking, citation, filtering and export executed by ordinary browser software.
- **Runtime intelligence** - query embeddings and browser-managed AI executed on the visitor's device where the browser genuinely provides them.

No query is sent to a cloud inference service. No PostgreSQL, FastAPI or dedicated inference server is required by the deployed demonstration.

## Live demonstration

Published URL: **https://aibussin.com/demos/ipa-library/** (currently serving the
qualified v0.5.0 demonstration). The v0.7.0 IPA Research Assistant candidate is
prepared and validated locally; publication requires explicit owner
authorisation and does not happen automatically.

## Features

| Capability | Status |
|---|---|
| Document browsing, collections, authors, subjects, institutions | Implemented and browser-tested |
| Academic metadata display and citation export (APA, Harvard, BibTeX, RIS) | Implemented |
| Advanced discovery filters, disjunctive facets and sorting | Implemented |
| Keyword search (BM25 over passages) | Implemented and browser-tested |
| Intelligent search (browser query embeddings + exact cosine over compiled vectors) | Automatic on Search; implemented and browser-executed in Chromium |
| Hybrid retrieval (reciprocal rank fusion) | Implemented and browser-executed |
| Browser-based embedding inference (transformers.js ONNX/WASM in a Web Worker) | Implemented and executed |
| Cited research briefs with verbatim passages | Implemented and browser-tested |
| Research workspace import/merge/export and Research Projects | Implemented and browser-tested |
| Markdown, JSON and research-context export | Implemented and tested |
| IPA Research Assistant activation experience and Help Centre | Implemented; simulated API-state browser tests passed |
| Browser-managed generative AI genuine inference | **Not observed in qualification browser / not claimed** - activation, echo rejection and citation checks are implemented |
| Optional application-managed generative model | **Not implemented** |
| WebMCP tools | **Not implemented** |

## Architecture

```mermaid
flowchart LR
  A[IPA Library<br/>PostgreSQL + pgvector] --> B[Export compiler<br/>fail-closed policy]
  B --> C[Compiled Intelligence Bundle<br/>documents · passages · embeddings · manifest]
  C --> D[IPA Demo<br/>React + TypeScript]
  D --> E[Static website<br/>aibussin.com]
  E --> F[Visitor browser<br/>BM25 · exact cosine · optional browser AI]
```

Ownership boundaries (details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)):

- **IPA Library** owns canonical documents, metadata, embeddings, ingestion, full research, evaluation and export authorisation.
- **IPA Demo** owns the browser application, bundle reader, browser search, inference adapters and workspace.
- **AI Bus** owns publication and product presentation.

IPA Demo never imports Python application internals; the boundary is the versioned bundle contract `compiled-intelligence.bundle.v1`.

Document embeddings are precomputed and shipped in the bundle. A query is embedded live in the browser with the same BGE model family, then compared by exact cosine similarity. Keyword ranking uses BM25; hybrid mode fuses both rankings with reciprocal rank fusion.

## Technology stack

| Technology | Version / role |
|---|---|
| React | 18.3.1 |
| TypeScript | 5.6 |
| Vite | 5.4.21 |
| @huggingface/transformers (Transformers.js) | 4.3.2 |
| ONNX Runtime Web (WASM) | bundled by Transformers.js |
| WebAssembly / Web Workers | inference off the main thread |
| BGE-small-en-v1.5 | 384-dimensional embeddings, CLS pooling, L2 normalisation |
| BM25 | deterministic keyword ranking |
| Exact cosine similarity | over 5,790 compiled passage vectors |
| Reciprocal rank fusion | k = 60 |
| Browser-managed AI | Chrome Prompt API (`LanguageModel`) where genuinely available |
| Browser storage | `localStorage` for the research workspace |
| Vitest | 2.1.9 |
| Playwright | 1.66 |

## Quick start

Prerequisites: Node.js 20+, npm, and a compiled bundle in `public/bundle/`.

```powershell
git clone https://github.com/ernanhughes/ipa-demo.git
cd ipa-demo
npm ci
npm run dev        # Vite development server
npm test           # unit tests
npm run build      # production build into dist/
npm run e2e        # Playwright smoke test over the built app
```

A bundle is already committed under `public/bundle/`. To regenerate it from the source library, see [docs/GENERATING_THE_DEMO.md](docs/GENERATING_THE_DEMO.md).

## Generate the demonstration from IPA Library

This is the complete documented operation. The authoritative guide is [docs/GENERATING_THE_DEMO.md](docs/GENERATING_THE_DEMO.md).

```powershell
# 1. Start the full application stack
cd C:\Projects\ipa-library
docker compose up -d --build

# 2. Compile the public bundle and rebuild/test the demo
cd backend
$env:DATABASE_URL = "postgresql+asyncpg://ipa:ipa@localhost:5433/ipa"
python -m scripts.compile_demo --demo-root C:\Projects\ipa-demo
```

`compile_demo` exports the authorised public bundle, validates it, builds the demo, runs the unit and browser tests, inspects the publication payload and writes a release manifest. It never publishes automatically.

For a manual export only:

```powershell
cd C:\Projects\ipa-library\backend
$env:DATABASE_URL = "postgresql+asyncpg://ipa:ipa@localhost:5433/ipa"
python -m scripts.export_demo --output C:\Projects\ipa-demo\public\bundle
```

Inside Docker:

```powershell
docker exec ipa-library-backend python -m scripts.export_demo --output /tmp/bundle
```

## Publish the demonstration

```powershell
cd C:\Projects\ipa-demo
npm run build
# Copy dist/ into the website's static demo path:
Copy-Item dist\* <aibussin.com>\static\demos\ipa-library\ -Recurse -Force
```

Full instructions, including Hugo content, nested paths, MIME requirements and rollback: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Browser requirements

| Capability | Requirement |
|---|---|
| Core application (browse, keyword search, cited research briefs, workspace, projects) | Any modern browser with JavaScript |
| Intelligent search | Browser with WebAssembly and Web Workers; the embedding model (~33 MB) loads automatically on first Search use and is cached |
| IPA Research Assistant (browser-managed AI) | A browser that exposes the Prompt API **and** a genuinely functioning on-device model. If the model is downloadable, one **Enable AI Assistant** button starts it; unsupported/unavailable browsers get clear alternatives |
| Optional application-managed generation | Not implemented |

Qualification results: Chromium and the Chrome channel pass the core application
and browser tests. Intelligent search was qualified in Chromium. Firefox was not
executed. Compatibility and official device requirements are in
[docs/BROWSER_AI_COMPATIBILITY_MATRIX.md](docs/BROWSER_AI_COMPATIBILITY_MATRIX.md).

**Important:** the Prompt API can be exposed and report `downloadable` while no
on-device model is installed. In qualification, Playwright Chromium 160
reported `downloadable` and installed Chrome 158 headless reported `unavailable`.
The earlier Chromium runtime echoed its input with an explicit no-model message.
API presence, session creation and a non-empty response are **not** evidence of
inference. Echo output and unverifiable citations are withheld; live generative
inference is **not qualified**.

## Performance and evaluation

Ten developer-labelled public development queries:

| Metric | Result |
|---|---|
| Public documents | 42 |
| Indexed passages | 5,790 |
| Embedding dimensions | 384 |
| Browser/canonical mean cosine agreement | 0.9963 |
| Minimum cosine agreement | 0.9944 |
| Top-10 document overlap | 0.894 |
| Browser semantic Recall@10 | 1.0000 |
| Browser semantic MRR | 0.9500 |
| Browser semantic nDCG@10 | 0.9505 |
| Keyword Recall@10 / MRR / nDCG@10 | 0.9667 / 0.7083 / 0.7385 |
| Warm semantic query latency | 99.8 ms |
| Ten-query browser embedding batch | 223.4 ms |

These are development measurements on ten queries, not independently validated or held-out performance. Full methodology: [docs/EVALUATION.md](docs/EVALUATION.md).

## Privacy and security

- All computation happens in the visitor's browser.
- No external inference API is contacted; no question leaves the device.
- The export policy is fail-closed: only published, **unembargoed**, non-private, **open-access** documents with an explicit redistributable licence and a checksum are compiled. Embargoed deposits, unpublished and reviewer-only documents, access-restricted records, private collections, private-link tokens and the metadata of excluded documents never enter the bundle; the release validator rejects any that do.
- Private sharing links, reviewer access and access requests exist only in the full IPA Library application. They are deliberately not implemented in the static edition.
- Institutional sign-in (SAML 2.0, OpenID Connect), multi-factor authentication, groups and group permissions exist only in the full application. The static edition has no accounts and needs no sign-in; it contains only documents that were public to anonymous visitors when it was compiled. Its release validator rejects session, invitation and reset tokens, grant and membership records, identity-provider settings and MFA material.
- Each document page shows its compiled scholarly record (creators with ORCID, publisher, resource type, licence, versions, related publications) with BibTeX, RIS, CSL JSON, JSON-LD and Dublin Core downloads; DataCite XML appears only for records with a registered DOI. DOI registration and OAI-PMH harvesting are full-application services.
- Embedding provenance (model, revision, dimension, normalisation) is recorded in the bundle manifest.
- Workspace content is stored in the browser's `localStorage`; assistant conversations are held in memory only.
- Intelligent search downloads its embedding model from the Hugging Face CDN on first use of Search. Browser-managed AI downloads a model only after the explicit **Enable AI Assistant** action.
- External AI handoff is explicit in Workspace: nothing is sent until the researcher copies/exports context and pastes it into another provider.
- Release payloads are checksummed, and rollback bundles are kept outside the published tree.
- **Everything in a static publication bundle must be treated as publicly accessible.** Do not compile private material.

## Limitations

- Genuine browser-managed generative AI inference was not observed in the qualification browser and is not claimed; the activation experience, echo rejection, citation validation and alternatives are implemented and qualified.
- No optional application-managed generative model is implemented.
- Retrieval evaluation covers ten development queries only.
- Browser compatibility is incomplete (no Firefox execution; semantic search qualified only in Chromium).
- Original PDFs are not included by default; the full 160 MB public corpus exceeds unverified hosting limits.
- The compiled edition does not include server-side administration, ingestion or evaluation tooling.
- The public URL is not yet live.
- **A distributed static bundle cannot be recalled.** An embargo, restriction or withdrawal applied in IPA Library after compilation affects only bundles compiled afterwards; copies already downloaded remain in circulation.
- v0.3.0 is compiled from the real corpus as preserved in the owner's 11 December 2026 database and uploads backup (the live database volume was not reachable), plus the 14 repository-authored institutional fixtures. Every one of the 56 documents has exactly the same passages as v0.2.0; only the 14 fixtures received new record numbers. The v0.2.0 licence-label and CRLF-checksum defects are resolved: synthetic "demonstration" licences resolve only when the document's SHA-256 matches a repository seed script, and the compiler writes LF.

## Development and testing

```powershell
npm ci
npx tsc --noEmit
npm test                      # Vitest unit tests
npm run build
npm run e2e                   # Playwright smoke test (starts a nested-path server)
node scripts/package-release.mjs --version 0.1.1 --source-revision <ipa-library-sha>
```

Project structure:

```
src/
  App.tsx            routes and pages
  styles.css
  lib/               bundle reader, search, research, workspace, embeddings, browser AI, traces
  workers/           embedding worker
scripts/             nested-path server, release packaging and validation
e2e/                 Playwright smoke test
public/bundle/       compiled knowledge bundle
docs/                engineering and user documentation
```

Secret scanning runs in CI with Gitleaks.

## Documentation index

- [Quick start](docs/QUICKSTART.md)
- [Generating the demo from IPA Library](docs/GENERATING_THE_DEMO.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Browser AI runtime](docs/BROWSER_AI_RUNTIME.md)
- [Browser compatibility and capability matrix](docs/BROWSER_AI_COMPATIBILITY_MATRIX.md)
- [Browser AI qualification](docs/BROWSER_AI_QUALIFICATION.md)
- [Evaluation](docs/EVALUATION.md)
- [Release process](docs/RELEASE_PROCESS.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Compiled Intelligence Standard](docs/COMPILED_INTELLIGENCE_STANDARD.md)
- [Browser embedding qualification](docs/BROWSER_EMBEDDING_QUALIFICATION.md)
- [Publication checklist](docs/PUBLICATION_CHECKLIST.md)
- [Qualification 03R](docs/QUALIFICATION_03R.md)

## Licence and attribution

No software licence has been selected for this repository; do not assume one.
Third-party dependency licences and Government of Ireland document attribution
are recorded in [docs/ATTRIBUTION.md](docs/ATTRIBUTION.md) and displayed in the
application. Government of Ireland material is re-used under the PSI licence
(CC BY 4.0).

This is an independent demonstrator, not an official service of the Institute of
Public Administration.
