# Generating the Demo from IPA Library

The authoritative end-to-end guide: from the canonical IPA Library database to a
working IPA Demo distribution. Commands were verified across separate executions
in this project; they were not all re-executed in one continuous run, so each
step lists what it produced when it was last verified.

Working example paths:

- IPA Library: `C:\Projects\ipa-library`
- IPA Demo: `C:\Projects\ipa-demo`

## 1. Prerequisites

- Windows with PowerShell (commands use PowerShell syntax).
- Docker Desktop with the IPA Library Compose stack.
- Python 3.13 on the host with the backend requirements installed
  (`cd backend; pip install -r requirements.txt`).
- Node.js 20+ and npm.
- The public corpus already ingested (42 public documents, 5,790 passages,
  all embedded in the canonical database).

The knowledge bundle is produced from the database; it is not authored by hand.

## 2. Start IPA Library

```powershell
cd C:\Projects\ipa-library
docker compose up -d --build
docker compose ps
```

Expected: `ipa-library-postgres`, `ipa-library-backend`, `ipa-library-inference`
and `ipa-library-frontend` running; the backend is healthy. The API is at
`http://localhost:8000`, the UI at `http://localhost:5173`, PostgreSQL on host
port `5433`.

## 3. Prepare and confirm the public corpus

From the full application (librarian/admin):

- Documents must be **published** and in **non-private** collections.
- Each exported document must carry an explicit redistributable licence
  (the public corpus uses `CC BY 4.0 (Irish PSI licence)`).
- Passages must have embeddings (`reindex_embeddings.py` if any are missing).

Quick database check:

```powershell
docker exec ipa-library-postgres psql -U ipa -d ipa -c "select count(*), count(license) from documents where state='published';"
```

Expected: 42 rows, 42 with a licence.

## 4. Compile, validate, build and test in one command

```powershell
cd C:\Projects\ipa-library\backend
$env:DATABASE_URL = "postgresql+asyncpg://ipa:ipa@localhost:5433/ipa"
python -m scripts.compile_demo --demo-root C:\Projects\ipa-demo
```

What it does, in order:

1. Exports the authorised public bundle to `ipa-demo/public/bundle` (staging,
   validation, then promotion; the previous bundle goes to
   `ipa-demo/release/rollback/bundle.previous`).
2. Validates the bundle (schema, policy, passage→document traceability,
   embedding count and stride, checksums, sensitive markers).
3. Runs `npm run build` in IPA Demo.
4. Runs `npm test` and `npx playwright test`.
5. Inspects `dist/` for forbidden markers and private documents.
6. Writes `ipa-demo/release/RELEASE_MANIFEST.json`.

Expected tail: `"ok": true`.

## 5. Export only (manual control)

```powershell
cd C:\Projects\ipa-library\backend
$env:DATABASE_URL = "postgresql+asyncpg://ipa:ipa@localhost:5433/ipa"
python -m scripts.export_demo --output C:\Projects\ipa-demo\public\bundle
```

Expected summary: 42 documents, 5,790 passages, 5,790 embeddings, dimension 384,
`"validation": {"ok": true}`.

Docker equivalent (no host Python required):

```powershell
docker exec ipa-library-backend python -m scripts.export_demo --output /tmp/bundle
docker cp ipa-library-backend:/tmp/bundle C:\Projects\ipa-demo\public\bundle
```

## 6. Validate the bundle independently

The bundle is validated during export. To inspect the manifest:

```powershell
Get-Content C:\Projects\ipa-demo\public\bundle\manifest.json -Raw | ConvertFrom-Json |
  Select-Object schema, bundle_version, corpus_fingerprint,
    @{n='documents';e={$_.documents.Count}},
    @{n='passages';e={$_.passage_manifest.count}},
    @{n='embeddings';e={$_.embeddings.count}}
```

## 7. Build and test IPA Demo

```powershell
cd C:\Projects\ipa-demo
npm ci
npm test
npm run build
npm run e2e
```

Expected: 27 unit tests pass; the Playwright smoke test passes against
`/demos/ipa-library/`.

## 8. Package the release

```powershell
cd C:\Projects\ipa-demo
node scripts/package-release.mjs --version 0.1.1 --source-revision <ipa-library-sha>
```

Expected: `"passed": true`, a `release/ipa-demo-v0.1.1.zip` (~17 MB compressed,
~44 MB extracted) and `release/ipa-demo-v0.1.1-VALIDATION.json`.

## Common failure conditions

| Failure | Meaning | Action |
|---|---|---|
| `connection refused` to PostgreSQL | Stack not running | `docker compose up -d` in IPA Library |
| `Document not exported: license_not_redistributable` | Missing or non-open licence | Confirm the document's licence before export |
| `bundle validation failed` | Partial/stale payload, private document or checksum problem | Inspect `excluded` and errors; never bypass the check |
| `Embedding file size does not match the dimension` | Corrupt or mixed embedding models | Re-embed the public corpus |
| Playwright cannot start the web server | Port 5299 busy | Stop the other process |
| `npm ci` fails in CI | Lockfile out of sync | `npm install` and commit the lockfile |
