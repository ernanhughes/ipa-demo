# Publication Checklist

Status: **NOT PUBLISHED**. The AI Bus repository is not available in this
environment, so no website change was made.

## Preconditions

- [ ] IPA Demo release manifest generated and inspected (`release/RELEASE_MANIFEST.json`).
- [ ] Publication integrity: no forbidden markers, no private documents (passes).
- [ ] Controlled-publication boundary: no embargoed, unpublished or access-restricted documents, no `ipas_` private-link tokens, and no titles/licences of excluded documents in `export_policy` (enforced by `validateReleaseDir`).
- [ ] Bundle compiled from IPA Library at or after the IPA-COMPLETION-02 merge (LF output; checksums verify on Linux and Windows).
- [ ] Bundle contains only authorised public documents (42; validated).
- [ ] Browser smoke test passes under a nested path.
- [ ] Attribution and licences displayed in the application.
- [ ] Known limitations published with the product page.

## Target layout

```
aibussin.com/
├── content/products/ipa-library/
│   ├── _index.md
│   ├── architecture.md
│   └── documentation.md
└── static/demos/ipa-library/
    ├── index.html
    ├── assets/
    └── bundle/
```

## Copy instructions (when the website repository is available)

```powershell
# 1. Build the release
cd C:\Projects\ipa-demo
npm run build

# 2. Copy the static application
$target = "<aibussin.com>\static\demos\ipa-library"
if (Test-Path $target) { Move-Item $target "$target.previous" }
Copy-Item dist $target -Recurse

# 3. Copy the prepared product content
Copy-Item docs\aibus-publication\content\* "<aibussin.com>\content\products\ipa-library\" -Recurse

# 4. Verify locally, then publish through the website's normal process
```

## Rollback

Restore `static/demos/ipa-library.previous` by renaming.

## Explicitly not done

- No hosting provisioned.
- No DNS or website change.
- No demonstration video.
- No claim that the demo is live.
