import { describe, expect, it } from "vitest";
import type { BundleDocument, BundlePassage } from "./bundle";
import {
  aggregateDocuments,
  buildIndex,
  highlight,
  reciprocalRankFusion,
  scorePassage,
  searchPassages,
  semanticSearch,
  tokenize,
} from "./search";

const documents: BundleDocument[] = [
  {
    id: 1, title: "Open Data Strategy", description: null, collection_id: 10,
    author_ids: [], subject_ids: [], publication_date: "2023-01-01",
    license: "CC BY 4.0", attribution: "Government of Ireland", provenance: null,
    source_url: null, checksum: "a", version: 1, content_type: "application/pdf",
    file_size: 100, passage_count: 2, original: null,
  },
  {
    id: 2, title: "Context Engineering", description: null, collection_id: 11,
    author_ids: [], subject_ids: [], publication_date: null,
    license: "CC BY 4.0", attribution: null, provenance: null, source_url: null,
    checksum: "b", version: 1, content_type: "text/markdown", file_size: 50,
    passage_count: 1, original: null,
  },
];

const passages: BundlePassage[] = [
  { id: 11, document_id: 1, chunk_index: 0, section: "Intro", page_number: 1,
    text: "Open data improves transparency and enables reuse of government datasets.",
    embedding_index: 0, quote_sha256: "q1" },
  { id: 12, document_id: 1, chunk_index: 1, section: "Pillars", page_number: 2,
    text: "The strategy has three pillars: publishers, platform and users.",
    embedding_index: 1, quote_sha256: "q2" },
  { id: 21, document_id: 2, chunk_index: 0, section: null, page_number: null,
    text: "Context windows are budgets; allocation matters more than raw size.",
    embedding_index: 2, quote_sha256: "q3" },
];

describe("tokenize", () => {
  it("lowercases, removes stopwords and stems plurals", () => {
    expect(tokenize("The Documents are ABOUT embeddings")).toEqual([
      "document", "embedding",
    ]);
  });
  it("returns nothing for empty input", () => {
    expect(tokenize("")).toEqual([]);
  });
});

describe("keyword retrieval", () => {
  const index = buildIndex(passages);
  it("ranks matching passages above non-matching ones", () => {
    const query = ["open", "data"];
    const matching = scorePassage(query, passages[0], index);
    const other = scorePassage(query, passages[2], index);
    expect(matching.score).toBeGreaterThan(other.score);
    expect(matching.matchedTerms).toContain("open");
    expect(other.score).toBe(0);
  });
  it("returns ranked hits and respects document filters", () => {
    const hits = searchPassages("context budget", passages, documents, index, { limit: 10 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].passage.document_id).toBe(2);
    const filtered = searchPassages("open data", passages, documents, index, { collectionId: 11 });
    expect(filtered.every((hit) => hit.document?.collection_id === 11)).toBe(true);
    const oneDocument = searchPassages("strategy pillars", passages, documents, index, { documentId: 1 });
    expect(oneDocument.every((hit) => hit.passage.document_id === 1)).toBe(true);
  });
  it("aggregates passages by document", () => {
    const hits = searchPassages("open data strategy", passages, documents, index, { limit: 10 });
    const grouped = aggregateDocuments(hits);
    expect(grouped[0].document.id).toBe(1);
    expect(grouped[0].passages.length).toBeGreaterThan(0);
  });
});

describe("highlight", () => {
  it("marks matched terms and preserves the original text", () => {
    const parts = highlight("Open data is useful", ["open"]);
    expect(parts.map((part) => part.text).join("")).toBe("Open data is useful");
    expect(parts.some((part) => part.match)).toBe(true);
  });
  it("returns one unmatched part when there are no terms", () => {
    expect(highlight("text", [])).toEqual([{ text: "text", match: false }]);
  });
});

describe("filtered semantic retrieval", () => {
  const vectors = new Float32Array([
    1, 0, 0,      // passage 11 (document 1)
    0.9, 0.1, 0,  // passage 12 (document 1)
    0.95, 0.05, 0, // passage 21 (document 2)
  ]);
  const query = new Float32Array([1, 0, 0]);

  it("ranks the whole population when unrestricted", () => {
    const hits = semanticSearch(query, passages, documents, vectors, 3, {
      limit: 10,
      minScore: 0,
    });
    expect(new Set(hits.map((hit) => hit.document?.id))).toEqual(new Set([1, 2]));
  });

  it("restricts the candidate set to the eligible documents before ranking", () => {
    const hits = semanticSearch(query, passages, documents, vectors, 3, {
      limit: 10,
      minScore: 0,
      documentIds: new Set([2]),
    });
    expect(hits.every((hit) => hit.document?.id === 2)).toBe(true);
    expect(hits[0].passage.id).toBe(21);
  });

  it("fusion is deterministic and rank-based", () => {
    const keyword = searchPassages("open data", passages, documents, buildIndex(passages), { limit: 10 });
    const semantic = semanticSearch(query, passages, documents, vectors, 3, { limit: 10, minScore: 0 });
    const first = reciprocalRankFusion([keyword, semantic]);
    const second = reciprocalRankFusion([keyword, semantic]);
    expect(first.map((hit) => hit.passage.id)).toEqual(second.map((hit) => hit.passage.id));
    expect(first[0].score).toBeGreaterThanOrEqual(first[first.length - 1].score);
  });
});