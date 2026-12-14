# Backlog

Deferred enhancements, not current work.

## IPA-DEMO-HISTORY-01 - Local Research and Navigation History ("Research Memory")

Status: proposed. Not implemented.

Purpose: let a researcher return to previously explored material, entirely on
their own device.

| Stage | Capability |
|---|---|
| 1 | Recently viewed documents |
| 2 | Search history |
| 3 | Resume reading at the previous page or passage |
| 4 | Recently explored research topics |
| 5 | Relationships between previously visited documents |
| 6 | Personal research context for local AI |
| 7 | Exportable and importable research memory |

Storage: `localStorage` initially; IndexedDB if the history grows. Everything
stays on the visitor's device, with controls to inspect and clear it. No
centralised user database.

Rationale: this extends the library from knowing its collection to knowing what
the individual researcher has already explored, without collecting personal data
on a server.

Acceptance (when commissioned): history persists locally, can be inspected and
cleared, survives reloads, and is never transmitted.
