import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { BundleDocument } from "../lib/bundle";
import { CITATION_STYLES, formatCitation, type CitationStyle, type CitationSource } from "../lib/citation";
import {
  FACET_DIMENSIONS,
  facetCounts,
  filterDocuments,
  filtersToParams,
  parseFilters,
  sortDocuments,
  SORT_OPTIONS,
  type DiscoveryFilters,
  type DiscoveryDocument,
  type SortOption,
} from "../lib/discovery";

const FACET_LABELS: Record<string, string> = {
  author: "Author",
  subject: "Subject",
  faculty: "Faculty",
  department: "Department",
  publication_type: "Publication type",
  year: "Year",
  language: "Language",
  licence: "Licence",
};

function download(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AcademicDetails({ document }: { document: BundleDocument }) {
  const academic = document.academic ?? {};
  const fields: [string, string][] = [];
  if (academic.publication_type) fields.push(["Publication type", academic.publication_type]);
  if (academic.publication_date) fields.push(["Academic date", academic.publication_date]);
  if (academic.faculty) fields.push(["Faculty", academic.faculty]);
  if (academic.department) fields.push(["Department", academic.department]);
  if (academic.language) fields.push(["Language", academic.language]);
  if (academic.publication_version) fields.push(["Version", academic.publication_version]);
  if (academic.doi) fields.push(["DOI", academic.doi]);
  if (academic.licence) fields.push(["Licence", academic.licence]);
  const authors = academic.authors ?? [];
  if (!Object.keys(academic).length) return null;
  return (
    <section className="card">
      <h2>Publication details</h2>
      {academic.abstract && <p>{academic.abstract}</p>}
      {authors.length > 0 && (
        <p className="muted">
          Authors:{" "}
          {authors.map((author, index) => (
            <span key={`${author.name}-${index}`} className="mr-2">
              {author.name}
              {author.orcid ? ` (ORCID ${author.orcid})` : ""}
              {author.affiliation ? ` - ${author.affiliation}` : ""}
            </span>
          ))}
        </p>
      )}
      {(academic.keywords ?? []).length > 0 && (
        <p className="muted">Keywords: {(academic.keywords ?? []).join(", ")}</p>
      )}
      {(academic.funding ?? []).length > 0 && (
        <p className="muted">
          Funding:{" "}
          {(academic.funding ?? [])
            .map((entry) => `${entry.funder}${entry.award_id ? ` (${entry.award_id})` : ""}`)
            .join("; ")}
        </p>
      )}
      <dl className="kv">
        {fields.map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt>{label}</dt>
            <dd>{label === "Faculty" || label === "Department" ? (
              <Link to={`/search?${label === "Faculty" ? "faculty" : "department"}=${encodeURIComponent(value)}`}>{value}</Link>
            ) : label === "DOI" ? (
              <a href={`https://doi.org/${value}`} target="_blank" rel="noreferrer">{value}</a>
            ) : (
              value
            )}</dd>
          </div>
        ))}
        {academic.source_url && (
          <div style={{ display: "contents" }}>
            <dt>Canonical source</dt>
            <dd><a href={academic.source_url} target="_blank" rel="noreferrer">{academic.source_url}</a></dd>
          </div>
        )}
      </dl>
    </section>
  );
}

export function CitationPanel({
  document,
  authorNames,
}: {
  document: BundleDocument;
  authorNames: string[];
}) {
  const [style, setStyle] = useState<CitationStyle>("apa");
  const [copied, setCopied] = useState(false);
  const academic = document.academic ?? {};
  const source: CitationSource = {
    document_id: document.id,
    title: document.title,
    authors: authorNames,
    year: document.publication_date ? new Date(document.publication_date).getUTCFullYear() : null,
    publisher: document.attribution,
    url: document.source_url,
    doi: academic.doi ?? null,
    document_type: academic.publication_type ?? "report",
    accessed: new Date().toISOString().slice(0, 10),
  };
  const citation = formatCitation(source, style);
  return (
    <section className="card">
      <h2>Cite this publication</h2>
      <p className="muted">Built from canonical metadata; missing fields are omitted, never invented.</p>
      <div className="row" style={{ marginTop: "0.4rem" }}>
        {CITATION_STYLES.map((value) => (
          <button key={value} onClick={() => { setStyle(value); setCopied(false); }} className={style === value ? "btn" : "ghost"} type="button">
            {value.toUpperCase()}
          </button>
        ))}
      </div>
      <pre className="export" style={{ marginTop: "0.5rem" }}>{citation}</pre>
      <div className="row">
        <button
          className="ghost"
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(citation);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy citation"}
        </button>
        <button className="ghost" type="button" onClick={() => download(`citation-${document.id}-${style}.${style === "ris" ? "ris" : style === "bibtex" ? "bib" : "txt"}`, citation)}>
          Download
        </button>
      </div>
    </section>
  );
}

