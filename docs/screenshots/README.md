# IPA Demo screenshots

## IPA Catalogue integration (IPA-LIVE-INTEGRATION-01)

Captured on 20 December 2026 from the production Demo build served under
`/demos/ipa-library/` with `IPA_API_PROXY_TARGET` bridging `/api` to the running
IPA Library backend (live public Koha catalogue `search.ipa.ie`, disposable
qualification database and local model; no API responses mocked):

| File | Workflow |
|---|---|
| `catalogue-live-search.png` | Live IPA Library catalogue search results with source label and publication actions |
| `catalogue-live-record.png` | Record 49640 availability holdings and retrieved public PDF in the Demo |
| `catalogue-live-ask-ai.png` | Ask AI answer over the live retrieved document with verified references and execution trace |

The static Demo requires the backend bridge for live IPA catalogue and Ask AI
modes; without it the UI explains the limitation and links to the public
catalogue. Digital Repository search works locally without AI or a backend.

## Earlier demonstration captures

- `v0.2.0-academic-publication.png`
- `v0.2.0-discovery.png`
- `v0.2.0-institutions.png`
