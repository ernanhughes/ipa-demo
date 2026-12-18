/**
 * Related document and passage discovery.
 *
 * Document similarity uses the mean of a document's compiled passage
 * embeddings (already L2-normalised), re-normalised - the simplest
 * representation that uses the existing bundle. Passage similarity uses the
 * existing semantic search over passage vectors. No explanation of *why* two
 * documents are similar is generated: the basis is reported as the measured
 * method only, because similarity does not mean agreement.
 */

import type { BundleDocument, BundlePassage } from "./bundle";
import { semanticSearch, type PassageHit } from "./search";

export interface RelatedDocument {
  document: BundleDocument;
  score: number;
}

export interface RelatedPassage extends PassageHit {
  document: BundleDocument;
}

export interface RelatedOptions {
  limit?: number;
  includeSynthetic?: boolean;
  maxPerDocument?: number;
  excludeDocumentId?: number | null;
}

function vectorAt(embeddings: Float32Array, dimension: number, index: number): Float32Array {
  return embeddings.subarray(index * dimension, (index + 1) * dimension);
}

/**
 * Only records the application would let this visitor open are recommended.
 * The compiled edition carries no grants, so a non-open record is excluded
 * rather than disclosing its title, passage text or link.
 */
function navigable(document: BundleDocument): boolean {
  return (document.access_level ?? "open") === "open";
}

export function passageVector(
  passage: BundlePassage,
  embeddings: Float32Array,
  dimension: number,
): Float32Array {
  return vectorAt(embeddings, dimension, passage.embedding_index);
}

/** Mean passage vector per document, re-normalised (unit length). */
export function documentVectors(
  passages: BundlePassage[],
  embeddings: Float32Array,
  dimension: number,
): Map<number, Float32Array> {
  const sums = new Map<number, Float32Array>();
  const counts = new Map<number, number>();
  for (const passage of passages) {
    const vector = vectorAt(embeddings, dimension, passage.embedding_index);
    let sum = sums.get(passage.document_id);
    if (!sum) {
      sum = new Float32Array(dimension);
      sums.set(passage.document_id, sum);
    }
    for (let i = 0; i < dimension; i += 1) sum[i] += vector[i];
    counts.set(passage.document_id, (counts.get(passage.document_id) ?? 0) + 1);
  }
  for (const [documentId, sum] of sums) {
    const count = counts.get(documentId) ?? 1;
    let norm = 0;
    for (let i = 0; i < dimension; i += 1) {
      sum[i] /= count;
      norm += sum[i] * sum[i];
    }
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < dimension; i += 1) sum[i] /= norm;
  }
  return sums;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return dot;
}

export function relatedDocuments(
  targetId: number,
  documents: BundleDocument[],
  vectors: Map<number, Float32Array>,
  options: RelatedOptions = {},
): RelatedDocument[] {
  const target = vectors.get(targetId);
  if (!target) return [];
  const targetDocument = documents.find((document) => document.id === targetId);
  if (!targetDocument || !navigable(targetDocument)) return [];
  const seenChecksums = new Set<string>(targetDocument?.checksum ? [targetDocument.checksum] : []);
  const scored: RelatedDocument[] = [];
  for (const document of documents) {
    if (document.id === targetId) continue;
    if (!navigable(document)) continue;
    if (!options.includeSynthetic && document.is_synthetic) continue;
    if (seenChecksums.has(document.checksum)) continue; // duplicate publication
    const vector = vectors.get(document.id);
    if (!vector) continue;
    seenChecksums.add(document.checksum);
    scored.push({ document, score: cosine(target, vector) });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, options.limit ?? 8);
}

export function relatedPassagesFromVector(
  query: Float32Array,
  passages: BundlePassage[],
  documents: BundleDocument[],
  embeddings: Float32Array,
  dimension: number,
  options: RelatedOptions = {},
): RelatedPassage[] {
  const byId = new Map(documents.map((document) => [document.id, document]));
  const eligible = new Set(
    documents
      .filter((document) => navigable(document))
      .filter((document) => options.includeSynthetic || !document.is_synthetic)
      .filter((document) => !options.excludeDocumentId || document.id !== options.excludeDocumentId)
      .map((document) => document.id),
  );
  const hits = semanticSearch(query, passages, documents, embeddings, dimension, {
    limit: Math.max(40, (options.limit ?? 8) * 8),
    documentIds: eligible,
  });
  const perDocument = new Map<number, number>();
  const seenChunks = new Map<number, Set<number>>();
  const out: RelatedPassage[] = [];
  for (const hit of hits) {
    const document = hit.document ?? byId.get(hit.passage.document_id);
    if (!document) continue;
    const used = perDocument.get(document.id) ?? 0;
    if (used >= (options.maxPerDocument ?? 2)) continue;
    // Adjacent passages of one document are not independent evidence.
    const chunks = seenChunks.get(document.id) ?? new Set<number>();
    if (chunks.has(hit.passage.chunk_index - 1) || chunks.has(hit.passage.chunk_index + 1)) continue;
    chunks.add(hit.passage.chunk_index);
    seenChunks.set(document.id, chunks);
    perDocument.set(document.id, used + 1);
    out.push({ ...hit, document });
    if (out.length >= (options.limit ?? 8)) break;
  }
  return out;
}

export function relatedPassagesFromPassage(
  passage: BundlePassage,
  passages: BundlePassage[],
  documents: BundleDocument[],
  embeddings: Float32Array,
  dimension: number,
  options: RelatedOptions = {},
): RelatedPassage[] {
  return relatedPassagesFromVector(
    passageVector(passage, embeddings, dimension), passages, documents, embeddings, dimension,
    options,
  );
}

export async function relatedPassagesFromText(
  text: string,
  embed: (texts: string[]) => Promise<{ vectors: number[][] }>,
  passages: BundlePassage[],
  documents: BundleDocument[],
  embeddings: Float32Array,
  dimension: number,
  options: RelatedOptions = {},
): Promise<RelatedPassage[]> {
  const { vectors } = await embed([text]);
  if (!vectors[0]) return [];
  return relatedPassagesFromVector(
    new Float32Array(vectors[0]), passages, documents, embeddings, dimension, options,
  );
}
