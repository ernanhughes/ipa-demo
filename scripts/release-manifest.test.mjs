import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildManifest,
  collectPayload,
  isExcluded,
  validateReleaseDir,
  writeManifest,
} from "../scripts/release-manifest.mjs";

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "ipa-release-"));
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function payloadFixture() {
  const dir = tempDir();
  write(
    path.join(dir, "bundle", "manifest.json"),
    JSON.stringify({
      documents: [{ id: 1, private: false }],
      passage_manifest: { count: 2 },
      embeddings: { count: 2, dimension: 3 },
      corpus_fingerprint: "fingerprint",
    }),
  );
  write(path.join(dir, "bundle", "library", "passages.json"), "[]");
  write(path.join(dir, "index.html"), '<script src="./assets/app.js"></script>');
  write(path.join(dir, "assets", "app.js"), "console.log('app')");
  write(path.join(dir, "QUALIFICATION.md"), "cosine 0.9963 min 0.9944 overlap 0.894 ndcg 0.9505");
  write(path.join(dir, "ATTRIBUTION.md"), "attribution");
  write(path.join(dir, "README-DEPLOY.md"), "deploy");
  return dir;
}

describe("release payload exclusions", () => {
  it("excludes rollback and staging directories", () => {
    expect(isExcluded("bundle/manifest.json")).toBe(false);
    expect(isExcluded("bundle.previous/manifest.json")).toBe(true);
    expect(isExcluded("bundle.staging/manifest.json")).toBe(true);
    expect(isExcluded("cache.previous/x.json")).toBe(true);
    expect(isExcluded("test-results/.last-run.json")).toBe(true);
  });

  it("a withdrawn document in a rollback bundle cannot enter the payload", () => {
    const dir = payloadFixture();
    write(
      path.join(dir, "bundle.previous", "library", "documents.json"),
      JSON.stringify([{ id: 999, title: "Withdrawn document", private: false }]),
    );
    const collected = collectPayload(dir);
    expect(collected.some((item) => item.path.includes("bundle.previous"))).toBe(false);
    const contents = collected
      .filter((item) => item.path.endsWith(".json"))
      .map((item) => fs.readFileSync(path.join(dir, item.path), "utf8"))
      .join("");
    expect(contents.includes("Withdrawn document")).toBe(false);
    expect(contents.includes("999")).toBe(false);
  });
});

