import { MAIN_ID, SkipLink, usePageChrome } from "./components/PageChrome";
import { installScrollRegions } from "./lib/scrollRegions";
import { Courses, Brand, Landing, RelatedCourse } from "./Courses";
import fixtureUrl from "../research/ipa-workspace-research-upgraded.json?url";
import { Portable } from "./Portable";
import { corpus,compile,transfer } from "./lib/transfer";
import {loadProjects,saveProjects} from "./lib/researchProject";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useParams,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  BundleError,
  BundleReader,
  type BundleDocument,
  type BundleManifest,
  type BundlePassage,
  type NamedEntity,
} from "./lib/bundle";
import {
  aggregateDocuments,
  buildIndex,
  highlight,
  reciprocalRankFusion,
  searchPassages,
  semanticSearch,
  type PassageHit,
  type SearchIndex,
} from "./lib/search";
import { BrowserEmbedder, EMBEDDING_MODEL_ID, type EmbedderStatus } from "./lib/embeddings";
import { AcademicDetails, CitationPanel, DiscoveryPanel } from "./components/PublicationIntelligence";
import { ScholarlyRecord } from "./components/ScholarlyRecord";
import { ProjectsPage, ProjectPage } from "./components/ResearchPages";
import { ClipButton, FindRelatedPassages, RelatedResearch } from "./components/ResearchActions";
import { filterDocuments, parseFilters } from "./lib/discovery";
import { trace } from "./lib/observability";
import { briefToJson, briefToMarkdown, buildExtractiveBrief } from "./lib/research";
import {
  addEntry,
  loadWorkspace,

} from "./lib/workspace";
import {
  clearAll,
  exportMemory,
  loadMemory,
  recordDocumentVisit,
  recordPassageView,
  recordSearch,
  relativeAge,
  removeEntry as removeMemoryEntry,
  setEnabled as setMemoryEnabled,
  type MemoryState,
} from "./lib/researchMemory";
import { Assistant, AssistantHelp } from "./Assistant";
import { Catalogue, CatalogueHelp, SavedCataloguePanel } from "./Catalogue";
import {
  detectBrowserAI,
  statusForCapability,
  type AiStatus,
} from "./lib/browserAI";

interface LibraryState {
  reader: BundleReader;
  manifest: BundleManifest;
  documents: BundleDocument[];
  passages: BundlePassage[];
  collections: NamedEntity[];
  authors: NamedEntity[];
  subjects: NamedEntity[];
  index: SearchIndex;
}

