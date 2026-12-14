/**
 * Compiled institutional discovery: combined filters, disjunctive facet counts
 * and deterministic sorting over the public knowledge bundle.
 *
 * Mirrors IPA Library's server-side discovery semantics:
 *   - a facet excludes its own filter but keeps every other filter;
 *   - counts describe only the compiled public population;
 *   - sorting has deterministic secondary keys and orders absent dates last.
 */

import type { BundleDocument } from "./bundle";

export type DiscoveryDocument = BundleDocument & {
  authorNames?: string[];
  subjectNames?: string[];
};

export const FACET_DIMENSIONS = [
  "author",
  "subject",
  "faculty",
  "department",
  "publication_type",
  "year",
  "language",
  "licence",
] as const;
export type FacetDimension = (typeof FACET_DIMENSIONS)[number];

export const SORT_OPTIONS = [
  "relevance",
  "title_asc",
  "title_desc",
  "publication_date_desc",
  "publication_date_asc",
  "recently_added",
] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export interface DiscoveryFilters {
  q?: string;
  title?: string;
  author?: string;
  abstract?: string;
  keywords?: string;
  faculty?: string;
  department?: string;
  publicationType?: string;
  dateFrom?: string;
  dateTo?: string;
  subject?: string;
  language?: string;
  licence?: string;
  collectionId?: number | null;
}

const PARAM_KEYS: Record<keyof DiscoveryFilters, string> = {
  q: "q",
  title: "title",
  author: "author",
  abstract: "abstract",
  keywords: "keywords",
  faculty: "faculty",
  department: "department",
  publicationType: "publication_type",
  dateFrom: "date_from",
  dateTo: "date_to",
  subject: "subject",
  language: "language",
  licence: "licence",
  collectionId: "collection_id",
};

export function parseFilters(params: URLSearchParams): DiscoveryFilters {
  const filters: DiscoveryFilters = {};
  for (const [key, param] of Object.entries(PARAM_KEYS) as [keyof DiscoveryFilters, string][]) {
    const value = params.get(param);
    if (value) {
      if (key === "collectionId") filters.collectionId = Number(value);
      else filters[key] = value as never;
    }
  }
  return filters;
}

export function filtersToParams(filters: DiscoveryFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, param] of Object.entries(PARAM_KEYS) as [keyof DiscoveryFilters, string][]) {
    const value = filters[key];
    if (value !== undefined && value !== null && value !== "") {
      params.set(param, String(value));
    }
  }
  return params;
}

function academic(document: BundleDocument) {
  return document.academic ?? {};
}

export function matchesDocument(
  document: DiscoveryDocument,
  filters: DiscoveryFilters,
  skip: FacetDimension | null = null,
): boolean {
  const meta = academic(document);
  if (filters.title && !document.title.toLowerCase().includes(filters.title.toLowerCase())) return false;
  if (filters.author && !(document.authorNames ?? []).join(" ").toLowerCase().includes(filters.author.toLowerCase())) return false;
  if (filters.abstract) {
    const haystack = `${meta.abstract ?? ""} ${document.description ?? ""}`.toLowerCase();
    if (!haystack.includes(filters.abstract.toLowerCase())) return false;
  }
  if (filters.keywords) {
    const haystack = (meta.keywords ?? []).join(" ").toLowerCase();
    const wanted = filters.keywords.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
    if (wanted.some((keyword) => !haystack.includes(keyword))) return false;
  }
  if (skip !== "faculty" && filters.faculty && (meta.faculty ?? "").toLowerCase() !== filters.faculty.toLowerCase()) return false;
  if (skip !== "department" && filters.department && (meta.department ?? "").toLowerCase() !== filters.department.toLowerCase()) return false;
  if (skip !== "publication_type" && filters.publicationType && (meta.publication_type ?? "") !== filters.publicationType) return false;
  if (skip !== "language" && filters.language && (meta.language ?? "") !== filters.language) return false;
  if (skip !== "licence" && filters.licence && (document.license ?? "") !== filters.licence) return false;
  if (skip !== "year" && filters.dateFrom) {
    if (!document.publication_date || document.publication_date.slice(0, 10) < filters.dateFrom) return false;
  }
  if (skip !== "year" && filters.dateTo) {
    if (!document.publication_date || document.publication_date.slice(0, 10) > filters.dateTo) return false;
  }
  if (filters.collectionId != null && document.collection_id !== filters.collectionId) return false;
  if (filters.q) {
    const terms = filters.q.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    const haystack = `${document.title} ${document.description ?? ""} ${meta.abstract ?? ""} ${(meta.keywords ?? []).join(" ")}`.toLowerCase();
    if (!terms.some((term) => haystack.includes(term))) return false;
  }
  return true;
}

