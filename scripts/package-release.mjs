/**
 * Package a validated IPA Demo release archive.
 *
 * Order is enforced: build -> final documentation -> exclusions -> manifest ->
 * checksum inventory -> archive -> independent validation of the archive.
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import {
  PAYLOAD_EXCLUSIONS,
  buildManifest,
  isExcluded,
  validateReleaseDir,
  writeManifest,
} from "./release-manifest.mjs";

const args = process.argv.slice(2);
const option = (name, fallback = null) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const flag = (name) => args.includes(`--${name}`);

const version = option("version");
const sourceRevision = option("source-revision", "unknown");
if (!version) {
  console.error("usage: node scripts/package-release.mjs --version 0.1.1 --source-revision <sha> [--skip-build]");
  process.exit(2);
}

const root = path.resolve(import.meta.dirname, "..");
const name = `ipa-demo-v${version}`;
const releaseRoot = path.join(root, "release");
const payload = path.join(releaseRoot, name);
const zipPath = path.join(releaseRoot, `${name}.zip`);

if (!flag("skip-build")) {
  execSync("npm run build", { cwd: root, stdio: "inherit" });
}

fs.rmSync(payload, { recursive: true, force: true });
fs.mkdirSync(payload, { recursive: true });

const copyTree = (source, target) => {
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const relative = path.relative(root, from).split(path.sep).join("/");
    if (isExcluded(relative, PAYLOAD_EXCLUSIONS)) continue;
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copyTree(from, to);
    } else if (entry.isFile()) {
      fs.copyFileSync(from, to);
    }
  }
};

copyTree(path.join(root, "dist"), payload);

// Final documentation is copied before the manifest is generated.
// Always package the latest qualification record, never a hardcoded older one.
const qualification = fs
  .readdirSync(path.join(root, "docs"))
  .filter((name) => /^QUALIFICATION_\d+\.md$/.test(name))
  .sort((a, b) => Number(b.match(/(\d+)/)[1]) - Number(a.match(/(\d+)/)[1]))[0];
if (!qualification) throw new Error("no qualification record found");
fs.copyFileSync(path.join(root, "docs", qualification), path.join(payload, "QUALIFICATION.md"));
fs.copyFileSync(path.join(root, "docs", "ATTRIBUTION.md"), path.join(payload, "ATTRIBUTION.md"));
fs.copyFileSync(path.join(root, "docs", "README-DEPLOY.md"), path.join(payload, "README-DEPLOY.md"));

const demoRevision = execSync("git rev-parse HEAD", { cwd: root, encoding: "utf8" }).trim();
const demoDirty = execSync("git status --porcelain", { cwd: root, encoding: "utf8" }).trim().length > 0;

const manifest = buildManifest({
  payloadDir: payload,
  version,
  sourceRevision,
  demoRevision,
  demoDirty,
});
writeManifest(payload, manifest);

fs.rmSync(zipPath, { force: true });
if (process.platform === "win32") {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${payload}\\*' -DestinationPath '${zipPath}'"`,
    { stdio: "inherit" },
  );
} else {
  execSync(`cd "${payload}" && zip -qr "${zipPath}" .`, { shell: "/bin/bash", stdio: "inherit" });
}

// Independent validation of the actual archive, not the source directory.
const extract = path.join(releaseRoot, ".validate", name);
fs.rmSync(path.join(releaseRoot, ".validate"), { recursive: true, force: true });

fs.mkdirSync(extract, { recursive: true });
if (process.platform === "win32") {
  // tar.exe (libarchive) extracts zip reliably on Windows.
  execSync(`tar -xf "${zipPath}" -C "${extract}"`, { stdio: "inherit" });
} else {
  execSync(`unzip -q "${zipPath}" -d "${extract}"`, { stdio: "inherit" });
}
const validation = validateReleaseDir(extract, {
  version,
  qualificationFigures: ["0.9963", "0.9944", "0.894", "0.9505"],
});
const report = {
  recordedAt: new Date().toISOString(),
  version,
  zipPath,
  zipBytes: fs.statSync(zipPath).size,
  extractedBytes: manifest.payload.bytes,
  manifestFiles: manifest.files.length,
  sourceRevision,
  demoRevision,
  demoDirty,
  validation,
  passed: validation.ok,
};
fs.writeFileSync(
  path.join(releaseRoot, `${name}-VALIDATION.json`),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report, null, 2));
if (!validation.ok) process.exit(1);