function useLibrary(): { library: LibraryState | null; error: string | null; loading: boolean } {
  const [library, setLibrary] = useState<LibraryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const reader = new BundleReader();
    (async () => {
      try {
        const manifest = await reader.manifest();
        const [documents, passages, collections, authors, subjects] = await Promise.all([
          reader.documents(),
          reader.passages(),
          reader.collections(),
          reader.authors(),
          reader.subjects(),
        ]);
        if (cancelled) return;
        const authorNames = new Map(authors.map((author) => [author.id, author.name]));
        const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]));
        const enriched = documents.map((document) => ({
          ...document,
          authorNames: document.author_ids
            .map((id) => authorNames.get(id))
            .filter(Boolean) as string[],
          subjectNames: document.subject_ids
            .map((id) => subjectNames.get(id))
            .filter(Boolean) as string[],
        }));
        setLibrary({
          reader,
          manifest,
          documents: enriched,
          passages,
          collections,
          authors,
          subjects,
          index: buildIndex(passages),
        });
      } catch (exc) {
        if (!cancelled) {
          setError(
            exc instanceof BundleError
              ? exc.message
              : `Could not load the compiled bundle: ${String(exc)}`,
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return { library, error, loading };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function download(filename: string, content: string, type = "text/plain"): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Citation-to-source navigation. The document title opens the catalogue
 * record; this opens the original evidence at the cited page when the library
 * has a source for it:
 *
 *   redistributable original included -> embedded viewer at the page
 *   public PDF source URL             -> source URL with a #page=N fragment
 *   official publication page        -> the source page
 *   no source                        -> the limitation, with the passage kept
 */
function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function SourceLink({ document, page }: { document: BundleDocument; page?: number | null }) {
  const [current, setCurrent] = useState<number | null>(page ?? null);
  const original = document.original;
  if (original) {
    const base = `./bundle/${original.file}`;
    const href = `${base}${current ? `#page=${current}` : ""}`;
    const embeddable = (original.content_type || "").toLowerCase().includes("pdf");
    return (
      <details>
        <summary>
          View source{current ? ` · Page ${current}` : ""}
        </summary>
        <div className="row" style={{ margin: "0.4rem 0" }}>
          <button className="ghost" aria-label="Previous source page"
            onClick={() => setCurrent(Math.max(1, (current ?? 1) - 1))}>Previous</button>
          <button className="ghost" aria-label="Next source page"
            onClick={() => setCurrent((current ?? 1) + 1)}>Next</button>
          <a href={href} target="_blank" rel="noreferrer">Open in new tab</a>
          <a href={base} download>Download original</a>
        </div>
        {embeddable ? (
          <iframe title="Original document" src={href} sandbox="allow-same-origin allow-downloads"
            style={{ width: "100%", height: "70vh", border: "1px solid #d8e0ea" }} />
        ) : (
          <p className="muted">
            This format is not embedded. Open it in a new tab or download it; it is never executed
            inside this application.
          </p>
        )}
      </details>
    );
  }
  const source = safeHttpUrl(document.source_url);
  if (source) {
    const isPdf = /\.pdf($|[?#])/i.test(source);
    const href = isPdf && page ? `${source}#page=${page}` : source;
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {isPdf ? `View source${page ? ` · Page ${page}` : ""}` : "Open original publication"}
      </a>
    );
  }
  return <span>Original not available in this edition - the extracted passage is shown above.</span>;
}

function Layout({ children, status }: { children: React.ReactNode; status: AiStatus }) {
  const main = usePageChrome();
  useEffect(() => installScrollRegions(), []);
  const links = [
    ["/", "Overview"],
    ["/library", "Library"],
    ["/search", "Search"],
    ["/catalogue", "IPA Catalogue"],
    ["/research", "Research"],
    ["/courses", "Courses"],
    ["/projects", "Research Projects"],
    ["/workspace", "Workspace"],
    ["/history", "History"],
    ["/institutions", "Institutions"],
    ["/assistant", "Research Assistant"],
    ["/about", "About"],
    ["/help", "Help"],
  ];
  return (
    <div className="ipaPublic">
      <SkipLink />
      <header className="site">
        <Brand />
        <nav aria-label="Main">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => (isActive ? "active" : "")}>
              {label}
            </NavLink>
          ))}
        </nav>
        <Link
          className="ai-indicator"
          to="/assistant"
          aria-label={`IPA Research Assistant: ${status}`}
        >
          {status}
        </Link>
      </header>
      <main ref={main} id={MAIN_ID} tabIndex={-1}>{children}</main>
      <footer className="site">
        Compiled from IPA Library public documents. Government of Ireland material
        is re-used under the PSI licence (CC BY 4.0) with attribution. This is an
        independent demonstrator and is not an official IPA service.
      </footer>
    </div>
  );
}

function Overview({ library }: { library: LibraryState }) {
  const { manifest, documents, passages } = library;
  return (
    <>
      <Landing browse="/library" research="/research"
        summary={`Search ${documents.length} public documents and ${passages.length.toLocaleString()} indexed passages, or find an IPA course related to your research.`} />
      <div className="grid">
        <div className="card">
          <h2>Library search</h2>
          <p className="muted">Find passages by keyword or meaning across the collection.</p>
          <Link to="/search">Search the library</Link>
        </div>
        <div className="card">
          <h2>Research Projects</h2>
          <p className="muted">
            Keep sources, evidence, themes, questions and a draft research document together.
            Open a source and choose Save to project to collect evidence.
          </p>
          <Link to="/projects">Open research projects →</Link>
        </div>
        <div className="card">
          <h2>Workspace</h2>
          <p className="muted">Import the example on Irish AI policy, check sources and continue your research.</p>
          <Link to="/workspace">Open workspace →</Link>
        </div>
        <div className="card">
          <h2>IPA Catalogue</h2>
          <p>Search the live public IPA Library catalogue alongside this Digital Repository.</p>
          <Link to="/catalogue">Search IPA Library →</Link>
        </div>
        <div className="card">
          <h2>IPA Research Assistant</h2>
          <p>Ask about evidence in a saved brief on supported devices.</p>
          <Link to="/assistant">Open assistant →</Link>
        </div>
      </div>
      <div className="card">
        <details><summary>Library edition details</summary>
        <dl className="kv">
          <dt>Schema</dt><dd>{manifest.schema}</dd>
          <dt>Bundle version</dt><dd>{manifest.bundle_version}</dd>
          <dt>Compiler</dt><dd>{manifest.compiler_version}</dd>
          <dt>Compiled at</dt><dd>{manifest.compiled_at}</dd>
          <dt>Corpus fingerprint</dt><dd><code>{manifest.corpus_fingerprint}</code></dd>
          <dt>Embedding model</dt><dd>{manifest.embeddings.model} ({manifest.embeddings.dimension} dims, {manifest.embeddings.dtype})</dd>
        </dl></details>
      </div>
    </>
  );
}