export function filterDocuments(
  documents: DiscoveryDocument[],
  filters: DiscoveryFilters,
): DiscoveryDocument[] {
  return documents.filter((document) => matchesDocument(document, filters));
}

function facetValues(document: DiscoveryDocument, dimension: FacetDimension): string[] {
  const meta = academic(document);
  switch (dimension) {
    case "author":
      return document.authorNames ?? [];
    case "subject":
      return document.subjectNames ?? [];
    case "faculty":
      return meta.faculty ? [meta.faculty] : [];
    case "department":
      return meta.department ? [meta.department] : [];
    case "publication_type":
      return meta.publication_type ? [meta.publication_type] : [];
    case "year":
      return document.publication_date ? [String(new Date(document.publication_date).getUTCFullYear())] : [];
    case "language":
      return meta.language ? [meta.language] : [];
    case "licence":
      return document.license ? [document.license] : [];
    default:
      return [];
  }
}

export function facetCounts(
  documents: DiscoveryDocument[],
  filters: DiscoveryFilters,
): { population: number; facets: Record<FacetDimension, Record<string, number>> } {
  const population = filterDocuments(documents, filters);
  const facets = {} as Record<FacetDimension, Record<string, number>>;
  for (const dimension of FACET_DIMENSIONS) {
    const counts: Record<string, number> = {};
    for (const document of documents) {
      if (!matchesDocument(document, filters, dimension)) continue;
      for (const value of facetValues(document, dimension)) {
        counts[value] = (counts[value] ?? 0) + 1;
      }
    }
    facets[dimension] = Object.fromEntries(
      Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    );
  }
  return { population: population.length, facets };
}

export function sortDocuments(
  documents: DiscoveryDocument[],
  sort: SortOption,
  relevanceTerms: string[] = [],
): DiscoveryDocument[] {
  const relevance = (document: DiscoveryDocument): number => {
    if (!relevanceTerms.length) return 0;
    const text = `${document.title} ${document.description ?? ""} ${academic(document).abstract ?? ""}`.toLowerCase();
    return relevanceTerms.filter((term) => text.includes(term.toLowerCase())).length / relevanceTerms.length;
  };
  const comparator = (left: DiscoveryDocument, right: DiscoveryDocument): number => {
    const leftDate = left.publication_date?.slice(0, 10) ?? null;
    const rightDate = right.publication_date?.slice(0, 10) ?? null;
    switch (sort) {
      case "title_asc":
        return left.title.localeCompare(right.title) || left.id - right.id;
      case "title_desc":
        return right.title.localeCompare(left.title) || left.id - right.id;
      case "publication_date_desc":
        if (leftDate === rightDate) return left.id - right.id;
        if (leftDate === null) return 1;
        if (rightDate === null) return -1;
        return rightDate.localeCompare(leftDate) || left.id - right.id;
      case "publication_date_asc":
        if (leftDate === rightDate) return left.id - right.id;
        if (leftDate === null) return 1;
        if (rightDate === null) return -1;
        return leftDate.localeCompare(rightDate) || left.id - right.id;
      case "recently_added":
        return right.id - left.id;
      default:
        return (
          relevance(right) - relevance(left) ||
          left.title.localeCompare(right.title) ||
          left.id - right.id
        );
    }
  };
  return [...documents].sort(comparator);
}
