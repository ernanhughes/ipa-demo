import { CourseLink } from "./Courses";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { BundleDocument, BundlePassage } from "./lib/bundle";
import { aggregateDocuments, searchPassages, type SearchIndex } from "./lib/search";
import {
  askCatalogue,
  getCatalogueAvailability,
  getCatalogueDocument,
  searchCatalogue,
  type CatalogueAskResponse,
  type CatalogueAvailability,
  type CatalogueDocument,
  type CatalogueRecordSummary,
  type CatalogueSearchResponse,
} from "./lib/catalogue";
import {
  loadSavedCatalogueItems,
  importCatalogueDocument,
  removeSavedCatalogueItem,
  saveCatalogueReference,
} from "./lib/catalogueWorkspace";
import "./catalogue.css";

type Mode = "ipa" | "repository" | "both" | "ask";

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "ipa", label: "Search IPA Library", hint: "Live public Koha catalogue at search.ipa.ie" },
  { id: "repository", label: "Search Digital Repository", hint: "This compiled Digital Repository" },
  { id: "both", label: "Search Both", hint: "IPA catalogue and Digital Repository together" },
  { id: "ask", label: "Ask AI", hint: "Research assistant calling registered catalogue tools" },
];

const ITEM_TYPES = [
  ["", "Any publication type"],
  ["BOOK", "Book"],
  ["EBOOK", "Ebook"],
  ["REPORT", "Report"],
  ["THESIS", "Thesis"],
  ["REFERENCE", "Reference"],
  ["JOURNALART", "Journal article"],
  ["EJOURNAL", "Electronic journal article"],
  ["OFFSERIAL", "Official serial"],
  ["ANNUALRPT", "Annual report"],
];

const SORTS = [
  ["relevance", "Relevance"],
  ["pubdate_dsc", "Publication date: newest first"],
  ["pubdate_asc", "Publication date: oldest first"],
  ["title_az", "Title A–Z"],
  ["author_az", "Author A–Z"],
];

