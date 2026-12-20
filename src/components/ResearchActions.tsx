/**
 * Research actions shared by document, search and research surfaces:
 * save a passage to a project, find related passages and related documents.
 *
 * Every quotation is copied verbatim from the bundle. A recommendation reports
 * only the method that produced it - never a fabricated explanation of why two
 * documents are similar.
 */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { BundleDocument, BundlePassage, BundleReader } from "../lib/bundle";
import {
  createClipping,
  getProject,
  loadProjects,
  upsertProject,
  type ResearchProject,
} from "../lib/researchProject";
import {
  documentVectors,
  relatedDocuments,
  relatedPassagesFromPassage,
  type RelatedPassage,
} from "../lib/recommendations";

export interface ResearchLibrary {
  documents: BundleDocument[];
  passages: BundlePassage[];
  reader: BundleReader;
}

function useProjects(): [ResearchProject[], (projects: ResearchProject[]) => void] {
  const [projects, setProjects] = useState<ResearchProject[]>(() => loadProjects());
  useEffect(() => setProjects(loadProjects()), []);
  return [projects, setProjects];
}

export function ClipButton({
  document,
  passage,
  compact = false,
}: {
  document: BundleDocument;
  passage: BundlePassage;
  compact?: boolean;
}) {
  const [projects] = useProjects();
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const target = selected || projects[0]?.id || "";

  const clip = async () => {
    setMessage(null);
    setError(null);
    const project = getProject(target);
    if (!project) {
      setError("Create a research project first.");
      return;
    }
    try {
      const { project: next, clipping } = await createClipping(project, { document, passage });
      upsertProject(next);
      setMessage(`Saved to ${next.title} (${clipping.content_digest.slice(0, 8)}…)`);
    } catch (exc: any) {
      setError(exc?.message || "The passage could not be saved.");
    }
  };

  if (projects.length === 0) {
    return (
      <span className="muted">
        <Link to="/projects">Create a research project</Link> to save evidence.
      </span>
    );
  }
  return (
    <span className="row" style={{ gap: "0.4rem", flexWrap: "wrap" }}>
      <select
        aria-label="Research project"
        value={target}
        onChange={(event) => setSelected(event.target.value)}
        style={{ maxWidth: 220 }}
      >
        {projects.map((project) => (
          <option key={project.id} value={project.id}>{project.title}</option>
        ))}
      </select>
      <button className={compact ? "ghost" : "btn"} onClick={() => void clip()}>Save to project</button>
      {message && <span className="badge green">{message}</span>}
      {error && <span role="alert" className="notice red">{error}</span>}
    </span>
  );
}

export function FindRelatedPassages({
  document,
  passage,
  library,
}: {
  document: BundleDocument;
  passage: BundlePassage;
  library: ResearchLibrary;
}) {
  const [open, setOpen] = useState(false);
  const [related, setRelated] = useState<RelatedPassage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const find = async () => {
    setOpen(true);
    setError(null);
    setRelated(null);
    try {
      const embeddings = await library.reader.embeddings();
      const dimension = (await library.reader.manifest()).embeddings.dimension;
      setRelated(
        relatedPassagesFromPassage(passage, library.passages, library.documents, embeddings, dimension, {
          limit: 8, maxPerDocument: 2,
        }),
      );
    } catch (exc: any) {
      setError(exc?.message || "Related passages could not be computed.");
    }
  };

  const sameDocument = related?.filter((hit) => hit.document.id === document.id) ?? [];
  const otherDocuments = related?.filter((hit) => hit.document.id !== document.id) ?? [];

  return (
    <span style={{ display: "block", marginTop: "0.4rem" }}>
      <button className="ghost" onClick={() => void find()}>Find related passages</button>
      {open && (
        <span className="card" style={{ display: "block", marginTop: "0.4rem" }}>
          <span className="muted">These passages discuss similar ideas. Check whether their conclusions agree.</span>
          {error && <p role="alert" className="notice red">{error}</p>}
          {!related && !error && <p className="muted">Comparing passages…</p>}
          {related && related.length === 0 && <p className="muted">No other passage is sufficiently related.</p>}
          {sameDocument.length > 0 && (
            <>
              <h4>Other passages in this document</h4>
              {sameDocument.map((hit) => (
                <div key={hit.passage.id} className="item">
                  <div className="muted">Passage {hit.passage.chunk_index} · match {hit.score.toFixed(3)}</div>
                  <p>{hit.passage.text.slice(0, 320)}{hit.passage.text.length > 320 ? "…" : ""}</p>
                  <ClipButton document={hit.document} passage={hit.passage} compact />
                </div>
              ))}
            </>
          )}
          {otherDocuments.length > 0 && (
            <>
              <h4>Related passages in other documents</h4>
              {otherDocuments.map((hit) => (
                <div key={hit.passage.id} className="item">
                  <Link to={`/documents/${hit.document.id}`}><strong>{hit.document.title}</strong></Link>
                  <div className="muted">
                    Passage {hit.passage.chunk_index}
                    {hit.passage.page_number ? ` · page ${hit.passage.page_number}` : ""} · match {hit.score.toFixed(3)}
                  </div>
                  <p>{hit.passage.text.slice(0, 320)}{hit.passage.text.length > 320 ? "…" : ""}</p>
                  <ClipButton document={hit.document} passage={hit.passage} compact />
                </div>
              ))}
            </>
          )}
        </span>
      )}
    </span>
  );
}

export function RelatedResearch({
  document,
  library,
}: {
  document: BundleDocument;
  library: ResearchLibrary;
}) {
  const [related, setRelated] = useState<{ document: BundleDocument; score: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const find = async () => {
    setError(null);
    setRelated(null);
    try {
      const embeddings = await library.reader.embeddings();
      const dimension = (await library.reader.manifest()).embeddings.dimension;
      const vectors = documentVectors(library.passages, embeddings, dimension);
      setRelated(relatedDocuments(document.id, library.documents, vectors, { limit: 8 }));
    } catch (exc: any) {
      setError(exc?.message || "Related research could not be computed.");
    }
  };

  return (
    <div className="card">
      <h2>Related research</h2>
      <p className="muted">
        Publications that cover similar ground, based on their indexed content. A close match is
        not evidence that they agree or reach the same conclusions, and synthetic demonstration
        records are excluded.
      </p>
      {related === null && <button className="ghost" onClick={() => void find()}>Find related research</button>}
      {error && <p role="alert" className="notice red">{error}</p>}
      {related && related.length === 0 && <p className="muted">No related publication in this edition.</p>}
      {related && related.length > 0 && (
        <div className="list">
          {related.map((item) => (
            <div key={item.document.id} className="item">
              <Link to={`/documents/${item.document.id}`}><strong>{item.document.title}</strong></Link>
              <div className="muted">
                {item.document.publication_date ? `${item.document.publication_date.slice(0, 10)} · ` : ""}
                {item.document.collection_id ? `collection ${item.document.collection_id} · ` : ""}
                match {item.score.toFixed(3)}
              </div>
              <Link to={`/documents/${item.document.id}`} className="muted">Open the record</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
