# Compiled Intelligence Standard

A reusable architectural pattern for distributing AI applications as static websites. IPA Demo is the reference implementation. This document defines the pattern and separates what is implemented from what is a future objective.

## 1. Definition

**Compiled Intelligence**: a static web application combining precomputed knowledge, deterministic software and optional device-local learned inference, such that a visitor can use intelligent functionality without a backend service, a database or an external inference API.

## 2. The fourteen principles

| # | Principle | Meaning | Status in IPA Demo |
|---|---|---|---|
| 1 | Canonical source application | One authoritative system owns the knowledge | Implemented (IPA Library) |
| 2 | Knowledge compilation | Knowledge is transformed into a distributable form | Implemented (`export_demo`) |
| 3 | Publication authorisation | Fail-closed policy decides what may be distributed | Implemented (licence + state + privacy + checksum) |
| 4 | Versioned intelligence bundle | A self-describing contract identifies the payload | Implemented (`compiled-intelligence.bundle.v1`) |
| 5 | Precomputed intelligence | Embeddings, indexes and metadata are built ahead of time | Implemented (5,790 vectors) |
| 6 | Deterministic browser intelligence | Ranking, filters, citations and exports run as ordinary code | Implemented (BM25, exact cosine, RRF) |
| 7 | Application-managed inference | The application ships and runs its own model | Not implemented |
| 8 | Browser-managed inference | The browser's own model performs generation | Adapter implemented; live inference **not qualified** |
| 9 | Capability detection and graceful degradation | The app states what is available and remains useful | Implemented |
| 10 | Evidence and provenance | Every claim traces to source identity and hashes | Implemented for extractive output |
| 11 | Evaluation and observability | Measured results and execution traces | Partial (development evaluation; trace without generation events) |
| 12 | Static distribution | Ordinary static hosting | Implemented |
| 13 | Governed recompilation | Controlled rebuild and continuous improvement | Partial (manual governed pipeline) |
| 14 | Release admission and rollback | Validated artifacts, retained previous release | Implemented (manifest, checksums, rollback outside payload) |

## 3. Architecture

```mermaid
flowchart LR
  S[Canonical source application] --> C[Compiler]
  C --> V[Validation and policy]
  V --> B[Versioned bundle]
  B --> A[Browser application]
  A --> D[Deterministic intelligence]
  A --> L[Device-local learned intelligence]
  A --> H[Static host]
  H --> U[Visitor device]
```

## 4. Ownership boundary

The source application owns knowledge and authorisation; the compiled application owns the browser experience; the publisher owns presentation. Dependencies never point from source to compiled or from compiled to publisher internals. The boundary is the versioned bundle contract.

## 5. Intelligence allocation

Select the mechanism appropriate to the operation rather than expecting one model to do everything:

| Operation | Preferred mechanism |
|---|---|
| Knowledge discovery | Retrieval over compiled embeddings and text |
| Ranking | Deterministic scoring with measured comparison |
| Enumeration | Deterministic checks |
| Qualifier preservation | Deterministic parsing |
| Temporal validity | Deterministic metadata rules |
| Semantic stance | Specialist classifier where qualified; otherwise generative assessment with explicit uncertainty |
| Final conclusion | Governed decision policy; human adjudication for qualification |

## 6. Proposed nightly compilation lifecycle

```mermaid
flowchart LR
  O[Observe<br/>changes] --> C[Compile<br/>affected assets]
  C --> E[Evaluate<br/>regression + retrieval]
  E --> Q[Qualify<br/>compare with accepted]
  Q --> P[Publish<br/>after approval]
  P --> M[Monitor<br/>runtime evidence]
```

| Stage | Implemented? |
|---|---|
| Observe | No automatic change detection |
| Compile | Yes, manual pipeline |
| Evaluate | Yes (unit, browser, retrieval scripts) |
| Qualify | Partial (comparison against the previous release by a human) |
| Approve | Manual |
| Publish | Manual copy; no unattended publication |
| Monitor | Minimal local execution trace only |

Recursive self-improvement, automatic best-of-breed component selection and unattended nightly publication are **not** implemented.

## 6.1 What exists versus what is intended

| Mechanism | State |
|---|---|
| Static compiled application | Implemented |
| Browser semantic retrieval | Implemented and measured (10 development queries) |
| Stub-runtime detection | Implemented |
| Browser-managed generation | Not qualified |
| Specialist NLI in the compiled app | Not shipped |
| Nightly governed publication | Intended only |
| Shared framework extraction | Intended only |

## 7. Applying the pattern to a new application

1. Identify the canonical knowledge and its authorisation rules.
2. Define a versioned bundle contract with checksums and capability declarations.
3. Build the compiler with a fail-closed policy and staging validation.
4. Build the browser application against the bundle only.
5. Measure retrieval and inference separately.
6. Detect runtime capability honestly; never simulate inference.
7. Package, validate and retain the previous release.
8. Publish to static hosting after human approval.

Candidate applications: Writer (interactive technical books), AIRCE (regulatory demonstrator), Concept Compiler, ZeroModel, CHECK, Mission Control, Video Harness. Each would compile its own bundle; none is implemented.

## 8. Limits

Compiled Intelligence does not remove costs (storage, bandwidth, development, device resources), does not guarantee model availability on the visitor's device, and does not by itself provide semantic correctness. Measurements in IPA Demo are development results on a small labelled set.
