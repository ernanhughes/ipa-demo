# Release Process

Reproducible procedure for a compiled IPA Demo release. No step publishes automatically.

## 1. Export

Compile an authorised public bundle from IPA Library:

```powershell
cd C:\Projects\ipa-library\backend
$env:DATABASE_URL = "postgresql+asyncpg://ipa:ipa@localhost:5433/ipa"
python -m scripts.export_demo --output C:\Projects\ipa-demo\public\bundle
```

The previous bundle is moved to `ipa-demo\release\rollback\bundle.previous` -
never inside the published payload.

## 2. Validation

The exporter validates before promotion: schema, per-document policy, passage →
document traceability, embedding count and stride, checksums and sensitive
markers. A failed validation leaves the previous bundle untouched.

## 3. Compilation

```powershell
cd C:\Projects\ipa-demo
npm run build
```

Ordering rule: **no asset changes after the manifest is generated.**

## 4. Testing

```powershell
npm test
npm run e2e
```

## 5. Publication staging

```powershell
node scripts/serve-nested.mjs dist
```

Open `http://127.0.0.1:5299/demos/ipa-library/` and verify the workflow.

## 6. Manifest generation, checksums and archive

```powershell
node scripts/package-release.mjs --version 0.1.1 --source-revision <ipa-library-sha>
```

The script:

1. builds (unless `--skip-build`);
2. copies `dist/` with exclusions (`bundle.previous`, `*.previous`, `*.staging`,
   test artifacts, caches);
3. copies the final qualification record, attribution and deployment notes;
4. generates `RELEASE_MANIFEST.json` from the final files;
5. generates `SHA256SUMS.txt`;
6. creates `release/ipa-demo-v<version>.zip`;
7. extracts the archive and validates it independently.

Checksum coverage is explicit:

- `RELEASE_MANIFEST.json` covers every payload file except itself and
  `SHA256SUMS.txt`.
- `SHA256SUMS.txt` covers every payload file except itself, including the
  manifest.

## 7. Archive verification

`release/ipa-demo-v<version>-VALIDATION.json` records zip size, extracted size,
manifest file count, source/demo revisions and `validation.ok`.

Verify manually if required:

```powershell
Get-Content release\ipa-demo-v0.1.1\SHA256SUMS.txt -TotalCount 5
```

## 8. Release approval

A human approves the artifact. No unattended publication exists. The archive is
retained under `release/` (git-ignored).

## 9. Rollback

- The previous knowledge bundle is kept at `release/rollback/bundle.previous`.
- The previous deployed site directory is kept as `ipa-library.previous`.
- Restoring either requires no database state.

## 10. Never publish

Rollback bundles, staging directories, historical bundles, test artifacts, caches,
private data, credentials or restricted evaluation records.
