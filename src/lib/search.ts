/**
 * Deterministic in-browser retrieval: tokenisation, BM25 passage ranking and
 * document aggregation. No model is required.
 */

import type { BundleDocument, BundlePassage } from "./bundle";

export interface PassageHit {
  passage: BundlePassage;
  document?: BundleDocument;
  score: number;
  matchedTerms: string[];
}

export interface DocumentHit {
  document: BundleDocument;
  score: number;
  bestPassage: PassageHit;
  passages: PassageHit[];
}

export interface SearchIndex {
  df: Map<string, number>;
  avgLength: number;
  count: number;
}

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "has", "have", "had", "not", "but", "you", "your", "our", "its", "can", "will",
  "about", "into", "when", "what", "how", "which", "who", "why", "does", "did",
]);

export function tokenize(text: string): string[] {
  const tokens = (text || "")
    .toLowerCase()
    .match(/[a-z0-9]+/g) ?? [];
  const out: string[] = [];
  for (const token of tokens) {
    if (token.length < 2 || STOPWORDS.has(token)) continue;
    out.push(token.length > 3 && token.endsWith("s") ? token.slice(0, -1) : token);
  }
  return out;
}

export function buildIndex(passages: BundlePassage[]): SearchIndex {
  const df = new Map<string, number>();
  let totalLength = 0;
  for (const passage of passages) {
    const terms = new Set(tokenize(passage.text));
    totalLength += tokenize(passage.text).length;
    for (const term of terms) df.set(term, (df.get(term) ?? 0) + 1);
  }
  return {
    df,
    avgLength: passages.length ? totalLength / passages.length : 0,
    count: passages.length,
  };
}

const K1 = 1.2;
const B = 0.75;

export function scorePassage(
  queryTerms: string[],
  passage: BundlePassage,
  index: SearchIndex,
  titleTerms: string[] = [],
): { score: number; matchedTerms: string[] } {
  const tokens = tokenize(passage.text);
  if (!tokens.length) return { score: 0, matchedTerms: [] };
  const frequencies = new Map<string, number>();
  for (const token of tokens) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  const titleSet = new Set(titleTerms);
  let score = 0;
  const matched: string[] = [];
  for (const term of queryTerms) {
    const tf = frequencies.get(term) ?? 0;
    const inTitle = titleSet.has(term);
    if (!tf && !inTitle) continue;
    matched.push(term);
    const df = index.df.get(term) ?? 0;
    const idf = Math.log(1 + (index.count - df + 0.5) / (df + 0.5));
    const numerator = tf * (K1 + 1);
    const denominator = tf + K1 * (1 - B + B * (tokens.length / (index.avgLength || 1)));
    score += idf * (numerator / (denominator || 1));
    if (inTitle) score += idf * 0.5;
  }
  return { score, matchedTerms: matched };
}

export interface SearchOptions {
  limit?: number;
  collectionId?: number | null;
  documentId?: number | null;
}

export function searchPassages(
  query: string,
  passages: BundlePassage[],
  documents: BundleDocument[],
  index: SearchIndex,
  options: SearchOptions = {},
): PassageHit[] {
  const queryTerms = [...new Set(tokenize(query))];
  if (!queryTerms.length) return [];
  const documentsById = new Map(documents.map((doc) => [doc.id, doc]));
  const hits: PassageHit[] = [];
  for (const passage of passages) {
    if (options.documentId != null && passage.document_id !== options.documentId) continue;
    const document = documentsById.get(passage.document_id);
    if (options.collectionId != null && document?.collection_id !== options.collectionId) {
      continue;
    }
    const titleTerms = tokenize(document?.title ?? "");
    const { score, matchedTerms } = scorePassage(queryTerms, passage, index, titleTerms);
    if (score > 0) hits.push({ passage, document, score, matchedTerms });
  }
  hits.sort((a, b) => b.score - a.score || a.passage.id - b.passage.id);
  return hits.slice(0, options.limit ?? 50);
}

export function aggregateDocuments(hits: PassageHit[]): DocumentHit[] {
  const byDocument = new Map<number, DocumentHit>();
  for (const hit of hits) {
    if (!hit.document) continue;
    const existing = byDocument.get(hit.document.id);
    if (!existing) {
      byDocument.set(hit.document.id, {
        document: hit.document,
        score: hit.score,
        bestPassage: hit,
        passages: [hit],
      });
    } else {
      existing.passages.push(hit);
      existing.score += hit.score * 0.3;
      if (hit.score > existing.bestPassage.score) existing.bestPassage = hit;
    }
  }
  return [...byDocument.values()].sort((a, b) => b.score - a.score);
}

export function highlight(text: string, terms: string[]): { text: string; match: boolean }[] {
  const wanted = new Set(terms.flatMap((term) => tokenize(term)));
  if (!wanted.size) return [{ text, match: false }];
  const parts: { text: string; match: boolean }[] = [];
  const pattern = /([A-Za-z0-9]+|\s+|[^A-Za-z0-9\s]+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const piece = match[0];
    const normalized = tokenize(piece)[0];
    const isMatch = Boolean(normalized && wanted.has(normalized));
    const last = parts[parts.length - 1];
    if (last && last.match === isMatch) last.text += piece;
    else parts.push({ text: piece, match: isMatch });
  }
  return parts;
}