interface Library {
  documents: BundleDocument[];
  passages: BundlePassage[];
  index: SearchIndex;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function resourceDescription(kind: string, requiresLogin: boolean): string {
  if (requiresLogin || kind === "subscription_or_login") {
    return "External resource (subscription or login may be required)";
  }
  if (kind === "direct_document") return "Public electronic document";
  return "External web page";
}

export function Catalogue({ library }: { library: Library }) {
  const [mode, setMode] = useState<Mode>("ipa");
  const [query, setQuery] = useState("public sector reform");
  const [field, setField] = useState("keyword");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [subject, setSubject] = useState("");
  const [itemType, setItemType] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [sort, setSort] = useState("relevance");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [live, setLive] = useState<CatalogueSearchResponse | null>(null);
  const [repositoryQuery, setRepositoryQuery] = useState("");
  const [availability, setAvailability] = useState<Record<string, CatalogueAvailability>>({});
  const [documents, setDocuments] = useState<Record<string, CatalogueDocument | string>>({});
  const [busyAction, setBusyAction] = useState("");
  const [askQuestion, setAskQuestion] = useState(
    "Find publications in the IPA Library about public sector reform in Ireland.",
  );
  const [askBiblionumber, setAskBiblionumber] = useState("");
  const [askResult, setAskResult] = useState<CatalogueAskResponse | null>(null);
  const [askLoading, setAskLoading] = useState(false);
  const [savedCount, setSavedCount] = useState(() => loadSavedCatalogueItems().length);

  const repositoryResults = useMemo(() => {
    const q = repositoryQuery.trim();
    if (!q) return [];
    const hits = searchPassages(q, library.passages, library.documents, library.index, {
      limit: 60,
    });
    return aggregateDocuments(hits).slice(0, 12);
  }, [repositoryQuery, library]);

  function chooseMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  async function runSearch(page = 1) {
    setError("");
    setNotice("");
    if (!query.trim() && !title.trim() && !author.trim() && !subject.trim()) {
      setError("Enter a search term or at least one publication filter.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "ipa" || mode === "both") {
        try {
          const result = await searchCatalogue({
            q: query.trim(),
            field,
            title: title.trim() || undefined,
            author: author.trim() || undefined,
            subject: subject.trim() || undefined,
            item_type: itemType || undefined,
            available_only: availableOnly || undefined,
            year_from: yearFrom ? Number(yearFrom) : undefined,
            year_to: yearTo ? Number(yearTo) : undefined,
            sort,
            page,
            limit: 10,
          });
          setLive(result);
        } catch (exc) {
          setLive(null);
          setError(errorText(exc));
        }
      } else {
        setLive(null);
      }
      if (mode === "repository" || mode === "both") {
        setRepositoryQuery(query.trim());
      }
    } finally {
      setLoading(false);
    }
  }

  async function checkAvailability(record: CatalogueRecordSummary) {
    setBusyAction(`availability-${record.biblionumber}`);
    setError("");
    try {
      const result = await getCatalogueAvailability(record.biblionumber);
      setAvailability((current) => ({ ...current, [record.biblionumber]: result }));
    } catch (exc) {
      setError(errorText(exc));
    } finally {
      setBusyAction("");
    }
  }

  async function retrieveDocument(record: CatalogueRecordSummary) {
    setBusyAction(`document-${record.biblionumber}`);
    setError("");
    try {
      const document = await getCatalogueDocument(record.biblionumber, askQuestion);
      setDocuments((current) => ({ ...current, [record.biblionumber]: document }));
    } catch (exc) {
      setDocuments((current) => ({ ...current, [record.biblionumber]: errorText(exc) }));
    } finally {
      setBusyAction("");
    }
  }

  function saveReference(record: CatalogueRecordSummary) {
    const items = saveCatalogueReference(record);
    setSavedCount(items.length);
    setNotice(`Reference to “${record.title}” saved in this browser's workspace.`);
  }

  async function importDocument(record: CatalogueRecordSummary) {
    setBusyAction(`import-${record.biblionumber}`);
    setError("");
    try {
      let document = documents[record.biblionumber];
      if (typeof document !== "object" || !document) {
        document = await getCatalogueDocument(record.biblionumber, askQuestion);
        setDocuments((current) => ({ ...current, [record.biblionumber]: document as CatalogueDocument }));
      }
      const items = importCatalogueDocument(record, document);
      setSavedCount(items.length);
      setNotice(
        `Imported “${record.title}” (${document.chunk_count} passages, ${document.content_type}) into the local workspace.`,
      );
    } catch (exc) {
      setError(errorText(exc));
    } finally {
      setBusyAction("");
    }
  }

  async function askAi(event?: React.FormEvent) {
    event?.preventDefault();
    if (!askQuestion.trim()) return;
    setAskLoading(true);
    setError("");
    setAskResult(null);
    try {
      setAskResult(
        await askCatalogue({
          question: askQuestion.trim(),
          biblionumber: askBiblionumber || undefined,
        }),
      );
    } catch (exc) {
      setError(errorText(exc));
    } finally {
      setAskLoading(false);
    }
  }

  function askAboutRecord(record: CatalogueRecordSummary) {
    setAskBiblionumber(record.biblionumber);
    setAskQuestion(`What does “${record.title}” say about the research topic?`);
    setAskResult(null);
    setMode("ask");
    setTimeout(() => document.getElementById("catalogue-ask")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <section className="catalogue">
      <div className="cat-heading">
        <div>
          <h1>IPA Catalogue Integration</h1>
          <p>
            Search the live public IPA Library catalogue at{" "}
            <a href="https://search.ipa.ie/cgi-bin/koha/opac-search.pl" target="_blank" rel="noreferrer">
              search.ipa.ie
            </a>{" "}
            alongside this Digital Repository. Public catalogue access uses no special credentials; restricted documents
            are identified, never bypassed.
          </p>
        </div>
        <Link to="/workspace" className="cat-saved-link">
          Saved catalogue items ({savedCount})
        </Link>
      </div>

      <section className="card">
        <div className="cat-tabs" role="tablist" aria-label="Catalogue search mode">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              title={item.hint}
              className={mode === item.id ? "btn" : "ghost"}
              onClick={() => chooseMode(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="muted">
          {MODES.find((item) => item.id === mode)?.hint}. Conventional search works without AI.
        </p>

        {mode !== "ask" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void runSearch(1);
            }}
          >
            <div className="row cat-search-row">
              <input
                aria-label="Search query"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search publications, authors, subjects, titles…"
              />
              <button className="btn" disabled={loading}>
                {loading ? "Searching…" : "Search"}
              </button>
            </div>
            {mode !== "repository" && (
              <details className="cat-advanced">
                <summary>Advanced search and publication filters</summary>
                <div className="cat-grid">
                  <label>
                    Search field
                    <select value={field} onChange={(event) => setField(event.target.value)}>
                      <option value="keyword">Keyword</option>
                      <option value="title">Title</option>
                      <option value="author">Author</option>
                      <option value="subject">Subject</option>
                      <option value="publisher">Publisher</option>
                      <option value="isbn">ISBN</option>
                    </select>
                  </label>
                  <label>
                    Title contains
                    <input value={title} onChange={(event) => setTitle(event.target.value)} />
                  </label>
                  <label>
                    Author contains
                    <input value={author} onChange={(event) => setAuthor(event.target.value)} />
                  </label>
                  <label>
                    Subject contains
                    <input value={subject} onChange={(event) => setSubject(event.target.value)} />
                  </label>
                  <label>
                    Publication type
                    <select value={itemType} onChange={(event) => setItemType(event.target.value)}>
                      {ITEM_TYPES.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Published from
                    <input inputMode="numeric" placeholder="e.g. 2014" value={yearFrom} onChange={(event) => setYearFrom(event.target.value)} />
                  </label>
                  <label>
                    Published to
                    <input inputMode="numeric" placeholder="e.g. 2026" value={yearTo} onChange={(event) => setYearTo(event.target.value)} />
                  </label>
                  <label>
                    Sort by
                    <select value={sort} onChange={(event) => setSort(event.target.value)}>
                      {SORTS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="cat-check">
                    <input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} />
                    Only records with available items
                  </label>
                </div>
                <p className="muted">
                  Advanced fields and filters apply to the live IPA Library catalogue search. Choose one publication type at a time.
                </p>
              </details>
            )}
          </form>
        ) : (
          <form id="catalogue-ask" onSubmit={askAi}>
            {askBiblionumber && (
              <div className="notice amber cat-ask-record">
                Asking about catalogue record {askBiblionumber}.{" "}
                <button type="button" className="ghost" onClick={() => setAskBiblionumber("")}>
                  Ask a general catalogue question instead
                </button>
              </div>
            )}
            <label>
              Question for the IPA Research Assistant
              <textarea
                value={askQuestion}
                onChange={(event) => setAskQuestion(event.target.value)}
                placeholder="e.g. Find publications about public sector reform in Ireland"
              />
            </label>
            <div className="row">
              <button className="btn" disabled={askLoading || !askQuestion.trim()}>
                {askLoading ? "Searching catalogue and drafting answer…" : "Ask the IPA Research Assistant"}
              </button>
              <span className="muted">
                Uses the IPA Library backend's existing model client and registered catalogue tools.
              </span>
            </div>
          </form>
        )}
      </section>

      {error && (
        <div role="alert" className="notice amber">
          {error}{" "}
          <a href="https://search.ipa.ie/cgi-bin/koha/opac-search.pl" target="_blank" rel="noreferrer">
            Open the public IPA Library catalogue ↗
          </a>
        </div>
      )}
      <div role="status" aria-live="polite">
        {notice && (
          <p className="notice green">
            {notice} <Link to="/workspace">Open workspace</Link>
          </p>
        )}
      </div>

      {mode === "ask" && (
        <section className="cat-ask-result">
          {askLoading && (
            <div className="card">
              Generating catalogue queries, searching the live IPA catalogue and validating references…
            </div>
          )}
          {askResult && (
            <>
              <div className="card">
                <div className="row">
                  <span className={`badge ${askResult.status === "answered" ? "green" : askResult.status === "insufficient_evidence" ? "amber" : ""}`}>
                    {askResult.status.replace(/_/g, " ")}
                  </span>
                  {askResult.model && <span className="badge gray">{askResult.model}</span>}
                  {askResult.latency_ms != null && <span className="muted">{askResult.latency_ms} ms</span>}
                </div>
                <h2>{askResult.question}</h2>
                {askResult.answer && <p className="cat-answer">{askResult.answer}</p>}
                {!askResult.answer && (askResult.detail || askResult.error) && (
                  <p className="notice amber">{askResult.detail || askResult.error}</p>
                )}
                {askResult.references.length > 0 && (
                  <>
                    <h3>References verified against tool results</h3>
                    {askResult.references.map((ref, index) => (
                      <article key={`${ref.biblionumber}-${index}`} className="cat-reference">
                        <span className="badge gray">
                          {ref.evidence_type === "full_text_excerpt" ? "Full-text excerpt" : "Catalogue metadata"}
                        </span>{" "}
                        <a href={ref.record_url || "#"} target="_blank" rel="noreferrer">
                          {ref.title || `Catalogue record ${ref.biblionumber}`}
                        </a>{" "}
                        <span className="muted">Record {ref.biblionumber}</span>
                        {ref.quote && (
                          <blockquote>
                            “{ref.quote}”{ref.page_number ? ` — page ${ref.page_number}` : ""}
                          </blockquote>
                        )}
                        {ref.resource_url && (
                          <a href={ref.resource_url} target="_blank" rel="noreferrer">
                            Open electronic resource ↗
                          </a>
                        )}
                      </article>
                    ))}
                  </>
                )}
                {askResult.invalid_references.length > 0 && (
                  <details className="cat-advanced">
                    <summary>{askResult.invalid_references.length} reference(s) withheld as unverified</summary>
                    <ul>
                      {askResult.invalid_references.map((item, index) => (
                        <li key={index}>
                          {item.biblionumber || "unknown record"} — {(item.reasons || []).join("; ")}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {askResult.limitations && askResult.limitations.length > 0 && (
                  <details className="cat-advanced">
                    <summary>Limitations and verification notes</summary>
                    <ul>
                      {askResult.limitations.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
              {askResult.execution_trace.length > 0 && (
                <div className="card">
                  <h2>Execution trace — actual catalogue interaction</h2>
                  <ol className="cat-trace">
                    {askResult.execution_trace.map((step) => (
                      <li key={step.step}>
                        <strong>{step.title}</strong> <span className="badge gray">{step.kind}</span>{" "}
                        {step.status && <span className="badge">{step.status.replace(/_/g, " ")}</span>}{" "}
                        {step.duration_ms != null && <span className="muted">{step.duration_ms} ms</span>}
                        {step.summary && (
                          <div className="muted cat-break">
                            {step.summary}{" "}
                            {step.url && (
                              <a href={step.url} target="_blank" rel="noreferrer">
                                {step.url}
                              </a>
                            )}
                          </div>
                        )}
                        {step.error && <div role="alert">{step.error}</div>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {(mode === "ipa" || mode === "both") && live && (
        <section aria-label="IPA Library catalogue results">
          <div className="cat-section-heading">
            <div>
              <h2>
                IPA Library catalogue <span className="badge green">Live public catalogue</span>
              </h2>
              <p className="muted">
                {live.total} result{live.total === 1 ? "" : "s"} for “{live.query}” · page {live.page} of{" "}
                {Math.max(1, Math.ceil(live.total / live.limit))}. {live.note}
              </p>
            </div>
            <div className="row">
              <button className="ghost" disabled={loading || live.page <= 1} onClick={() => void runSearch(live.page - 1)}>
                Previous
              </button>
              <button className="ghost" disabled={loading || !live.has_more} onClick={() => void runSearch(live.page + 1)}>
                Next
              </button>
            </div>
          </div>
          {live.results.length === 0 && <p className="card">No records matched in the live IPA Library catalogue.</p>}
          {live.results.map((record) => {
            const availabilityInfo = availability[record.biblionumber];
            const docState = documents[record.biblionumber];
            const doc = typeof docState === "object" ? docState : undefined;
            return (
              <article key={record.biblionumber} className="card cat-result">
                <div className="row cat-result-top">
                  <div>
                    <span className="badge green">IPA Library catalogue</span>{" "}
                    <span className="muted">Record {record.biblionumber}</span>
                    {record.publication_year && <span className="muted"> · {record.publication_year}</span>}
                    <h3>
                      <a href={record.record_url} target="_blank" rel="noreferrer">
                        {record.title}
                      </a>
                    </h3>
                    <p className="muted">
                      {record.authors.length ? record.authors.join("; ") : "Author not listed"}
                      {record.publisher ? ` · ${record.publisher}` : ""}
                      {record.series.length ? ` · Series: ${record.series.join("; ")}` : ""}
                    </p>
                    <CourseLink title={record.title} subjects={record.subjects} />
                      {record.subjects.length > 0 && <p className="muted">Subjects: {record.subjects.join("; ")}</p>}
                    {record.availability_summary && (
                      <p className="muted">
                        <strong>Holdings:</strong> {record.availability_summary}
                      </p>
                    )}
                  </div>
                  <span className={`badge ${record.available === true ? "green" : record.available === false ? "amber" : "gray"}`}>
                    {record.available === true ? "Available" : record.available === false ? "Not available" : "Availability unknown"}
                  </span>
                </div>
                {(record.online_resources || []).length > 0 && (
                  <div className="cat-resources">
                    <strong>Electronic resources</strong>
                    <ul>
                      {(record.online_resources || []).map((resource, index) => (
                        <li key={`${resource.url}-${index}`}>
                          <a href={resource.url} target="_blank" rel="noreferrer">
                            {resource.label || "Open electronic resource"} ↗
                          </a>{" "}
                          <span className="muted">{resourceDescription(resource.kind, resource.requires_login)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="row cat-actions">
                  <a className="ghost cat-button-link" href={record.record_url} target="_blank" rel="noreferrer">
                    View original catalogue record ↗
                  </a>
                  <button className="ghost" disabled={busyAction === `availability-${record.biblionumber}`} onClick={() => void checkAvailability(record)}>
                    {busyAction === `availability-${record.biblionumber}` ? "Checking…" : "Check availability"}
                  </button>
                  <button className="ghost" disabled={busyAction === `document-${record.biblionumber}`} onClick={() => void retrieveDocument(record)}>
                    {busyAction === `document-${record.biblionumber}` ? "Retrieving…" : "Retrieve accessible document"}
                  </button>
                  <button className="ghost" onClick={() => saveReference(record)}>
                    Add reference to workspace
                  </button>
                  <button className="ghost" disabled={busyAction === `import-${record.biblionumber}`} onClick={() => void importDocument(record)}>
                    {busyAction === `import-${record.biblionumber}` ? "Importing…" : "Import document to local workspace"}
                  </button>
                  <button className="ghost" onClick={() => askAboutRecord(record)}>
                    Ask AI about this record
                  </button>
                </div>
                {availabilityInfo && (
                  <div className="cat-detail-panel">
                    <strong>Availability — {availabilityInfo.summary}</strong>
                    {availabilityInfo.items.length > 0 && (
                      <table>
                        <thead>
                          <tr>
                            <th>Item type</th>
                            <th>Library / location</th>
                            <th>Call number</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {availabilityInfo.items.map((item, index) => (
                            <tr key={index}>
                              <td>{item.item_type || "—"}</td>
                              <td>{[item.current_library, item.shelving_location].filter(Boolean).join(" — ") || "—"}</td>
                              <td>{item.call_number || "—"}</td>
                              <td>{item.status || "Unknown"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <p className="muted">{availabilityInfo.note}</p>
                  </div>
                )}
                {doc && (
                  <div className="notice green cat-document">
                    <strong>
                      Publicly accessible document: {doc.filename} ({doc.content_type}, {Math.round(doc.size_bytes / 1024)} KB,{" "}
                      {doc.chunk_count} passages)
                    </strong>
                    <div className="cat-break">
                      SHA-256 {doc.sha256} ·{" "}
                      <a href={doc.resource_url} target="_blank" rel="noreferrer">
                        {doc.resource_url}
                      </a>
                    </div>
                    <pre>{doc.text_preview.slice(0, 700)}</pre>
                  </div>
                )}
                {typeof docState === "string" && (
                  <p className="notice amber">
                    {docState} Catalogue metadata, reference saving and availability remain available.
                  </p>
                )}
              </article>
            );
          })}
        </section>
      )}

      {(mode === "repository" || mode === "both") && repositoryQuery && (
        <section aria-label="Digital Repository results">
          <div className="cat-section-heading">
            <div>
              <h2>
                Digital Repository <span className="badge gray">This repository</span>
              </h2>
              <p className="muted">
                {repositoryResults.length} document{repositoryResults.length === 1 ? "" : "s"} for “{repositoryQuery}” · deterministic
                keyword search (no AI required).
              </p>
            </div>
          </div>
          {repositoryResults.length === 0 && <p className="card">No matching documents in the Digital Repository.</p>}
          {repositoryResults.map((hit) => (
            <article key={hit.document.id} className="card cat-result">
              <span className="badge gray">Digital Repository</span>{" "}
              <span className="muted">Document {hit.document.id}</span>
              <h3>
                <Link to={`/documents/${hit.document.id}`}>{hit.document.title}</Link>
              </h3>
              <p className="muted">
                {hit.document.license} · {hit.passages.length} matching passage(s)
              </p>
              <blockquote>{hit.bestPassage.passage.text.slice(0, 360)}</blockquote>
              <Link to={`/documents/${hit.document.id}`}>Open document →</Link>
            </article>
          ))}
        </section>
      )}

      <p className="muted cat-footnote">
        Catalogue metadata is separate from full-text evidence. Restricted or subscription-only resources are identified
        but not retrieved or bypassed. The static Demo stores saved references and imported document previews in this
        browser; the full IPA Library imports documents into a signed-in research workspace.{" "}
        <Link to="/help/catalogue">Catalogue integration help</Link>
      </p>
    </section>
  );
}

export function SavedCataloguePanel() {
  const [items, setItems] = useState(() => loadSavedCatalogueItems());
  if (!items.length) return null;
  return (
    <section className="card">
      <h2>Saved catalogue items</h2>
      <p className="muted">
        References and accessible documents saved from the public IPA Library catalogue in this browser. Workspace
        imports in the full application are stored as private drafts.
      </p>
      {items.map((item) => (
        <article key={item.biblionumber} className="item cat-saved-item">
          <div className="row">
            <span className="badge green">IPA Library catalogue</span>
            <span className="muted">Record {item.biblionumber}</span>
            <span className={`badge ${item.kind === "document" ? "green" : "gray"}`}>
              {item.kind === "document" ? "Imported document" : "Reference"}
            </span>
            <button
              className="ghost"
              onClick={() => setItems(removeSavedCatalogueItem(item.biblionumber))}
            >
              Remove
            </button>
          </div>
          <h3>
            <a href={item.record_url} target="_blank" rel="noreferrer">
              {item.title} ↗
            </a>
          </h3>
          <p className="muted">
            {(item.authors || []).join("; ")}
            {item.publisher ? ` · ${item.publisher}` : ""}
            {item.publication_year ? ` · ${item.publication_year}` : ""}
          </p>
          {item.availability_summary && <p className="muted">{item.availability_summary}</p>}
          {item.electronic_resources?.length > 0 && (
            <p className="muted">
              Electronic resources:{" "}
              {item.electronic_resources.slice(0, 3).map((resource, index) => (
                <span key={index}>
                  {index > 0 ? "; " : ""}
                  <a href={resource.url} target="_blank" rel="noreferrer">
                    {resource.label || "Open resource"}
                  </a>
                  {resource.requires_login ? " (subscription/login required)" : ""}
                </span>
              ))}
            </p>
          )}
          {item.document && (
            <div className="notice green">
              <strong>
                Imported: {item.document.filename} ({item.document.content_type}, {item.document.chunk_count} passages)
              </strong>
              <div className="cat-break">
                SHA-256 {item.document.sha256} ·{" "}
                <a href={item.document.resource_url} target="_blank" rel="noreferrer">
                  original public document ↗
                </a>
              </div>
              <pre>{item.document.text_preview.slice(0, 500)}</pre>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

export function CatalogueHelp() {
  return (
    <article className="catalogue guide">
      <Link to="/help">Help Centre</Link>
      <h1>IPA Catalogue Integration</h1>
      <p>
        The compiled IPA Demo can search the existing public IPA Library catalogue at{" "}
        <a href="https://search.ipa.ie/cgi-bin/koha/opac-search.pl" target="_blank" rel="noreferrer">
          search.ipa.ie
        </a>{" "}
        through the IPA Library backend bridge. No privileged IPA credentials are required for public catalogue
        access, and Koha is not modified.
      </p>
      <h2>Search modes</h2>
      <ul>
        <li>
          <strong>Search IPA Library</strong> — live public Koha OPAC bibliographic results, availability summaries and
          electronic resource links.
        </li>
        <li>
          <strong>Search Digital Repository</strong> — deterministic keyword search over this compiled edition; no AI
          required.
        </li>
        <li>
          <strong>Search Both</strong> — both searches together with clear source labels.
        </li>
        <li>
          <strong>Ask AI</strong> — the existing IPA Research Assistant plans the search, calls registered catalogue
          tools (search, record, availability, document, import), and drafts an answer whose references are checked
          against actual tool results. The execution trace shows each real step.
        </li>
      </ul>
      <h2>Publication actions</h2>
      <ul>
        <li><strong>View original catalogue record</strong> opens the original Koha record.</li>
        <li><strong>Check availability</strong> shows physical holdings, locations, call numbers and status.</li>
        <li><strong>Open electronic resource</strong> opens links listed by the catalogue; subscription or login resources are marked and never bypassed.</li>
        <li><strong>Retrieve accessible document</strong> downloads and parses a publicly accessible full text (for example a public PDF) and shows its checksum, size and passage count.</li>
        <li><strong>Add reference to workspace</strong> stays in this browser in the static Demo; the full IPA Library saves it to a signed-in research project.</li>
        <li><strong>Import document to local workspace</strong> saves the metadata and a bounded text preview in this browser; the full application imports it as a private draft document with indexed passages for the project research assistant.</li>
        <li><strong>Ask AI about this record</strong> asks a question about the selected record and its accessible full text.</li>
      </ul>
      <h2>Standalone Demo limitation</h2>
      <p>
        The compiled Demo is static and has no backend of its own. Live catalogue and Ask AI modes require the IPA
        Library backend bridge to be reachable at <code>/api/v1/catalogue</code> (for example through the local
        qualification server proxy). When the bridge is unavailable, search modes report that clearly and offer a
        direct link to the public catalogue; they never simulate results. Catalogue metadata is not full-text evidence,
        and public full text is available only where a catalogue record links directly to an accessible document.
      </p>
      <h2>Limitations and future API</h2>
      <p>
        The public Koha installation currently exposes public OPAC HTML and OpenSearch RSS but no SRU/REST. The
        lightweight adapter handles timeouts, rate limiting, caching, pagination bounds, response validation and typed
        errors. When an authorised IPA catalogue API is provided, point the adapter at it without changing the UI or AI
        tools. Restricted or unavailable documents remain accurately reported.
      </p>
    </article>
  );
}
