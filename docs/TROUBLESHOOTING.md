# Troubleshooting

## Missing compiled bundle

Symptom: "Could not load the compiled bundle" or a 404 for
`bundle/manifest.json`.

```powershell
Test-Path C:\Projects\ipa-demo\public\bundle\manifest.json
```

Fix: regenerate it (`docs/GENERATING_THE_DEMO.md`) or restore the committed bundle.

## Database unavailable during export

Symptom: `connection refused` when running `export_demo` or `compile_demo`.

```powershell
docker compose ps
docker exec ipa-library-postgres pg_isready -U ipa -d ipa
```

The host default is `localhost:5432`; the Docker stack publishes `5433`. Set:

```powershell
$env:DATABASE_URL = "postgresql+asyncpg://ipa:ipa@localhost:5433/ipa"
```

## Docker service unavailable

Symptom: `failed to connect to the docker API at npipe://...`.

Fix: start Docker Desktop and wait for the engine, then re-run.

## Embeddings missing

Symptom: semantic results are empty; bundle `embeddings.count` is less than the
passage count.

Fix: in IPA Library, run `python scripts/reindex_embeddings.py`, then re-export.

## Model download failure

Symptom: semantic search stays in `failed`, or the download never completes.

Causes: no Internet on first use, a blocked CDN, or a browser without WASM.

Diagnostics: open the browser developer tools network panel and look for
`huggingface.co` requests. Keyword search remains usable. Cached models work
offline.

## Browser inference unavailable

Symptom: "This browser does not expose a browser-managed language model API."

That is expected in most browsers. It is not an error condition; extractive
research remains available.

## WASM loading failure

Symptom: ONNX Runtime fails to instantiate.

Check that `.wasm` files are served as `application/wasm` and that the asset is
reachable at `assets/ort-wasm-*.wasm` under the deployment path.

## Prompt API stub or echo

Symptom: a prompt "succeeds" but the output repeats the input or says the
on-device model is unavailable.

This means the API exists without a functioning model. `classifyRuntimeOutput`
labels it `stub_or_echo_detected`. Do not treat it as generation.

## Incorrect nested-path configuration

Symptom: blank page or 404 assets under `/demos/ipa-library/`.

Fix: build with the default relative base (`base: "./"`), use hash routing, and
copy the **contents** of `dist/` into the target directory.

## Missing original PDFs

Symptom: "Not distributed in this compiled edition".

Originals are excluded unless the release profile includes them
(`export_demo --include-originals`) and hosting capacity is confirmed.

## Stale release manifest

Symptom: archive validation reports a missing asset or checksum mismatch.

Fix: re-run `node scripts/package-release.mjs` (it regenerates the manifest after the build). Never hand-edit the manifest.

## Dependency installation failure

Symptom: `npm ci` reports the lockfile is out of sync.

Fix: `npm install`, verify `npm ls esbuild` reports no invalid entries, commit `package-lock.json`.

## Browser AI session created but no output

The session may exist while generation fails. Check the capability panel state and the execution trace. No output is never interpreted as success.