describe("release manifest and archive validation", () => {
  it("builds a manifest covering every final payload file", () => {
    const dir = payloadFixture();
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src-sha",
      demoRevision: "demo-sha",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    const written = JSON.parse(
      fs.readFileSync(path.join(dir, "RELEASE_MANIFEST.json"), "utf8"),
    );
    expect(written.version).toBe("0.1.1");
    expect(written.sourceApplicationRevision).toBe("src-sha");
    expect(written.files.some((item) => item.path === "RELEASE_MANIFEST.json")).toBe(false);
    expect(written.files.some((item) => item.path === "SHA256SUMS.txt")).toBe(false);
    expect(written.files.some((item) => item.path === "assets/app.js")).toBe(true);
    const sums = fs.readFileSync(path.join(dir, "SHA256SUMS.txt"), "utf8");
    expect(sums).toContain("RELEASE_MANIFEST.json");
    expect(sums).not.toContain("SHA256SUMS.txt");
    const validation = validateReleaseDir(dir, {
      version: "0.1.1",
      documents: 1,
      qualificationFigures: ["0.9963", "0.9944", "0.894", "0.9505"],
    });
    expect(validation.ok).toBe(true);
    expect(validation.checked).toBe(manifest.files.length);
  });

  it("detects a manifest describing an earlier build", () => {
    const dir = payloadFixture();
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src",
      demoRevision: "demo",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    // A later build changes the asset but the manifest is not regenerated.
    write(path.join(dir, "assets", "app.js"), "console.log('app rebuilt')");
    const validation = validateReleaseDir(dir, { version: "0.1.1", documents: 1 });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes("checksum mismatch"))).toBe(true);
  });

  it("detects an unlisted extra file", () => {
    const dir = payloadFixture();
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src",
      demoRevision: "demo",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    write(path.join(dir, "assets", "extra.js"), "// sneaked in");
    const validation = validateReleaseDir(dir, { version: "0.1.1", documents: 1 });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes("unlisted payload file"))).toBe(true);
  });

  it("detects a residual rollback directory even if unlisted", () => {
    const dir = payloadFixture();
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src",
      demoRevision: "demo",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    write(path.join(dir, "bundle.previous", "manifest.json"), "{}");
    const validation = validateReleaseDir(dir, { version: "0.1.1", documents: 1 });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes("forbidden directory"))).toBe(true);
  });

  it("detects stale qualification documentation", () => {
    const dir = payloadFixture();
    write(path.join(dir, "QUALIFICATION.md"), "Embedding compatibility: NOT RUN.");
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src",
      demoRevision: "demo",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    const validation = validateReleaseDir(dir, {
      version: "0.1.1",
      documents: 1,
      qualificationFigures: ["0.9963"],
    });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes("qualification missing figure"))).toBe(true);
  });

  it("accepts the controlled-publication fields of an openly public document", () => {
    const dir = payloadFixture();
    const bundle = path.join(dir, "bundle", "manifest.json");
    const data = JSON.parse(fs.readFileSync(bundle, "utf8"));
    data.documents = [{ id: 1, private: false, state: "published", access_level: "open", embargoed: false }];
    data.export_policy = { decisions: [{ document_id: 1, title: "Public", allowed: true }, { document_id: 2, allowed: false, reason: "embargoed" }] };
    write(bundle, JSON.stringify(data));
    writeManifest(dir, buildManifest({ payloadDir: dir, version: "0.1.1", sourceRevision: "src", demoRevision: "demo", demoDirty: false }));
    expect(validateReleaseDir(dir, { version: "0.1.1", documents: 1 }).errors).toEqual([]);
  });

  it.each([
    [{ id: 1, private: false, embargoed: true }, "embargoed document"],
    [{ id: 1, private: false, access_level: "restricted" }, "access-restricted document"],
    [{ id: 1, private: false, state: "approved" }, "unpublished document"],
  ])("rejects a bundle document outside the public redistribution boundary (%#)", (document, message) => {
    const dir = payloadFixture();
    const bundle = path.join(dir, "bundle", "manifest.json");
    const data = JSON.parse(fs.readFileSync(bundle, "utf8"));
    data.documents = [document];
    write(bundle, JSON.stringify(data));
    writeManifest(dir, buildManifest({ payloadDir: dir, version: "0.1.1", sourceRevision: "src", demoRevision: "demo", demoDirty: false }));
    const validation = validateReleaseDir(dir, { version: "0.1.1", documents: 1 });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes(message))).toBe(true);
  });

  it("rejects excluded-document metadata and private-link tokens", () => {
    const dir = payloadFixture();
    const bundle = path.join(dir, "bundle", "manifest.json");
    const data = JSON.parse(fs.readFileSync(bundle, "utf8"));
    data.export_policy = { decisions: [{ document_id: 7, title: "Confidential draft", allowed: false, reason: "embargoed" }] };
    write(bundle, JSON.stringify(data));
    write(path.join(dir, "assets", "leak.json"), JSON.stringify({ link: "/shared#t=ipas_abcdefghijklmnop" }));
    writeManifest(dir, buildManifest({ payloadDir: dir, version: "0.1.1", sourceRevision: "src", demoRevision: "demo", demoDirty: false }));
    const errors = validateReleaseDir(dir, { version: "0.1.1", documents: 1 }).errors;
    expect(errors.some((error) => error.includes("exposes metadata of excluded document 7"))).toBe(true);
    expect(errors.some((error) => error.includes("forbidden marker ipas_"))).toBe(true);
  });

  it("rejects scholarly records that link outside the bundle or contain simulated DOIs", () => {
    const dir = payloadFixture();
    const bundle = path.join(dir, "bundle", "manifest.json");
    const data = JSON.parse(fs.readFileSync(bundle, "utf8"));
    data.documents = [{ id: 1, private: false, state: "published" }];
    write(bundle, JSON.stringify(data));
    write(path.join(dir, "bundle", "library", "records.json"), JSON.stringify({
      1: { record: { versions: [{ document_id: 1 }, { document_id: 9 }], related_documents: [], doi: "10.5072/ipa.1" }, exports: {} },
      5: { record: { versions: [], related_documents: [], identifiers: [] }, exports: {} },
    }));
    writeManifest(dir, buildManifest({ payloadDir: dir, version: "0.1.1", sourceRevision: "src", demoRevision: "demo", demoDirty: false }));
    const errors = validateReleaseDir(dir, { version: "0.1.1", documents: 1 }).errors;
    expect(errors.some((e) => e.includes("scholarly record 1 links to unexported documents"))).toBe(true);
    expect(errors.some((e) => e.includes("scholarly record 5 describes an unexported document"))).toBe(true);
    expect(errors.some((e) => e.includes("internal identifier records"))).toBe(true);
    expect(errors.some((e) => e.includes("forbidden marker 10.5072/"))).toBe(true);
  });

  it("rejects identity and access-control data (COMPLETION-04)", () => {
    const dir = payloadFixture();
    write(path.join(dir, "bundle", "library", "leak.json"), JSON.stringify({
      session: "ipat_abc", grantee_group_id: 3, secret_env: "X", auth_method: "oidc:x" }));
    writeManifest(dir, buildManifest({ payloadDir: dir, version: "0.1.1", sourceRevision: "src", demoRevision: "demo", demoDirty: false }));
    const errors = validateReleaseDir(dir, { version: "0.1.1", documents: 1 }).errors;
    for (const marker of ["ipat_", "grantee_", "secret_env", '"auth_method"']) {
      expect(errors.some((e) => e.includes(`forbidden marker ${marker}`)), marker).toBe(true);
    }
  });

  it("detects institutional workflow data in the public payload", () => {
    const dir = payloadFixture();
    write(
      path.join(dir, "bundle", "library", "workflow.json"),
      JSON.stringify([{ notification_outbox: "document.view", review_comment: "a".repeat(64) }]),
    );
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src",
      demoRevision: "demo",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    const validation = validateReleaseDir(dir, { version: "0.1.1", documents: 1 });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes("workflow marker"))).toBe(true);
  });

  it("detects institutional analytics data in the public payload", () => {
    const dir = payloadFixture();
    write(
      path.join(dir, "bundle", "library", "analytics.json"),
      JSON.stringify([{ event_type: "document.view", actor_hash: "a".repeat(64) }]),
    );
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src",
      demoRevision: "demo",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    const validation = validateReleaseDir(dir, { version: "0.1.1", documents: 1 });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes("analytics marker"))).toBe(true);
  });

  it("detects deposit review and notification data in the public payload", () => {
    const dir = payloadFixture();
    write(
      path.join(dir, "bundle", "library", "review.json"),
      JSON.stringify({ review_comments: [{ body: "internal" }], assigned_reviewer_id: 3 }),
    );
    const manifest = buildManifest({
      payloadDir: dir,
      version: "0.1.1",
      sourceRevision: "src",
      demoRevision: "demo",
      demoDirty: false,
    });
    writeManifest(dir, manifest);
    const validation = validateReleaseDir(dir, { version: "0.1.1", documents: 1 });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((error) => error.includes("review workflow marker"))).toBe(true);
  });
});
