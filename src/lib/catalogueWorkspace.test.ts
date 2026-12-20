// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  clearSavedCatalogueItems,
  importCatalogueDocument,
  loadSavedCatalogueItems,
  removeSavedCatalogueItem,
  saveCatalogueReference,
} from "./catalogueWorkspace";
import type { CatalogueDocument, CatalogueRecordSummary } from "./catalogue";

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
}

const record: CatalogueRecordSummary = {
  source: "ipa_catalogue",
  source_label: "IPA Library catalogue",
  biblionumber: "49640",
  title: "Design for public value",
  authors: ["Department of Public Expenditure"],
  publisher: "Dublin",
  publication_year: 2026,
  publication_details: "Dublin, 2026",
  series: [],
  subjects: ["public sector reform"],
  record_url: "https://search.ipa.ie/bib/49640",
  availability_summary: "1 of 1 listed item(s) available at IPA Library",
  available: true,
  has_online_resources: true,
  online_resources: [
    {
      label: "Click here to access online",
      url: "https://assets.gov.ie/example.pdf",
      kind: "direct_document",
      direct_download: true,
      requires_login: false,
    },
  ],
};

const document: CatalogueDocument = {
  source: "ipa_catalogue",
  biblionumber: "49640",
  record_url: record.record_url,
  title: record.title,
  resource_url: "https://assets.gov.ie/example.pdf",
  final_url: "https://assets.gov.ie/example.pdf",
  filename: "Design_for_Public_Value_Guidelines.pdf",
  content_type: "application/pdf",
  size_bytes: 8787072,
  sha256: "a".repeat(64),
  retrieved_at: "2026-12-19T00:00:00Z",
  chunk_count: 127,
  text_characters: 101311,
  text_preview: "Design for public value guidelines",
  status: "accessible",
};

describe("catalogue local workspace store", () => {
  it("saves, upgrades to an imported document, and removes by biblionumber", () => {
    const storage = new MemoryStorage();
    expect(loadSavedCatalogueItems(storage)).toEqual([]);
    saveCatalogueReference(record, storage);
    let items = loadSavedCatalogueItems(storage);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe("reference");
    expect(items[0].electronic_resources[0].url).toContain("assets.gov.ie");
    importCatalogueDocument(record, document, storage);
    items = loadSavedCatalogueItems(storage);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe("document");
    expect(items[0].document?.sha256).toBe("a".repeat(64));
    expect(items[0].document?.chunk_count).toBe(127);
    expect(items[0].document?.text_preview).toContain("Design for public value");
    removeSavedCatalogueItem("49640", storage);
    expect(loadSavedCatalogueItems(storage)).toEqual([]);
  });

  it("ignores damaged storage and caps preview length", () => {
    const storage = new MemoryStorage();
    storage.setItem("ipa.demo.catalogue-workspace.v1", "not json");
    expect(loadSavedCatalogueItems(storage)).toEqual([]);
    importCatalogueDocument(record, { ...document, text_preview: "x".repeat(9000) }, storage);
    const items = loadSavedCatalogueItems(storage);
    expect(items[0].document?.text_preview.length).toBeLessThanOrEqual(4000);
    clearSavedCatalogueItems(storage);
    expect(loadSavedCatalogueItems(storage)).toEqual([]);
  });
});
