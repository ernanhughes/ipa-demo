import { describe, expect, it } from "vitest";
import { documentVectors, relatedDocuments, relatedPassagesFromVector } from "./recommendations";
import type { BundleDocument, BundlePassage } from "./bundle";

const dimension = 4;

function passage(id: number, documentId: number, chunk: number, embeddingIndex: number): BundlePassage {
  return { id, document_id: documentId, chunk_index: chunk, embedding_index: embeddingIndex } as BundlePassage;
}

function document(id: number, extra: Partial<BundleDocument> = {}): BundleDocument {
  return { id, title: `Document ${id}`, checksum: `${id}`.padStart(64, "0"), is_synthetic: false, ...extra } as BundleDocument;
}

// embeddings: doc1 = passages 0,1 (x axis); doc2 = passage 2 (y axis); doc3 = passage 3 (x-ish)
const embeddings = new Float32Array([
  1, 0, 0, 0,
  1, 0, 0, 0,
  0, 1, 0, 0,
  0.9, 0.1, 0, 0,
]);

describe("related research", () => {
  const passages = [passage(1, 1, 0, 0), passage(2, 1, 1, 1), passage(3, 2, 0, 2), passage(4, 3, 0, 3)];
  const documents = [document(1), document(2), document(3)];

  it("builds a normalised mean document vector", () => {
    const vectors = documentVectors(passages, embeddings, dimension);
    const vector = vectors.get(1)!;
    expect(vector[0]).toBeCloseTo(1);
    expect(vector[1]).toBeCloseTo(0);
  });

  it("ranks related documents, excluding the source itself", () => {
    const vectors = documentVectors(passages, embeddings, dimension);
    const related = relatedDocuments(1, documents, vectors);
    expect(related.map((item) => item.document.id)).toEqual([3, 2]);
    expect(related[0].score).toBeGreaterThan(related[1].score);
  });

  it("excludes synthetic records by default and includes them on request", () => {
    const synthetic = document(4, { is_synthetic: true });
    const vectors = documentVectors(passages, embeddings, dimension);
    vectors.set(4, new Float32Array([1, 0, 0, 0]));
    expect(relatedDocuments(1, [...documents, synthetic], vectors).map((item) => item.document.id))
      .not.toContain(4);
    expect(relatedDocuments(1, [...documents, synthetic], vectors, { includeSynthetic: true })
      .map((item) => item.document.id)).toContain(4);
  });

  it("deduplicates publications with the same checksum", () => {
    const duplicate = document(5, { checksum: documents[2].checksum });
    const vectors = documentVectors(passages, embeddings, dimension);
    vectors.set(5, new Float32Array([1, 0, 0, 0]));
    const ids = relatedDocuments(1, [...documents, duplicate], vectors).map((item) => item.document.id);
    expect(ids.filter((id) => id === 5 || id === 3)).toHaveLength(1);
  });

  it("diversifies related passages across documents", () => {
    const related = relatedPassagesFromVector(
      new Float32Array([1, 0, 0, 0]), passages, documents, embeddings, dimension,
      { limit: 3, maxPerDocument: 1 },
    );
    expect(related.length).toBeGreaterThan(0);
    const perDocument = new Map<number, number>();
    for (const hit of related) perDocument.set(hit.document.id, (perDocument.get(hit.document.id) ?? 0) + 1);
    expect([...perDocument.values()].every((count) => count === 1)).toBe(true);
  });

  it("never recommends a document the visitor could not open", () => {
    const restricted = document(9, { access_level: "restricted" });
    const vectors = documentVectors(passages, embeddings, dimension);
    vectors.set(9, new Float32Array([1, 0, 0, 0]));
    expect(relatedDocuments(1, [...documents, restricted], vectors).map((item) => item.document.id))
      .not.toContain(9);
    const related = relatedPassagesFromVector(
      new Float32Array([1, 0, 0, 0]), [...passages, passage(5, 9, 0, 0)],
      [...documents, restricted], embeddings, dimension, { limit: 8 },
    );
    expect(related.some((hit) => hit.document.id === 9)).toBe(false);
  });
});
