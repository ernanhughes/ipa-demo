import { describe, expect, it } from "vitest";
import type { BundleDocument, BundlePassage } from "./bundle";
import type { PassageHit } from "./search";
import { briefToJson, briefToMarkdown, buildExtractiveBrief } from "./research";

const document: BundleDocument = {
  id: 1, title: "Open Data Strategy", description: null, collection_id: 10,
  author_ids: [], subject_ids: [], publication_date: "2023-01-01",
  license: "CC BY 4.0", attribution: "Government of Ireland", provenance: null,
  source_url: null, checksum: "a", version: 1, content_type: "application/pdf",
  file_size: 100, passage_count: 2, original: null,
};

function hit(id: number, text: string, score: number): PassageHit {
  const passage: BundlePassage = {
    id, document_id: 1, chunk_index: id, section: "S", page_number: id,
    text, embedding_index: id, quote_sha256: `h${id}`,
  };
  return { passage, document, score, matchedTerms: ["open"] };
}

describe("extractive brief", () => {
  it("groups passages by document and caps them", () => {
    const brief = buildExtractiveBrief(
      "open data",
      [hit(1, "first", 0.9), hit(2, "second", 0.8), hit(3, "third", 0.7), hit(4, "fourth", 0.6)],
      { maxPassagesPerGroup: 3 },
    );
    expect(brief.groups).toHaveLength(1);
    expect(brief.groups[0].passages).toHaveLength(3);
    expect(brief.status).toBe("answered");
    expect(brief.mode).toBe("extractive");
  });
  it("abstains with an explicit status when nothing matches", () => {
    const brief = buildExtractiveBrief("submarine propulsion", []);
    expect(brief.status).toBe("insufficient_evidence");
    expect(brief.groups).toEqual([]);
    expect(briefToMarkdown(brief)).toContain("Insufficient evidence");
  });
  it("markdown retains verbatim quotations and hashes", () => {
    const brief = buildExtractiveBrief("open data", [hit(1, "verbatim quote here", 0.9)]);
    const markdown = briefToMarkdown(brief);
    expect(markdown).toContain("> verbatim quote here");
    expect(markdown).toContain("h1");
    expect(markdown).toContain("Limitations");
  });
  it("json export round-trips", () => {
    const brief = buildExtractiveBrief("open data", [hit(1, "x", 0.5)]);
    expect(JSON.parse(briefToJson(brief)).question).toBe("open data");
  });
});