export function DiscoveryPanel({
  documents,
}: {
  documents: DiscoveryDocument[];
}) {
  const [params, setParams] = useSearchParams();
  const filters = parseFilters(params);
  const sort = (params.get("sort") as SortOption) || "relevance";
  const filtered = filterDocuments(documents, filters);
  const { facets, population } = facetCounts(documents, filters);
  const ordered = sortDocuments(filtered, sort, filters.q ? filters.q.split(/\s+/) : []);
  const setFilter = (key: keyof DiscoveryFilters, value: string) => {
    const next = { ...filters, [key]: value || undefined };
    const nextParams = filtersToParams(next);
    if (sort !== "relevance") nextParams.set("sort", sort);
    setParams(nextParams);
  };
  const active = Object.entries(filters).filter(([, value]) => value !== undefined && value !== null && value !== "");
  return (
    <section className="card" aria-label="Institutional discovery">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2>Institutional discovery</h2>
        <div className="row">
          <label className="muted" htmlFor="demo-sort">Sort</label>
          <select
            id="demo-sort"
            value={sort}
            onChange={(event) => {
              const next = filtersToParams(filters);
              if (event.target.value !== "relevance") next.set("sort", event.target.value);
              setParams(next);
            }}
          >
            {SORT_OPTIONS.map((option) => <option key={option} value={option}>{option.replace(/_/g, " ")}</option>)}
          </select>
        </div>
      </div>
      <p className="muted">
        {ordered.length} publication(s) · facet population {population}. Each facet excludes its own filter and keeps the others.
      </p>
      {active.length > 0 && (
        <div className="row" style={{ marginBottom: "0.5rem" }}>
          {active.map(([key, value]) => (
            <button key={key} className="ghost" onClick={() => setFilter(key as keyof DiscoveryFilters, "")}>
              {key}: {String(value)} ×
            </button>
          ))}
          <button className="ghost" onClick={() => setParams(sort === "relevance" ? {} : { sort })}>Clear all</button>
        </div>
      )}
      <div style={{ display: "grid", gap: "0.8rem", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        {FACET_DIMENSIONS.map((dimension) => {
          const entries = Object.entries(facets[dimension]).slice(0, 6);
          if (!entries.length) return null;
          const key = dimension === "publication_type" ? "publicationType" : dimension === "licence" ? "licence" : dimension;
          const selected = String(filters[key as keyof DiscoveryFilters] ?? "");
          return (
            <div key={dimension}>
              <div className="muted" style={{ fontWeight: 600 }}>{FACET_LABELS[dimension]}</div>
              {entries.map(([value, count]) => (
                <button
                  key={value}
                  className={selected === value ? "btn" : "ghost"}
                  style={{ display: "flex", width: "100%", justifyContent: "space-between", marginBottom: 2 }}
                  onClick={() => setFilter(key as keyof DiscoveryFilters, selected === value ? "" : value)}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{value}</span>
                  <span>{count}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
      <div className="list" style={{ marginTop: "0.8rem" }}>
        {ordered.slice(0, 12).map((document) => (
          <Link key={document.id} to={`/documents/${document.id}`} className="item">
            <strong>{document.title}</strong>
            <div className="muted">
              {document.academic?.faculty ? `${document.academic.faculty} · ` : ""}
              {document.academic?.department ? `${document.academic.department} · ` : ""}
              {document.publication_date ? document.publication_date.slice(0, 10) : "undated"}
              {document.authorNames?.length ? ` · ${document.authorNames.join(", ")}` : ""}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
