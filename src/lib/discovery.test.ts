import { describe, expect, it } from "vitest";
import type { DiscoveryDocument } from "./discovery";
import {
  facetCounts,
  filterDocuments,
  filtersToParams,
  parseFilters,
  sortDocuments,
} from "./discovery";

function document(overrides: Partial<DiscoveryDocument> & { id: number }): DiscoveryDocument {
  return {
    id: overrides.id,
    title: overrides.title ?? `Document ${overrides.id}`,
    description: overrides.description ?? null,
    collection_id: overrides.collection_id ?? null,
    author_ids: [],
    subject_ids: [],
    publication_date: overrides.publication_date ?? null,
    license: overrides.license ?? "CC BY 4.0",
    attribution: null,
    provenance: null,
    source_url: null,
    checksum: "a",
    version: 1,
    content_type: "text/plain",
    file_size: 1,
    passage_count: 1,
    original: null,
    academic: overrides.academic ?? null,
    authorNames: overrides.authorNames,
    subjectNames: overrides.subjectNames,
  };
}

const documents: DiscoveryDocument[] = [
  document({
    id: 1, title: "Alpha", publication_date: "2024-01-01", authorNames: ["Ada"], subjectNames: ["Open Data"],
    academic: { faculty: "Faculty A", department: "Dept One", publication_type: "research", language: "en-IE", abstract: "semantic retrieval improves discovery", keywords: ["retrieval"] },
  }),
  document({
    id: 2, title: "Beta", publication_date: "2022-05-01", authorNames: ["Grace"], subjectNames: ["AI"],
    academic: { faculty: "Faculty B", department: "Dept Two", publication_type: "report", language: "en" },
  }),
  document({
    id: 3, title: "Gamma", publication_date: "2023-01-01", authorNames: ["Ada"], subjectNames: ["Open Data"],
    academic: { faculty: "Faculty A", department: "Dept Two", publication_type: "research", language: "en-IE" },
  }),
  document({ id: 4, title: "Delta", publication_date: null, license: "Other licence" }),
];

describe("compiled discovery filters", () => {
  it("filters by faculty and combines dimensions", () => {
    expect(filterDocuments(documents, { faculty: "Faculty A" }).map((d) => d.id)).toEqual([1, 3]);
    expect(
      filterDocuments(documents, { faculty: "Faculty A", department: "Dept Two" }).map((d) => d.id),
    ).toEqual([3]);
  });
  it("filters by abstract, keywords, language, licence and date range", () => {
    expect(filterDocuments(documents, { abstract: "semantic" }).map((d) => d.id)).toEqual([1]);
    expect(filterDocuments(documents, { keywords: "retrieval" }).map((d) => d.id)).toEqual([1]);
    expect(filterDocuments(documents, { language: "en-IE" }).map((d) => d.id)).toEqual([1, 3]);
    expect(filterDocuments(documents, { licence: "Other licence" }).map((d) => d.id)).toEqual([4]);
    expect(
      filterDocuments(documents, { dateFrom: "2022-01-01", dateTo: "2023-12-31" }).map((d) => d.id),
    ).toEqual([2, 3]);
  });
});

describe("disjunctive facet counts", () => {
  it("excludes only the facet's own filter", () => {
    const { facets, population } = facetCounts(documents, { faculty: "Faculty A" });
    expect(population).toBe(2);
    // Own filter excluded: Faculty B remains visible.
    expect(facets.faculty).toEqual({ "Faculty A": 2, "Faculty B": 1 });
    // Other filters retained: only Faculty A documents.
    expect(facets.department).toEqual({ "Dept One": 1, "Dept Two": 1 });
  });
  it("counts only documents present in the compiled bundle", () => {
    const { facets } = facetCounts(documents, {});
    expect(facets.author).toEqual({ Ada: 2, Grace: 1 });
    expect(facets.publication_type).toEqual({ research: 2, report: 1 });
  });
});

describe("deterministic sorting", () => {
  it("sorts by title in both directions with id tiebreak", () => {
    expect(sortDocuments(documents, "title_asc").map((d) => d.title)).toEqual([
      "Alpha", "Beta", "Delta", "Gamma",
    ]);
    expect(sortDocuments(documents, "title_desc").map((d) => d.title)).toEqual([
      "Gamma", "Delta", "Beta", "Alpha",
    ]);
  });
  it("orders absent publication dates last", () => {
    expect(sortDocuments(documents, "publication_date_desc").map((d) => d.id)).toEqual([1, 3, 2, 4]);
    expect(sortDocuments(documents, "publication_date_asc").map((d) => d.id)).toEqual([2, 3, 1, 4]);
  });
  it("uses relevance terms and falls back deterministically", () => {
    const ranked = sortDocuments(documents, "relevance", ["semantic", "retrieval"]);
    expect(ranked[0].id).toBe(1);
    const fallback = sortDocuments(documents, "relevance");
    expect(fallback.map((d) => d.title)).toEqual(["Alpha", "Beta", "Delta", "Gamma"]);
  });
});

describe("URL state", () => {
  it("round-trips filters through query parameters", () => {
    const filters = { faculty: "Faculty A", publicationType: "research", collectionId: 7 };
    const params = filtersToParams(filters);
    expect(params.get("faculty")).toBe("Faculty A");
    expect(params.get("publication_type")).toBe("research");
    expect(parseFilters(params)).toEqual(filters);
  });
  it("ignores empty parameters", () => {
    expect(parseFilters(new URLSearchParams("faculty=&author=Ada"))).toEqual({ author: "Ada" });
  });
});
