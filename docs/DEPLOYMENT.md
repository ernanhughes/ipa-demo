# Deployment

The compiled application is a plain static directory. It requires no backend,
database or inference server.

## 1. Build

```powershell
cd C:\Projects\ipa-demo
npm install
npm run build
```

`dist/` contains `index.html`, hashed assets, the ONNX WASM runtime, and
`bundle/` (the compiled knowledge). Serve or copy the **contents** of `dist/`.

## 2. Local static server

```powershell
node scripts/serve-nested.mjs dist
# http://127.0.0.1:5299/demos/ipa-library/
```

This deliberately serves under a nested path. A plain server also works:

```powershell
python -m http.server 5301 --directory dist
```

The application uses relative asset URLs (`base: "./"`) and hash routing, so it
works at any depth without server-side rewrites.

## 3. Nested URL path support

The intended public path is `https://aibussin.com/demos/ipa-library/`.
Requirements:

- All assets are referenced relatively.
- No absolute `/api` or `localhost` references exist in the build (validated by
  the release integrity check).
- Routing uses `#/...` fragments, so no `404` fallback rule is needed.

## 4. MIME requirements

| Asset | Required Content-Type |
|---|---|
| `.js` | `text/javascript` |
| `.wasm` | `application/wasm` |
| `.json` | `application/json` |
| `.f32` | `application/octet-stream` |
| `.onnx` | `application/octet-stream` |

An incorrect WASM MIME type prevents ONNX Runtime from instantiating.

## 5. HTTPS

Model download and WebAssembly work on `localhost` without HTTPS. For a public
host, use HTTPS: browser-managed AI and several storage APIs require a secure
context.

## 6. Model acquisition and caching

The embedding model (~33 MB, `Xenova/bge-small-en-v1.5`) is **not** in `dist/`.
It is downloaded from the Hugging Face CDN only after the visitor clicks
**Enable semantic search**, then cached by the browser. After the first download
the application works offline; keyword search works with no download at all.

## 7. AI Bus / Hugo publication example

Target layout:

```
aibussin.com/
├── content/products/ipa-library/_index.md
└── static/demos/ipa-library/
    ├── index.html
    ├── assets/
    └── bundle/
```

Copy commands (run only when deploying; this repository has no local AI Bus
checkout):

```powershell
# 1. Build a validated release
cd C:\Projects\ipa-demo
npm run build

# 2. Copy the static application (never the rollback or staging directories)
$target = "<path-to-aibussin.com>\static\demos\ipa-library"
if (Test-Path $target) { Move-Item $target "$target.previous" }
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item dist\* $target -Recurse

# 3. Copy the Hugo product page
Copy-Item publication\content\products\ipa-library\* "<path-to-aibussin.com>\content\products\ipa-library\" -Recurse
```

Then link the demo from the main page:

```markdown
[Launch Live AI Demo](/demos/ipa-library/)
```

## 8. Release archives

Versioned archives (`ipa-demo-v0.1.1.zip`) are produced by
`node scripts/package-release.mjs`. They are retained locally under `release/`
and are intentionally not committed. See [RELEASE_PROCESS.md](RELEASE_PROCESS.md).

## 9. Deployment verification

```powershell
$base = "http://127.0.0.1:5299/demos/ipa-library/"
(Invoke-WebRequest $base).StatusCode                       # 200
(Invoke-RestMethod ($base + "bundle/manifest.json")).schema # compiled-intelligence.bundle.v1
```

Then open the URL in a browser and run the smoke workflow.

## 10. Rollback

Keep the previous release directory (`ipa-library.previous`). To roll back:

```powershell
Remove-Item <target>
Rename-Item <target.previous> <target>
```

No database state is involved.
