/**
 * Release payload collection, manifest generation and archive validation.
 *
 * Ordering rule: assets and documentation are final before any manifest is
 * generated. The release manifest never describes a different build than the
 * one distributed.
 *
 * Checksum coverage:
 *   - RELEASE_MANIFEST.json lists every payload file except itself and
 *     SHA256SUMS.txt.
 *   - SHA256SUMS.txt lists every payload file except itself, including the
 *     release manifest.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** Identity and access-control material that must never appear in a public release. */
export const IDENTITY_MARKERS = ["ipat_", "ipai_", "ipar_", "token_digest", "grantee_", "secret_env", "client_secret",
  "otpauth://", "recovery_code", '"auth_method"', '"mfa_', "group_members", "identity_provider"];

export const PAYLOAD_EXCLUSIONS = [
  "bundle.previous",
  "bundle.staging",
  "*.previous",
  "*.staging",
  "node_modules",
  "test-results",
  "playwright-report",
  ".vite",
  "coverage",
  "release",
  ".cache",
];

// Institutional analytics (COMPLETION-05) are operational data. Event rows,
// keyed pseudonyms and dedupe keys must never appear in a public payload.
export const ANALYTICS_MARKERS = [
  "analytics_events",
  "actor_hash",
  "session_hash",
  "dedupe_key",
  "event_date",
];

// Deposit review and notification data (COMPLETION-06) is private workflow data.
export const REVIEW_MARKERS = [
  "deposit_submissions",
  "review_comments",
  "submission_events",
  "notification_preferences",
  "notification_deliveries",
  "assigned_reviewer_id",
  "rights_declaration",
];

const MANIFEST_NAME = "RELEASE_MANIFEST.json";
const SUMS_NAME = "SHA256SUMS.txt";

function matches(pattern, segment) {
  if (pattern.startsWith("*.")) return segment.endsWith(pattern.slice(1));
  return segment === pattern;
}

export function isExcluded(relativePath, exclusions = PAYLOAD_EXCLUSIONS) {
  const segments = relativePath.split("/");
  return segments.some((segment) => exclusions.some((pattern) => matches(pattern, segment)));
}

export function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

export function collectPayload(root, exclusions = PAYLOAD_EXCLUSIONS) {
  const files = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      const relative = path.relative(root, full).split(path.sep).join("/");
      if (isExcluded(relative, exclusions)) continue;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        files.push({ path: relative, size: fs.statSync(full).size, sha256: sha256File(full) });
      }
    }
  };
  walk(root);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function buildManifest({
  payloadDir,
  version,
  sourceRevision,
  demoRevision,
  demoDirty,
  exclusions = PAYLOAD_EXCLUSIONS,
}) {
  const files = collectPayload(payloadDir, exclusions);
  const bundleManifest = JSON.parse(
    fs.readFileSync(path.join(payloadDir, "bundle", "manifest.json"), "utf8"),
  );
  return {
    schema: "ipa.demo-release.v1",
    version,
    generatedAt: new Date().toISOString(),
    sourceApplicationRevision: sourceRevision,
    demoApplicationRevision: demoRevision,
    demoWorkingTreeDirty: Boolean(demoDirty),
    generator: "scripts/release-manifest.mjs",
    coverage: {
      manifest: "every payload file except RELEASE_MANIFEST.json and SHA256SUMS.txt",
      sums: "every payload file except SHA256SUMS.txt (includes the release manifest)",
    },
    exclusions,
    payload: {
      files: files.length,
      bytes: files.reduce((total, item) => total + item.size, 0),
    },
    knowledge: {
      documents: bundleManifest.documents.length,
      passages: bundleManifest.passage_manifest.count,
      embeddings: bundleManifest.embeddings.count,
      embeddingDimension: bundleManifest.embeddings.dimension,
      corpusFingerprint: bundleManifest.corpus_fingerprint,
    },
    files,
  };
}

