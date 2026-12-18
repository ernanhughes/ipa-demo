/**
 * Related-research evaluation over the delivered corpus.
 *
 * This is a *proxy* evaluation, not a user study: a related publication is
 * judged relevant when it belongs to the same institutional collection as the
 * target. It measures whether document-level recommendations are meaningful
 * and diverse; it cannot measure whether a researcher finds them useful.
 */

import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { BundleDocument, BundlePassage } from "./bundle";
import { documentVectors, relatedDocuments } from "./recommendations";

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join("public", "bundle", "library", file), "utf8")) as T;
}

describe("related research on the delivered corpus", () => {
  it("records same-collection precision, diversity and latency", () => {
    const documents = readJson<BundleDocument[]>("documents.json");
    const passages = readJson<BundlePassage[]>("passages.json");
    const manifest = JSON.parse(fs.readFileSync("public/bundle/manifest.json", "utf8"));
    const raw = fs.readFileSync(path.join("public", "bundle", "library", "embeddings.f32"));
    const embeddings = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
    const dimension = manifest.embeddings.dimension as number;

    const started = performance.now();
    const vectors = documentVectors(passages, embeddings, dimension);
    const vectorBuildMs = performance.now() - started;

    const targets = documents.filter((document) => !document.is_synthetic && document.collection_id).slice(0, 20);
    let relevant = 0;
    let recommended = 0;
    let duplicates = 0;
    for (const target of targets) {
      const seenChecksums = new Set<string>();
      for (const item of relatedDocuments(target.id, documents, vectors, { limit: 5 })) {
        recommended += 1;
        if (item.document.collection_id === target.collection_id) relevant += 1;
        if (seenChecksums.has(item.document.checksum)) duplicates += 1;
        seenChecksums.add(item.document.checksum);
      }
    }
    const result = {
      evaluated_at: new Date().toISOString(),
      corpus_documents: documents.length,
      target_documents: targets.length,
      method: "document similarity = mean passage embedding, re-normalised",
      judgment: "proxy: same institutional collection as the target",
      same_collection_precision_at_5: recommended ? relevant / recommended : null,
      duplicate_rate: recommended ? duplicates / recommended : null,
      vector_build_ms: Math.round(vectorBuildMs),
      limitation: "A proxy judgment cannot establish researcher usefulness; the corpus has few collections.",
    };
    fs.mkdirSync(path.join("evaluation", "results"), { recursive: true });
    fs.writeFileSync(
      path.join("evaluation", "results", "research01-related-research.json"),
      JSON.stringify(result, null, 2),
    );
    console.log("Related-research evaluation:", result);
    expect(recommended).toBeGreaterThan(0);
    expect(duplicates).toBe(0);
    // A precision floor: a recommendation set that never finds a same-collection
    // document would be meaningless even though it is diverse.
    expect(result.same_collection_precision_at_5 ?? 0).toBeGreaterThan(0.5);
  });
});