function LibraryPage({ library }: { library: LibraryState }) {
  const [filter, setFilter] = useState("");
  const [collectionId, setCollectionId] = useState<number | "">("");
  const collectionsById = useMemo(
    () => new Map(library.collections.map((collection) => [collection.id, collection])),
    [library.collections],
  );
  const documents = library.documents.filter((doc) => {
    if (collectionId !== "" && doc.collection_id !== collectionId) return false;
    if (!filter.trim()) return true;
    return doc.title.toLowerCase().includes(filter.toLowerCase());
  });
  return (
    <>
      <h1>Library</h1>
      <p><Link to="/courses">Browse IPA courses by discipline</Link></p>
      <div className="card row">
        <input
          aria-label="Filter by title"
          placeholder="Filter by title…"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          style={{ flex: 1, minWidth: 220 }}
        />
        <select
          aria-label="Collection"
          value={collectionId}
          onChange={(event) =>
            setCollectionId(event.target.value === "" ? "" : Number(event.target.value))
          }
        >
          <option value="">All collections</option>
          {library.collections.map((collection) => (
            <option key={collection.id} value={collection.id}>
              {collection.name}
            </option>
          ))}
        </select>
        <span className="muted">{documents.length} documents</span>
      </div>
      <div className="list">
        {documents.map((doc) => (
          <Link key={doc.id} to={`/documents/${doc.id}`} className="item">
            <strong>{doc.title}</strong>
            <div className="muted">
              {doc.publication_date ? `${doc.publication_date.slice(0, 10)} · ` : ""}
              {doc.collection_id ? collectionsById.get(doc.collection_id)?.name ?? "Collection" : "Uncollected"}
              {" · "}{doc.passage_count} passages
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

function DocumentPage({ library }: { library: LibraryState }) {
  const { id } = useParams();
  const documentId = Number(id);
  const document = library.documents.find((doc) => doc.id === documentId);
  const [limit, setLimit] = useState(40);
  useEffect(() => {
    if (!document) return;
    recordDocumentVisit(loadMemory(), { id: document.id, title: document.title });
    // Recorded once per opened document; bounded and local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document?.id]);
  if (!document) return <p>Document not found in this compiled edition.</p>;
  const passages = library.passages.filter((passage) => passage.document_id === documentId);
  const authorNames = document.author_ids
    .map((authorId) => library.authors.find((author) => author.id === authorId)?.name)
    .filter(Boolean) as string[];
  const subjectNames = document.subject_ids
    .map((subjectId) => library.subjects.find((subject) => subject.id === subjectId)?.name)
    .filter(Boolean);
  return (
    <>
      <h1>{document.title}</h1>
      <RelatedCourse title={document.title} subjects={subjectNames as string[]} />
      <div className="card">
        <dl className="kv">
          <dt>Document id</dt><dd>{document.id}</dd>
          <dt>Licence</dt><dd>{document.license}</dd>
          <dt>Attribution</dt><dd>{document.attribution ?? "See source"}</dd>
          {authorNames.length > 0 && <><dt>Authors</dt><dd>{authorNames.join(", ")}</dd></>}
          {subjectNames.length > 0 && <><dt>Subjects</dt><dd>{subjectNames.join(", ")}</dd></>}
          {document.publication_date && <><dt>Published</dt><dd>{document.publication_date.slice(0, 10)}</dd></>}
          <dt>Checksum</dt><dd><code>{document.checksum}</code></dd>
          <dt>Passages</dt><dd>{document.passage_count}</dd>
          <dt>Original file</dt>
          <dd>
            {document.original
              ? <a href={`./bundle/${document.original.file}`} target="_blank" rel="noreferrer">Open original ({Math.round(document.original.file_size / 1024)} KB)</a>
              : document.source_url
                ? <a href={document.source_url} target="_blank" rel="noreferrer">{document.source_url}</a>
                : "Not distributed in this compiled edition; available in the full application."}
          </dd>
        </dl>
        {document.description && <p className="muted">{document.description}</p>}
      </div>
      <AcademicDetails document={document} />
      <ScholarlyRecord reader={library.reader} documentId={document.id} />
      <CitationPanel document={document} authorNames={authorNames} />
      <RelatedResearch document={document} library={library} />

      <div className="card">
        <h2>Indexed passages</h2>
        {passages.slice(0, limit).map((passage) => (
          <div
            key={passage.id}
            className="item"
            style={{ marginBottom: "0.5rem", cursor: "pointer" }}
            onClick={() => recordPassageView(loadMemory(), passage, document.title)}
            title="Click to remember this passage"
          >
            <div className="muted">
              chunk {passage.chunk_index}
              {passage.section ? ` · ${passage.section}` : ""}
              {passage.page_number ? ` · page ${passage.page_number}` : ""}
            </div>
            <p>{passage.text}</p>
            <div className="muted">
              <SourceLink document={document} page={passage.page_number} />
            </div>
            <div className="row" style={{ flexWrap: "wrap", marginTop: "0.4rem" }}>
              <ClipButton document={document} passage={passage} compact />
              <FindRelatedPassages document={document} passage={passage} library={library} />
            </div>
          </div>
        ))}
        {passages.length > limit && (
          <button className="ghost" onClick={() => setLimit(limit + 40)}>
            Show more ({passages.length - limit} remaining)
          </button>
        )}
      </div>
    </>
  );
}

function SearchPage({ library }: { library: LibraryState }) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const [input, setInput] = useState(query);
  useEffect(() => {
    if (query.trim()) recordSearch(loadMemory(), query);
  }, [query]);
  const [mode, setMode] = useState<"keyword" | "semantic" | "hybrid">("hybrid");
  const [embedder] = useState(() => new BrowserEmbedder());
  const [embedderStatus, setEmbedderStatus] = useState<EmbedderStatus>({
    state: "idle",
    detail: "not loaded",
    model: "",
    progress: null,
  });
  const [embeddings, setEmbeddings] = useState<Float32Array | null>(null);
  const [semanticHits, setSemanticHits] = useState<PassageHit[]>([]);
  const [semanticLatency, setSemanticLatency] = useState<number | null>(null);
  const [semanticError, setSemanticError] = useState<string | null>(null);

  useEffect(() => () => embedder.terminate(), [embedder]);

  // The embedding model is initialised as soon as the search page opens: the
  // customer should never have to enable AI manually. Keyword retrieval stays
  // available the whole time.
  const initialise = useCallback(async () => {
    embedder.onStatus = setEmbedderStatus;
    setSemanticError(null);
    try {
      await embedder.load();
      setEmbeddings(await library.reader.embeddings());
    } catch (error) {
      setSemanticError(String(error));
    }
  }, [embedder, library.reader]);

  useEffect(() => {
    void initialise();
  }, [initialise]);

  const semanticReady = embedderStatus.state === "ready" && embeddings !== null;
  const aiFailed = embedderStatus.state === "failed" || embedderStatus.state === "unsupported" || !!semanticError;
  const effectiveMode = mode === "keyword" || semanticReady ? mode : "keyword";

  const selectMode = (value: "keyword" | "semantic" | "hybrid") => {
    setMode(value);
    if (value !== "keyword" && !semanticReady && !aiFailed) return; // already initialising
    if (value !== "keyword" && !semanticReady && aiFailed) {
      // An explicit selection retries a failed initialisation.
      embedder.terminate();
      void initialise();
    }
  };

  const aiStatus = semanticReady
    ? "Intelligent search ready"
    : aiFailed
      ? "Intelligent search unavailable - keyword search remains available"
      : embedderStatus.state === "loading" && embedderStatus.progress?.progress != null
        ? `Preparing intelligent search… ${Math.round((embedderStatus.progress.progress ?? 0) * 100)}%`
        : "Preparing intelligent search…";

  // Eligible institutional population: filters are applied to the candidate
  // set before ranking, never after an unbounded top-k.
  const eligibleDocumentIds = useMemo(() => {
    const filters = parseFilters(params);
    return new Set(filterDocuments(library.documents, filters).map((document) => document.id));
  }, [params, library.documents]);

  const keywordHits = useMemo(
    () =>
      searchPassages(query, library.passages, library.documents, library.index, {
        limit: 120,
      }).filter((hit) => eligibleDocumentIds.has(hit.passage.document_id)).slice(0, 60),
    [query, library, eligibleDocumentIds],
  );

  useEffect(() => {
    let cancelled = false;
    if (mode === "keyword" || !query || embedderStatus.state !== "ready" || !embeddings) {
      setSemanticHits([]);
      return;
    }
    (async () => {
      try {
        const started = performance.now();
        const { vectors } = await embedder.embed([query]);
        if (cancelled) return;
        const hits = semanticSearch(
          new Float32Array(vectors[0]),
          library.passages,
          library.documents,
          embeddings,
          library.manifest.embeddings.dimension,
          { limit: 60, documentIds: eligibleDocumentIds },
        );
        setSemanticHits(hits);
        setSemanticLatency(round1(performance.now() - started));
        setSemanticError(null);
      } catch (error) {
        if (!cancelled) setSemanticError(String(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, query, embedderStatus.state, embeddings, library, embedder, eligibleDocumentIds]);

  const hits =
    effectiveMode === "keyword"
      ? keywordHits
      : effectiveMode === "semantic"
        ? semanticHits
        : reciprocalRankFusion([keywordHits, semanticHits]);
  const documents = aggregateDocuments(hits);

  useEffect(() => {
    if (!query) return;
    trace.record("retrieval", {
      mode,
      passages: hits.length,
      documents: documents.length,
      semanticLatencyMs: semanticLatency,
    });
  }, [query, mode, hits.length, documents.length, semanticLatency]);
  return (
    <>
      <h1>Search</h1>
      <form
        className="card row"
        onSubmit={(event) => {
          event.preventDefault();
          setParams(input.trim() ? { q: input } : {});
        }}
      >
        <input
          style={{ flex: 1, minWidth: 240 }}
          placeholder="Search the public library…"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button className="btn" type="submit">Search</button>
      </form>
      <div className="card">
        <div className="row" role="group" aria-label="Search mode">
          <span className="muted">Search mode</span>
          {([
            ["hybrid", "Hybrid"],
            ["keyword", "Keyword"],
            ["semantic", "Semantic"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              className={mode === value ? "btn" : "ghost"}
              aria-pressed={mode === value}
              onClick={() => selectMode(value)}
            >
              {label}
            </button>
          ))}
          <span
            className={`badge ${semanticReady ? "green" : aiFailed ? "amber" : "gray"}`}
            role="status"
            aria-live="polite"
          >
            {aiStatus}
          </span>
        </div>
        <p className="muted">
          {mode === "hybrid"
            ? "Combines keyword matching with AI-powered understanding."
            : mode === "semantic"
              ? "Uses AI to match meaning, even when the words differ."
              : "Matches the words you type exactly - fastest, no AI required."}
        </p>
        <p className="muted">Search queries are processed privately in your browser.</p>
        {!semanticReady && !aiFailed && embedderStatus.state === "loading" && (
          <p className="muted" aria-live="polite">
            Preparing intelligent search on this device.
          </p>
        )}
        {!semanticReady && !aiFailed && (
          <p className="notice amber">
            Keyword results are shown while intelligent search prepares. The search
            model is downloaded once and cached by your browser.
          </p>
        )}
        {aiFailed && (
          <p className="notice amber">
            Intelligent search unavailable - keyword search remains available.
          </p>
        )}
        {semanticReady && (
          <details><summary>Search details</summary><p className="muted">
            {embedderStatus.model} · matches queries to related passages using stored meaning representations
            {semanticLatency !== null ? ` · last query ${semanticLatency} ms` : ""}
          </p></details>
        )}
        {semanticError && (
          <p className="notice red">
            Intelligent search could not start on this device. Keyword search remains available.
            <details>
              <summary>Technical details</summary>
              <code>{semanticError}</code>
            </details>
          </p>
        )}
      </div>
      {query && (
        <>
          <p className="muted">
            {hits.length} passages in {documents.length} documents for “{query}” ({mode} mode).
          </p>
          {documents.map((hit) => (
            <div key={hit.document.id} className="card">
              <h3>
                <Link to={`/documents/${hit.document.id}`}>{hit.document.title}</Link>
              </h3>
              <blockquote>
                {highlight(hit.bestPassage.passage.text.slice(0, 420), hit.bestPassage.matchedTerms).map(
                  (part, index) =>
                    part.match ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
                )}
              </blockquote>
              <div className="muted">
                Best match {hit.bestPassage.score.toFixed(3)} · {hit.passages.length} matching passages
              </div>
              <div className="muted">
                <SourceLink document={hit.document} page={hit.bestPassage.passage.page_number} />
              </div>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <ClipButton document={hit.document} passage={hit.bestPassage.passage} compact />
                <FindRelatedPassages document={hit.document} passage={hit.bestPassage.passage} library={library} />
              </div>
            </div>
          ))}
          {!hits.length && <p>No passage matched. Try broader keywords.</p>}
        </>
      )}

      <DiscoveryPanel documents={library.documents} />
    </>
  );
}

function ResearchPage({ library }: { library: LibraryState }) {
  const [question, setQuestion] = useState("");
  const [brief, setBrief] = useState<ReturnType<typeof buildExtractiveBrief> | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const run = () => {
    const hits = searchPassages(question, library.passages, library.documents, library.index, {
      limit: 40,
    });
    setBrief(buildExtractiveBrief(question, hits));
    setSaved(null);
  };
  return (
    <>
      <h1>Research</h1>
      <div className="card">
        <textarea
          placeholder="Ask a research question about the public library…"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <div className="row" style={{ marginTop: "0.5rem" }}>
          <button className="btn" disabled={!question.trim()} onClick={run}>Create research brief</button>
          {brief && (
            <>
              <button
                className="ghost"
                onClick={() => {
                  setSaved(addEntry(loadWorkspace(), brief).length ? "saved" : null);
                }}
              >
                Save to workspace
              </button>
              <button className="ghost" onClick={() => download("research-brief.md", briefToMarkdown(brief))}>
                Export Markdown
              </button>
              <button className="ghost" onClick={() => download("research-brief.json", briefToJson(brief), "application/json")}>
                Export JSON
              </button>
            </>
          )}
        </div>
        {saved && <p className="notice green">Saved to the local workspace.</p>}
      </div>
      {brief && (
        <div className="card">
          <div className="row">
            <span className={`badge ${brief.status === "answered" ? "green" : "amber"}`}>
              {brief.status === "answered" ? "Evidence found" : "Insufficient evidence"}
            </span>
            <span className="badge gray">Quoted evidence</span>
            <span className="muted">{brief.groups.length} documents · {brief.groups.reduce((total, group) => total + group.passages.length, 0)} passages</span>
          </div>
          {brief.groups.map((group) => (
            <div key={group.document.id}>
              <h3><Link to={`/documents/${group.document.id}`}>{group.document.title}</Link></h3>
              {group.passages.map((passage) => {
                const full = library.passages.find((item) => item.id === passage.passageId);
                return (
                  <blockquote key={passage.passageId}>
                    {passage.quote}
                    <div className="muted">
                      passage {passage.passageId}
                      {passage.section ? ` · ${passage.section}` : ""}
                      {passage.pageNumber ? ` · page ${passage.pageNumber}` : ""}
                    </div>
                    <div className="muted">
                      <SourceLink document={group.document} page={passage.pageNumber} />
                    </div>
                    {full && (
                      <div className="row" style={{ flexWrap: "wrap" }}>
                        <ClipButton document={group.document} passage={full} compact />
                        <FindRelatedPassages document={group.document} passage={full} library={library} />
                      </div>
                    )}
                  </blockquote>
                );
              })}
            </div>
          ))}
          {!brief.groups.length && <p>No matching evidence was found. The library abstains rather than inventing an answer.</p>}
          <ul className="muted">
            {brief.limitations.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      )}
    </>
  );
}

function WorkspacePage({library}:{library:LibraryState}) {
 const navigate=useNavigate();
 const resolve=useMemo(()=>corpus(library.documents,library.passages),[library]);
 return <><h1>Research workspace</h1>
 <p>New here? Download the example, select <strong>Import workspace</strong> and review the four briefs before saving a new copy. Open a brief to ask about its evidence.</p>
 <a href={fixtureUrl} download="ipa-workspace-research-upgraded.json">Download the Ireland digital and AI policy workspace</a>
 <Portable storageKey="ipa.demo.workspace.v1" resolve={resolve} compile={compile} transfer={async(e,rows)=>{
 const p=transfer(e,rows);
 const projects=loadProjects();
 if(projects.length>=50||!saveProjects([p,...projects]))throw Error("Project storage full. Export and clear space first.");
 navigate("/projects/"+p.id);
 }}/>
 <SavedCataloguePanel /></>;
}

function AboutPage() {
  return (
    <>
      <h1>About</h1>
      <p>
        This is the <strong>compiled browser edition</strong> of IPA Library, an intelligent
        digital research repository. It is a static application: the knowledge, embeddings,
        search index and capabilities are compiled ahead of time by IPA Library, and the
        visitor's browser supplies the runtime.
      </p>
      <p>
        The full application provides document ingestion, PostgreSQL + pgvector storage,
        evaluation, administration and multi-model research. This edition demonstrates
        selected capabilities: browsing, keyword retrieval, evidence extraction and a local
        research workspace.
      </p>
      <h2>Compiled Intelligence</h2>
      <p>
        Three forms of intelligence coexist here: <strong>precomputed</strong> (embeddings,
        metadata), <strong>deterministic</strong> (ranking, citations, filters) and
        <strong>runtime</strong> (browser-managed AI where the device supports it).
      </p>
      <p className="muted">
        Independent demonstrator. Not an official IPA service and not evidence of
        procurement compliance.
      </p>
    </>
  );
}

function HelpPage() {
  const items = [
    ["Where is the data?", "The compiled bundle is served as static files next to this application. No database or API is required."],
    ["Does search use AI?", "Hybrid search combines exact words with related meanings. It works independently of the assistant."],
    ["Is my research uploaded?", "No. Saved briefs live in this browser's local storage."],
    ["How do I export?", "Use Export Markdown or Export JSON on a research brief, or export the whole workspace."],
    ["Why is a document's original missing?", "Originals are distributed only when the release policy includes them; the full application always preserves them."],
    ["What does 'insufficient evidence' mean?", "No matching passage was found. It is not proof the library lacks the topic."],
  ];
  return (
    <>
      <h1>Help Centre</h1>
      <div className="card"><h2><Link to="/help/assistant">AI Research Assistant</Link></h2>Set up private assistance, ask about your evidence and find alternatives.</div>
      <div className="card"><h2><Link to="/help/catalogue">IPA Catalogue Integration</Link></h2>Search the live public IPA Library catalogue, check availability, retrieve accessible documents and ask the assistant.</div>
      {items.map(([question, answer]) => (
        <div key={question} className="card">
          <h3>{question}</h3>
          <p>{answer}</p>
        </div>
      ))}
    </>
  );
}

function QualificationPage() {
  const [status, setStatus] = useState("idle");
  const [output, setOutput] = useState("");
  const run = async () => {
    setStatus("loading qualification queries");
    const response = await fetch("./qualification/queries.json");
    if (!response.ok) {
      setStatus("no qualification query file is present in this deployment");
      return;
    }
    const queries: { query: string; canonical_vector: number[]; expected_document_ids: number[] }[] =
      await response.json();
    const embedder = new BrowserEmbedder();
    embedder.onStatus = (next: EmbedderStatus) => setStatus(`${next.state}: ${next.detail}`);
    try {
      await embedder.load();
      const { vectors, latencyMs } = await embedder.embed(queries.map((item) => item.query));
      setOutput(
        JSON.stringify(
          {
            model: EMBEDDING_MODEL_ID,
            pooling: "cls",
            normalisation: "l2",
            batchLatencyMs: Math.round(latencyMs * 10) / 10,
            queries: queries.map((item, index) => ({
              query: item.query,
              expected_document_ids: item.expected_document_ids,
              canonical_vector: item.canonical_vector,
              browser_vector: vectors[index],
            })),
          },
          null,
          0,
        ),
      );
      setStatus("complete");
    } catch (error) {
      setStatus(`failed: ${String(error)}`);
    } finally {
      embedder.terminate();
    }
  };
  return (
    <>
      <h1>Retrieval qualification</h1>
      <div className="card">
        <p className="muted">
          Embeds the public evaluation queries with the browser runtime and records both the
          browser and canonical vectors. Metrics are computed from the exported JSON.
        </p>
        <button className="btn" onClick={run}>Run browser embedding qualification</button>
        <p className="muted">{status}</p>
        {output && (
          <pre id="qualification-output" className="export">{output}</pre>
        )}
      </div>
    </>
  );
}

function HistoryPage() {
  const [memory, setMemory] = useState<MemoryState>(() => loadMemory());
  const entries = memory.entries;
  return (
    <>
      <h1>Research history</h1>
      <div className="card row">
        <label className="row" style={{ gap: "0.4rem" }}>
          <input
            type="checkbox"
            checked={memory.enabled}
            onChange={(event) => setMemory(setMemoryEnabled(memory, event.target.checked))}
          />
          Collect history on this device
        </label>
        <button
          className="ghost"
          disabled={!entries.length}
          onClick={() => download("research-memory.json", exportMemory(memory), "application/json")}
        >
          Export history
        </button>
        <button
          className="ghost"
          disabled={!entries.length}
          onClick={() => setMemory(clearAll(memory))}
        >
          Clear all
        </button>
      </div>
      {!memory.enabled && (
        <p className="notice amber">
          History collection is disabled. Existing entries are retained until cleared.
        </p>
      )}
      <div className="card">
        {entries.length === 0 && <p>No research history yet.</p>}
        {entries.map((entry) => (
          <div key={entry.id} className="item" style={{ marginBottom: "0.4rem" }}>
            <span className="badge gray">{entry.kind}</span>{" "}
            {entry.kind === "document" && (
              <Link to={`/documents/${entry.documentId}`}>{entry.documentTitle}</Link>
            )}
            {entry.kind === "passage" && (
              <>
                <Link to={`/documents/${entry.documentId}`}>{entry.documentTitle}</Link>
                {" · passage "}{entry.chunkIndex}
                {entry.section ? ` · ${entry.section}` : ""}
                {entry.pageNumber ? ` · page ${entry.pageNumber}` : ""}
              </>
            )}
            {entry.kind === "search" && (
              <Link to={`/search?q=${encodeURIComponent(entry.query ?? "")}`}>
                “{entry.query}”
              </Link>
            )}
            <span className="muted"> · {relativeAge(entry.at)}</span>
            <button
              className="ghost"
              style={{ float: "right" }}
              onClick={() => setMemory(removeMemoryEntry(memory, entry.id))}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <p className="muted">
        History stays in this browser only. Search queries may be sensitive; nothing is
        sent to a server or telemetry. Only the most recent entries are kept.
      </p>
    </>
  );
}


function InstitutionsPage({ library }: { library: LibraryState }) {
  const faculties = new Map<string, number>();
  const departments = new Map<string, number>();
  for (const document of library.documents) {
    const academic = document.academic ?? {};
    if (academic.faculty) faculties.set(academic.faculty, (faculties.get(academic.faculty) ?? 0) + 1);
    if (academic.department) departments.set(academic.department, (departments.get(academic.department) ?? 0) + 1);
  }
  const render = (label: string, key: string, entries: Map<string, number>) => (
    <section className="card">
      <h2>{label}</h2>
      {entries.size === 0 && <p className="muted">No institutional units recorded in this compiled edition.</p>}
      <div className="list">
        {[...entries.entries()].sort().map(([name, count]) => (
          <Link key={name} to={`/search?${key}=${encodeURIComponent(name)}`} className="item">
            <strong>{name}</strong>
            <span className="muted"> · {count} publication(s)</span>
          </Link>
        ))}
      </div>
    </section>
  );
  return (
    <>
      <h1>Institutions</h1>
      <p className="muted">Institutional structure is synthetic demonstration data, not the real IPA organisation.</p>
      {render("Faculties", "faculty", faculties)}
      {render("Departments", "department", departments)}
    </>
  );
}
export function App() {
  const { library, error, loading } = useLibrary();
  const [status, setStatus] = useState<AiStatus>("Preparing AI");
  useEffect(() => {
    let live = true;
    void detectBrowserAI().then((capability) => {
      if (!live) return;
      setStatus((current) =>
        current === "Preparing AI" ? statusForCapability(capability) : current,
      );
    });
    return () => {
      live = false;
    };
  }, []);
  if (loading) {
    return (
      <Layout status={status}>
        <p>Loading the compiled library…</p>
      </Layout>
    );
  }
  if (error || !library) {
    return (
      <Layout status={status}>
        <div className="notice red">
          {error ?? "The compiled library could not be loaded."}
        </div>
      </Layout>
    );
  }
  return (
    <Layout status={status}>
      <Routes>
        <Route path="/" element={<Overview library={library} />} />
        <Route path="/library" element={<LibraryPage library={library} />} />
        <Route path="/documents/:id" element={<DocumentPage library={library} />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/search" element={<SearchPage library={library} />} />
        <Route path="/catalogue" element={<Catalogue library={library} />} />
        <Route path="/research" element={<ResearchPage library={library} />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:id" element={<ProjectPage />} />
        <Route path="/workspace" element={<WorkspacePage library={library} />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/institutions" element={<InstitutionsPage library={library} />} />
        {["/assistant","/capabilities"].map(path=><Route key={path} path={path} element={<Assistant library={library} onStatus={setStatus}/>} />)}
        <Route path="/help/assistant" element={<AssistantHelp/>} />
        <Route path="/help/catalogue" element={<CatalogueHelp/>} />
        <Route path="/qualification" element={<QualificationPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="*" element={<p>Page not found.</p>} />
      </Routes>
    </Layout>
  );
}