export function writeManifest(payloadDir, manifest) {
  fs.writeFileSync(
    path.join(payloadDir, MANIFEST_NAME),
    JSON.stringify(manifest, null, 2),
  );
  const files = collectPayload(payloadDir).filter((item) => item.path !== SUMS_NAME);
  const lines = files.map((item) => `${item.sha256}  ${item.path}`);
  fs.writeFileSync(path.join(payloadDir, SUMS_NAME), lines.join("\n") + "\n");
}

export function validateReleaseDir(payloadDir, expected = {}) {
  const errors = [];
  const manifestPath = path.join(payloadDir, MANIFEST_NAME);
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, errors: ["RELEASE_MANIFEST.json missing"], checked: 0 };
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  let checked = 0;
  for (const item of manifest.files ?? []) {
    const full = path.join(payloadDir, item.path);
    if (!fs.existsSync(full)) {
      errors.push(`manifest references a missing file: ${item.path}`);
      continue;
    }
    const digest = sha256File(full);
    checked += 1;
    if (digest !== item.sha256) errors.push(`checksum mismatch: ${item.path}`);
  }
  const actual = collectPayload(payloadDir).filter(
    (item) => ![MANIFEST_NAME, SUMS_NAME].includes(item.path),
  );
  const listed = new Set((manifest.files ?? []).map((item) => item.path));
  for (const item of actual) {
    if (!listed.has(item.path)) errors.push(`unlisted payload file: ${item.path}`);
  }
  for (const forbidden of ["bundle.previous", "bundle.staging"]) {
    if (fs.existsSync(path.join(payloadDir, forbidden))) {
      errors.push(`forbidden directory present: ${forbidden}`);
    }
  }
  const sums = fs.readFileSync(path.join(payloadDir, SUMS_NAME), "utf8").split("\n").filter(Boolean);
  for (const line of sums) {
    const [digest, ...rest] = line.split("  ");
    const rel = rest.join("  ");
    const full = path.join(payloadDir, rel);
    if (!fs.existsSync(full)) errors.push(`sums references a missing file: ${rel}`);
    else if (sha256File(full) !== digest) errors.push(`sums checksum mismatch: ${rel}`);
  }
  if (sums.length !== actual.length + 1) {
    errors.push(`checksum inventory has ${sums.length} entries, expected ${actual.length + 1}`);
  }
  const bundleManifestPath = path.join(payloadDir, "bundle", "manifest.json");
  if (!fs.existsSync(bundleManifestPath)) {
    errors.push("bundle manifest missing");
  } else {
    const bundleManifest = JSON.parse(fs.readFileSync(bundleManifestPath, "utf8"));
    const knowledge = manifest.knowledge ?? {};
    if (expected.documents != null && bundleManifest.documents.length !== expected.documents) {
      errors.push(`document count ${bundleManifest.documents.length} != ${expected.documents}`);
    }
    if (knowledge.passages !== bundleManifest.passage_manifest.count) {
      errors.push("release manifest passage count disagrees with the bundle");
    }
    if (knowledge.embeddings !== bundleManifest.embeddings.count) {
      errors.push("release manifest embedding count disagrees with the bundle");
    }
    if (knowledge.embeddingDimension !== bundleManifest.embeddings.dimension) {
      errors.push("release manifest embedding dimension disagrees with the bundle");
    }
    if (bundleManifest.documents.some((doc) => doc.private)) {
      errors.push("bundle contains a private document");
    }
    // Controlled publication boundary (IPA-COMPLETION-02): only openly public,
    // unembargoed documents may be redistributed in the static edition.
    for (const doc of bundleManifest.documents) {
      if (doc.embargoed) errors.push(`bundle contains embargoed document ${doc.id}`);
      if ((doc.access_level ?? "open") !== "open") {
        errors.push(`bundle contains access-restricted document ${doc.id}`);
      }
      if ((doc.state ?? "published") !== "published") {
        errors.push(`bundle contains unpublished document ${doc.id}`);
      }
    }
    const recordsFile = path.join(payloadDir, "bundle", "library", "records.json");
    if (fs.existsSync(recordsFile)) {
      const exported = new Set(bundleManifest.documents.map((doc) => Number(doc.id)));
      const records = JSON.parse(fs.readFileSync(recordsFile, "utf8"));
      for (const [key, entry] of Object.entries(records)) {
        const record = entry.record ?? {};
        if (!exported.has(Number(key))) errors.push(`scholarly record ${key} describes an unexported document`);
        const linked = [...(record.versions ?? []), ...(record.related_documents ?? [])].map((item) => Number(item.document_id));
        if (linked.some((id) => !exported.has(id))) errors.push(`scholarly record ${key} links to unexported documents`);
        if ("identifiers" in record) errors.push(`scholarly record ${key} carries internal identifier records`);
      }
    }
    for (const decision of bundleManifest.export_policy?.decisions ?? []) {
      if (!decision.allowed && ("title" in decision || "license" in decision || "description" in decision)) {
        errors.push(`export policy exposes metadata of excluded document ${decision.document_id}`);
      }
    }
  }
  if (expected.version && manifest.version !== expected.version) {
    errors.push(`release version ${manifest.version} != ${expected.version}`);
  }
  const indexHtml = path.join(payloadDir, "index.html");
  if (!fs.existsSync(indexHtml)) {
    errors.push("index.html missing");
  } else {
    const html = fs.readFileSync(indexHtml, "utf8");
    for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const ref = match[1];
      if (ref.startsWith("http") || ref.startsWith("#") || ref.startsWith("data:")) continue;
      const target = path.join(payloadDir, ref.replace(/^\.\//, ""));
      if (!fs.existsSync(target)) errors.push(`index.html references a missing asset: ${ref}`);
    }
  }
  if (expected.qualificationFigures) {
    const qualificationPath = path.join(payloadDir, "QUALIFICATION.md");
    if (!fs.existsSync(qualificationPath)) {
      errors.push("QUALIFICATION.md missing");
    } else {
      const text = fs.readFileSync(qualificationPath, "utf8");
      for (const figure of expected.qualificationFigures) {
        if (!text.includes(figure)) errors.push(`qualification missing figure: ${figure}`);
      }
    }
  }
  for (const notice of ["ATTRIBUTION.md", "README-DEPLOY.md"]) {
    if (!fs.existsSync(path.join(payloadDir, notice))) errors.push(`${notice} missing`);
  }
  for (const item of collectPayload(payloadDir)) {
    if (![".js", ".html", ".json", ".css", ".md", ".txt"].includes(path.extname(item.path))) continue;
    const text = fs.readFileSync(path.join(payloadDir, item.path), "utf8");
    // "ipas_" is the IPA Library private-link token prefix: links are never part of the static edition.
    // "10.5072/" is the non-resolving test prefix of simulated DOIs: never part of a public edition.
    // IPA-COMPLETION-04: the public edition never carries accounts, sessions, account tokens,
    // group memberships, grants, identity-provider settings or MFA material.
    for (const marker of ["localhost:8000", "127.0.0.1:8000", "C:\\Projects", "C:/Projects", "ipas_", "10.5072/",
                          ...IDENTITY_MARKERS]) {
      if (text.includes(marker)) errors.push(`forbidden marker ${marker} in ${item.path}`);
    }
    for (const marker of ["review_events", "review_comment", "review_thread", "notification_outbox",
                          "notification_preferences", "submission_history", "rights_confirmed", "changes_requested"]) {
      if (text.toLowerCase().includes(marker)) errors.push(`private workflow marker ${marker} in ${item.path}`);
    }
    if (path.extname(item.path) === ".json") {
      for (const marker of ANALYTICS_MARKERS) {
        if (text.includes(marker)) errors.push(`analytics marker ${marker} in ${item.path}`);
      }
      for (const marker of REVIEW_MARKERS) {
        if (text.includes(marker)) errors.push(`review workflow marker ${marker} in ${item.path}`);
      }
    }
    if (/(api[_-]?key|secret[_-]?key|access[_-]?token|password)\s*[:=]\s*["'][A-Za-z0-9_\-]{12,}["']/i.test(text)) {
      errors.push(`credential-looking assignment in ${item.path}`);
    }
  }
  return { ok: errors.length === 0, errors, checked, manifestVersion: manifest.version };
}
