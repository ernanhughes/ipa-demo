import { describe, expect, it } from "vitest";
import { availableExports, supersededBy } from "./scholarly";
import type { ScholarlyRecordEntry } from "./bundle";

const entry = (version: Partial<ScholarlyRecordEntry["record"]["version"]> = {}, exports = {}): ScholarlyRecordEntry => ({
  record: {
    document_id: 2, landing_url: "x", title: "T", creators: [], contributors: [], publisher: "IPA",
    publication_date: null, publication_type: null, resource_type_general: "Text", language: null, keywords: [],
    rights: { name: null, url: null, licence_id: null }, access: "open", doi: null, related_identifiers: [],
    related_documents: [], versions: [], incomplete: [],
    version: { number: 1, label: "Version 1", note: null, is_current: true, current_document_id: 2, ...version },
  },
  exports: { bibtex: { extension: "bib", content: "@misc{x}" }, ...exports },
});

describe("static scholarly records", () => {
  it("offers only the formats compiled into the bundle", () => {
    const formats = availableExports(entry({}, { ris: { extension: "ris", content: "TY  - GEN" } }));
    expect(formats.map((f) => f.format)).toEqual(["bibtex", "ris"]);
    expect(formats[0].filename).toBe("ipa-2.bib");
    expect(availableExports(entry()).some((f) => f.format === "datacite")).toBe(false);
  });

  it("points superseded versions to the current version only", () => {
    expect(supersededBy(entry({ is_current: false, current_document_id: 3 }))).toBe(3);
    expect(supersededBy(entry())).toBeNull();
    expect(supersededBy(entry({ is_current: false, current_document_id: null }))).toBeNull();
  });
});
