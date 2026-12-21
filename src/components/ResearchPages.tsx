/**
 * Research Projects: the project list and the research workbench.
 *
 * A project is one researcher's working collection of sources, evidence,
 * questions, themes and a draft document. It is distinct from an institutional
 * collection. In the compiled edition it lives in this browser; Export Project
 * is the way to preserve it independently.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { BundleDocument } from "../lib/bundle";
import {
  ANALOGY_FIELDS,
  DOCUMENT_TEMPLATES,
  EVIDENCE_ROLES,
  QUESTION_TEMPLATES,
  addQuestion,
  addSection,
  addTheme,
  bibliography,
  buildResearchPrompt,
  buildContextPackage,
  deleteProject,
  duplicateProject,
  evidenceMatrix,
  exportEvidenceRegisterCsv,
  exportProjectJson,
  exportProjectMarkdown,
  getProject,
  importProjectJson,
  cleanText,
  PROJECT_LIMITS,
  insertEvidence,
  loadProjects,
  moveSection,
  newProject,
  removeClipping,
  removeSection,
  renameTheme,
  updateClipping,
  updateQuestion,
  updateSection,
  upsertProject,
  verifyClipping,
  type ClippingVerification,
  type ResearchProject,
} from "../lib/researchProject";

function saveFile(filename: string, content: string, type = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function projectSlug(project: ResearchProject): string {
  return project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "research";
}

// ---------------------------------------------------------------- list

export function ProjectsPage() {
  const [projects, setProjects] = useState<ResearchProject[]>(() => loadProjects());
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const refresh = () => setProjects(loadProjects());

  const create = () => {
    try {
      const project = newProject(title || "Untitled research project", template || undefined);
      upsertProject(project);
      setTitle("");
      setTemplate("");
      navigate(`/projects/${project.id}`);
    } catch (exc: any) {
      setError(exc?.message || "The project could not be created.");
    }
  };

  const importFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    try {
      const project = await importProjectJson(await file.text());
      refresh();
      navigate(`/projects/${project.id}`);
    } catch (exc: any) {
      setError(exc?.message || "The project could not be imported.");
    }
  };

  return (
    <div className="space-y-4">
      <header>
        <h1>Research Projects</h1>
        <p className="muted">
          Your working collection of sources, evidence, questions and draft research documents.
          This is not an institutional collection, and it is stored in this browser only.
        </p>
      </header>
      <div className="card row" style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
        <label style={{ flex: 1, minWidth: 220 }}>
          <span className="muted">New project title</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Digital inclusion for children" />
        </label>
        <label>
          <span className="muted">Document template</span>
          <select value={template} onChange={(event) => setTemplate(event.target.value)}>
            <option value="">Blank outline</option>
            {Object.keys(DOCUMENT_TEMPLATES).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <button className="btn" onClick={create}>Create project</button>
        <label className="ghost" style={{ cursor: "pointer" }}>
          Import project
          <input type="file" accept="application/json,.json" style={{ display: "none" }}
            onChange={(event) => void importFile(event.target.files?.[0] ?? null)} />
        </label>
      </div>
      {error && <p role="alert" className="notice red">{error}</p>}
      <div className="list">
        {projects.length === 0 && <p className="muted">No research projects yet. Create one above.</p>}
        {projects.map((project) => (
          <div key={project.id} className="item">
            <div className="row" style={{ flexWrap: "wrap" }}>
              <Link to={`/projects/${project.id}`}><strong>{project.title}</strong></Link>
              <span className="badge gray">{project.clippings.length} evidence</span>
              <span className="badge gray">{project.sources.length} sources</span>
              <span className="badge gray">{project.questions.length} questions</span>
              <span className="muted" style={{ marginLeft: "auto" }}>
                updated {project.updated_at.slice(0, 10)}
              </span>
            </div>
            {project.objective && <p className="muted">{project.objective.slice(0, 180)}</p>}
            <div className="row">
              <Link to={`/projects/${project.id}`} className="ghost">Open</Link>
              <button className="ghost" onClick={() => { duplicateProject(project.id); refresh(); }}>Duplicate</button>
              <button className="ghost" onClick={() => saveFile(`${projectSlug(project)}.research-project.json`, exportProjectJson(project), "application/json")}>Export</button>
              <button className="ghost" onClick={() => {
                if (window.confirm(`Delete "${project.title}"? This cannot be undone. Export it first if you need it.`)) {
                  deleteProject(project.id);
                  refresh();
                }
              }}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- workbench

const TABS = ["sources", "evidence", "questions", "themes", "document", "analogy", "export"] as const;
type Tab = (typeof TABS)[number];

export function ProjectPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "sources";
  const [project, setProject] = useState<ResearchProject | null>(() => (id ? getProject(id) : null));
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setProject(id ? getProject(id) : null);
  }, [id]);

  const commit = useCallback((next: ResearchProject) => {
    setProject(next);
    try {
      upsertProject(next);
      setSaveError(null);
    } catch (exc: any) {
      // The edit is visible but not durable: say so instead of pretending it saved.
      setSaveError(exc?.message || "The project could not be saved.");
    }
  }, []);

  if (!project) {
    return (
      <div className="card">
        <h1>Project not found</h1>
        <p className="muted">It may have been deleted, or it belongs to another browser.</p>
        <Link to="/projects">Back to Research Projects</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="row" style={{ flexWrap: "wrap" }}>
        <Link to="/projects" className="muted">← Research Projects</Link>
        <h1 style={{ margin: 0 }}>{project.title}</h1>
        <span className="badge gray">browser-local</span>
      </header>
      {saveError && (
        <p className="notice red" role="alert">
          {saveError} Your most recent edit is shown but may not survive a reload - export the project.
        </p>
      )}
      <nav className="row" aria-label="Research workbench sections" style={{ flexWrap: "wrap" }}>
        {TABS.map((item) => (
          <button key={item} className={tab === item ? "btn" : "ghost"} aria-current={tab === item ? "page" : undefined}
            onClick={() => setParams({ tab: item })}>
            {item === "document" ? "Research document" : item.charAt(0).toUpperCase() + item.slice(1)}
          </button>
        ))}
      </nav>
      {tab === "sources" && <SourcesTab project={project} commit={commit} />}
      {tab === "evidence" && <EvidenceTab project={project} commit={commit} />}
      {tab === "questions" && <QuestionsTab project={project} commit={commit} />}
      {tab === "themes" && <ThemesTab project={project} commit={commit} />}
      {tab === "document" && <DocumentTab project={project} commit={commit} />}
      {tab === "analogy" && <AnalogyTab project={project} commit={commit} />}
      {tab === "export" && <ExportTab project={project} commit={commit} />}
    </div>
  );
}

function ProjectFields({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  return (
    <div className="card space-y-2">
      <label>
        <span className="muted">Title</span>
        <input value={project.title}
          onChange={(event) => commit({ ...project, title: cleanText(event.target.value, PROJECT_LIMITS.title) })} />
      </label>
      <label>
        <span className="muted">Research objective</span>
        <textarea rows={2} value={project.objective}
          onChange={(event) => commit({ ...project, objective: cleanText(event.target.value) })}
          placeholder="What should this research establish?" />
      </label>
      <label>
        <span className="muted">Description</span>
        <textarea rows={2} value={project.description}
          onChange={(event) => commit({ ...project, description: cleanText(event.target.value) })} />
      </label>
    </div>
  );
}

function SourcesTab({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  return (
    <div className="space-y-4">
      <ProjectFields project={project} commit={commit} />
      <div className="card">
        <h2>Sources</h2>
        <p className="muted">Documents enter a project when you clip evidence from them. Open a document to add more.</p>
        {project.sources.length === 0 && <p className="muted">No sources yet. Search the library and save a passage.</p>}
        {project.sources.map((source) => (
          <div key={source.document_id} className="item">
            <Link to={`/documents/${source.document_id}`}><strong>{source.title}</strong></Link>
            <div className="muted">
              {source.license ?? "licence not stated"}
              {source.is_synthetic ? " · synthetic demonstration record" : ""}
              {source.source_url ? " · source available" : " · no source URL in this edition"}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EvidenceTab({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  const [verifications, setVerifications] = useState<Record<string, ClippingVerification>>({});
  const [compare, setCompare] = useState<string[]>([]);
  const [filterTheme, setFilterTheme] = useState("");
  const [filterQuestion, setFilterQuestion] = useState("");
  const [query, setQuery] = useState("");

  const clippings = project.clippings.filter((clipping) => {
    if (filterTheme && !clipping.theme_ids.includes(filterTheme)) return false;
    if (filterQuestion && !clipping.question_ids.includes(filterQuestion)) return false;
    if (query && !`${clipping.quote} ${clipping.annotation} ${clipping.source.title}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });
  const compared = project.clippings.filter((clipping) => compare.includes(clipping.id)).slice(0, 2);

  const verify = async (clippingId: string) => {
    const clipping = project.clippings.find((item) => item.id === clippingId);
    if (!clipping) return;
    // Re-check against the compiled bundle served beside the application.
    const documents = new Map<number, BundleDocument>();
    const passages = new Map<number, any>();
    try {
      const docs = await (await fetch("./bundle/library/documents.json")).json();
      const rows = await (await fetch("./bundle/library/passages.json")).json();
      for (const doc of docs) documents.set(doc.id, doc);
      for (const row of rows) passages.set(row.id, row);
    } catch {
      /* reported below as unverifiable */
    }
    const result = documents.size
      ? await verifyClipping(clipping, documents, passages)
      : { id: clipping.id, state: "unverifiable" as const, detail: "The compiled source is not reachable." };
    setVerifications((previous) => ({ ...previous, [clippingId]: result }));
  };

  return (
    <div className="space-y-4">
      <div className="card row" style={{ flexWrap: "wrap" }}>
        <label>Theme
          <select value={filterTheme} onChange={(event) => setFilterTheme(event.target.value)}>
            <option value="">All themes</option>
            {project.themes.map((theme) => <option key={theme.id} value={theme.id}>{theme.name}</option>)}
          </select>
        </label>
        <label>Question
          <select value={filterQuestion} onChange={(event) => setFilterQuestion(event.target.value)}>
            <option value="">All questions</option>
            {project.questions.map((question) => <option key={question.id} value={question.id}>{question.text.slice(0, 60)}</option>)}
          </select>
        </label>
        <label>Search in project
          <input value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <span className="muted">{clippings.length} / {project.clippings.length} evidence</span>
      </div>

      {compared.length === 2 && (
        <div className="card">
          <h2>Compare evidence</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
            {compared.map((clipping) => (
              <div key={clipping.id}>
                <strong>{clipping.source.title}</strong>
                <div className="muted">page {clipping.source.page_number ?? "n/a"} · {clipping.role}</div>
                <blockquote>{clipping.quote}</blockquote>
                {clipping.annotation && <p className="muted">Note: {clipping.annotation}</p>}
              </div>
            ))}
          </div>
          <button className="ghost" onClick={() => setCompare([])}>Clear comparison</button>
        </div>
      )}

      {clippings.map((clipping) => (
        <div key={clipping.id} className="card">
          <div className="row" style={{ flexWrap: "wrap" }}>
            <Link to={`/documents/${clipping.source.document_id}`}><strong>{clipping.source.title}</strong></Link>
            <span className="badge gray">page {clipping.source.page_number ?? "n/a"}</span>
            {clipping.source.section && <span className="badge gray">{clipping.source.section}</span>}
            <span className="muted" style={{ marginLeft: "auto" }}>{clipping.created_at.slice(0, 10)}</span>
          </div>
          <blockquote>{clipping.quote}</blockquote>
          {clipping.selected_text && <p className="muted">Selected text: “{clipping.selected_text}”</p>}
          <div className="muted">digest {clipping.content_digest.slice(0, 16)}… · quota is immutable</div>
          {verifications[clipping.id] && (
            <p className={`notice ${verifications[clipping.id].state === "intact" ? "green" : "amber"}`}>
              {verifications[clipping.id].state}: {verifications[clipping.id].detail}
            </p>
          )}
          <div className="row" style={{ flexWrap: "wrap", alignItems: "flex-start", gap: "0.6rem" }}>
            <label style={{ flex: 1, minWidth: 240 }}>Researcher note
              <textarea rows={2} value={clipping.annotation}
                onChange={(event) => commit(updateClipping(project, clipping.id, { annotation: event.target.value }))} />
            </label>
            <label>Role
              <select value={clipping.role}
                onChange={(event) => commit(updateClipping(project, clipping.id, { role: event.target.value as any }))}>
                {EVIDENCE_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <label>Theme
              <select value={clipping.theme_ids[0] ?? ""} onChange={(event) => commit(updateClipping(project, clipping.id, { theme_ids: event.target.value ? [event.target.value] : [] }))}>
                <option value="">None</option>
                {project.themes.map((theme) => <option key={theme.id} value={theme.id}>{theme.name}</option>)}
              </select>
            </label>
            <label>Question
              <select value={clipping.question_ids[0] ?? ""} onChange={(event) => commit(updateClipping(project, clipping.id, { question_ids: event.target.value ? [event.target.value] : [] }))}>
                <option value="">None</option>
                {project.questions.map((question) => <option key={question.id} value={question.id}>{question.text.slice(0, 50)}</option>)}
              </select>
            </label>
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button className="ghost" onClick={() => void verify(clipping.id)}>Verify against source</button>
            <label className="ghost" style={{ cursor: "pointer" }}>
              <input type="checkbox" checked={compare.includes(clipping.id)} onChange={(event) => setCompare((ids) => event.target.checked ? [...ids, clipping.id] : ids.filter((item) => item !== clipping.id))} /> Compare
            </label>
            <button className="ghost" onClick={() => { if (window.confirm("Remove this evidence from the project?")) commit(removeClipping(project, clipping.id)); }}>Remove</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function QuestionsTab({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  const [text, setText] = useState("");
  const [template, setTemplate] = useState("");
  return (
    <div className="space-y-4">
      <div className="card">
        <h2>Research questions</h2>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <input placeholder="New question" value={text} onChange={(event) => setText(event.target.value)} style={{ flex: 1, minWidth: 220 }} />
          <select value={template} onChange={(event) => { setTemplate(event.target.value); if (event.target.value) setText(event.target.value); }}>
            <option value="">Templates…</option>
            {QUESTION_TEMPLATES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <button className="btn" onClick={() => { if (text.trim()) { commit(addQuestion(project, text)); setText(""); setTemplate(""); } }}>Add question</button>
        </div>
        <p className="muted">Template questions are researcher aids, not generated findings.</p>
      </div>
      {project.questions.map((question) => (
        <div key={question.id} className="card">
          <div className="row" style={{ flexWrap: "wrap" }}>
            <input value={question.text} style={{ flex: 1, minWidth: 240 }}
              onChange={(event) => commit(updateQuestion(project, question.id, { text: event.target.value }))} />
            <select value={question.kind} onChange={(event) => commit(updateQuestion(project, question.id, { kind: event.target.value as any }))}>
              {["primary", "supporting", "passage", "comparative", "follow_up"].map((kind) => <option key={kind} value={kind}>{kind}</option>)}
            </select>
            <select value={question.status} onChange={(event) => commit(updateQuestion(project, question.id, { status: event.target.value as any }))}>
              {["open", "investigating", "answered", "unresolved"].map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
          <textarea rows={2} placeholder="Notes, hypotheses (distinct from findings)…" value={question.notes}
            onChange={(event) => commit(updateQuestion(project, question.id, { notes: event.target.value }))} />
          <div className="muted">
            Evidence: {project.clippings.filter((clipping) => clipping.question_ids.includes(question.id)).length}
          </div>
        </div>
      ))}
    </div>
  );
}

function ThemesTab({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  const [name, setName] = useState("");
  const matrix = useMemo(() => evidenceMatrix(project), [project]);
  return (
    <div className="space-y-4">
      <div className="card">
        <h2>Themes</h2>
        <div className="row">
          <input placeholder="New theme" value={name} onChange={(event) => setName(event.target.value)} />
          <button className="btn" onClick={() => { if (name.trim()) { commit(addTheme(project, name)); setName(""); } }}>Add theme</button>
        </div>
        {project.themes.map((theme) => (
          <div key={theme.id} className="item row">
            <input value={theme.name} onChange={(event) => commit(renameTheme(project, theme.id, event.target.value))} />
            <span className="muted">{project.clippings.filter((clipping) => clipping.theme_ids.includes(theme.id)).length} evidence</span>
          </div>
        ))}
      </div>
      <div className="card" style={{ overflowX: "auto" }}>
        <h2>Evidence matrix</h2>
        <p className="muted">Questions as rows, themes as columns. An empty cell means no evidence is assigned - not that none exists.</p>
        <table className="table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Question</th>
              {matrix.columns.map((theme) => <th key={theme.id} style={{ textAlign: "left" }}>{theme.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {matrix.questions.map((question) => (
              <tr key={question.id}>
                <th style={{ textAlign: "left" }}>{question.text.slice(0, 70)}</th>
                {matrix.columns.map((theme) => (
                  <td key={theme.id}>{matrix.cells[question.id]?.[theme.id]?.length ?? 0}</td>
                ))}
              </tr>
            ))}
            {matrix.questions.length === 0 && <tr><td colSpan={matrix.columns.length + 1} className="muted">Add questions and themes first.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DocumentTab({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  const [sectionTitle, setSectionTitle] = useState("");
  const [insertTarget, setInsertTarget] = useState("");
  const [insertEvidenceId, setInsertEvidenceId] = useState("");
  return (
    <div className="space-y-4">
      <div className="card">
        <h2>Research document</h2>
        <p className="muted">
          A derived research artefact. It never overwrites an original publication, its metadata or a stored quotation.
        </p>
        <div className="row">
          <input placeholder="New section title" value={sectionTitle} onChange={(event) => setSectionTitle(event.target.value)} />
          <button className="btn" onClick={() => { if (sectionTitle.trim()) { commit(addSection(project, sectionTitle)); setSectionTitle(""); } }}>Add section</button>
          <button className="ghost" onClick={() => saveFile(`${projectSlug(project)}.research.md`, exportProjectMarkdown(project), "text/markdown")}>Export Markdown</button>
        </div>
      </div>
      {project.outline.map((section, index) => (
        <div key={section.id} className="card">
          <div className="row">
            <input value={section.title} style={{ flex: 1 }}
              onChange={(event) => commit(updateSection(project, section.id, { title: event.target.value }))} />
            <button className="ghost" disabled={index === 0} onClick={() => commit(moveSection(project, section.id, -1))}>↑</button>
            <button className="ghost" disabled={index === project.outline.length - 1} onClick={() => commit(moveSection(project, section.id, 1))}>↓</button>
            <button className="ghost" onClick={() => commit(removeSection(project, section.id))}>Remove</button>
          </div>
          <textarea rows={6} value={section.content}
            onChange={(event) => commit(updateSection(project, section.id, { content: event.target.value }))}
            placeholder="Write this section…" />
          <div className="muted">{section.evidence_ids.length} evidence items inserted</div>
        </div>
      ))}
      <div className="card">
        <h2>Insert evidence</h2>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <select value={insertTarget} onChange={(event) => setInsertTarget(event.target.value)}>
            <option value="">Section…</option>
            {project.outline.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}
          </select>
          <select value={insertEvidenceId} onChange={(event) => setInsertEvidenceId(event.target.value)}>
            <option value="">Evidence…</option>
            {project.clippings.map((clipping) => <option key={clipping.id} value={clipping.id}>{clipping.source.title.slice(0, 40)} · p.{clipping.source.page_number ?? "-"}</option>)}
          </select>
          <button className="btn" disabled={!insertTarget || !insertEvidenceId}
            onClick={() => { commit(insertEvidence(project, insertTarget, insertEvidenceId)); setInsertEvidenceId(""); }}>
            Insert quotation and citation
          </button>
        </div>
      </div>
      <div className="card">
        <h2>Notes, assumptions and limitations</h2>
        <textarea rows={5} value={project.notes} onChange={(event) => commit({ ...project, notes: event.target.value })}
          placeholder="Assumptions, limitations, open issues…" />
      </div>
      <div className="card">
        <h2>References</h2>
        <ul>{bibliography(project).map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
    </div>
  );
}

function AnalogyTab({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  const plan = project.analogy ?? { fields: {}, evidence_ids: {}, created_at: new Date().toISOString() };
  const setField = (key: string, value: string) =>
    commit({ ...project, analogy: { ...plan, fields: { ...plan.fields, [key]: value } } });
  const toggleEvidence = (key: string, clippingId: string) => {
    const current = plan.evidence_ids[key] ?? [];
    const next = current.includes(clippingId) ? current.filter((id) => id !== clippingId) : [...current, clippingId];
    commit({ ...project, analogy: { ...plan, evidence_ids: { ...plan.evidence_ids, [key]: next } } });
  };
  return (
    <div className="space-y-4">
      <div className="card">
        <h2>Research by analogy</h2>
        <p className="muted">
          A structured researcher-driven plan. It does not assert that a policy transfers, and it
          does not invent facts about the original policy. The output is an investigation plan.
        </p>
      </div>
      {ANALOGY_FIELDS.map((key) => (
        <div key={key} className="card">
          <label>
            <span className="muted">{key.replace(/_/g, " ")}</span>
            <textarea rows={2} value={plan.fields[key] ?? ""} onChange={(event) => setField(key, event.target.value)} />
          </label>
          {project.clippings.length > 0 && (
            <details>
              <summary className="muted">Associate evidence</summary>
              {project.clippings.map((clipping) => (
                <label key={clipping.id} className="row" style={{ gap: "0.4rem" }}>
                  <input type="checkbox" checked={(plan.evidence_ids[key] ?? []).includes(clipping.id)}
                    onChange={() => toggleEvidence(key, clipping.id)} />
                  <span className="muted">{clipping.source.title} · p.{clipping.source.page_number ?? "-"}: {clipping.quote.slice(0, 90)}…</span>
                </label>
              ))}
            </details>
          )}
        </div>
      ))}
    </div>
  );
}

function ExportTab({ project, commit }: { project: ResearchProject; commit: (next: ResearchProject) => void }) {
  const [instruction, setInstruction] = useState("Examine possible gaps in the collected evidence and suggest further research questions.");
  const [copied, setCopied] = useState<string | null>(null);
  const prompt = buildResearchPrompt(project, instruction);
  const context = JSON.stringify(buildContextPackage(project), null, 2);
  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied(`${label} (copy unavailable - use the download)`);
    }
  };
  return (
    <div className="space-y-4">
      <div className="card">
        <h2>Export the project</h2>
        <p className="muted">Browser storage is not a backup. Export the project to preserve it.</p>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button className="btn" onClick={() => saveFile(`${projectSlug(project)}.research-project.json`, exportProjectJson(project), "application/json")}>Export project (JSON)</button>
          <button className="ghost" onClick={() => saveFile(`${projectSlug(project)}.research.md`, exportProjectMarkdown(project), "text/markdown")}>Export document (Markdown)</button>
          <button className="ghost" onClick={() => saveFile(`${projectSlug(project)}.evidence.csv`, exportEvidenceRegisterCsv(project), "text/csv")}>Evidence register (CSV)</button>
          <button className="ghost" onClick={() => saveFile(`${projectSlug(project)}.research-context.json`, context, "application/json")}>Research context (JSON)</button>
        </div>
      </div>
      <div className="card">
        <h2>Research prompt for an external AI</h2>
        <p className="muted">
          Copy this into ChatGPT or another assistant yourself. Nothing is transmitted automatically,
          and an AI response is a suggestion, not verified research.
        </p>
        <label>
          <span className="muted">What should the assistant do?</span>
          <textarea rows={2} value={instruction} onChange={(event) => setInstruction(event.target.value)} />
        </label>
        <div className="row">
          <button className="btn" onClick={() => void copy("prompt", prompt)}>Copy research prompt</button>
          <button className="ghost" onClick={() => void copy("context", context)}>Copy research context</button>
          <button className="ghost" onClick={() => saveFile(`${projectSlug(project)}.prompt.md`, prompt, "text/markdown")}>Download prompt</button>
          {copied && <span className="badge green">copied: {copied}</span>}
        </div>
        <pre className="export" style={{ maxHeight: 260, overflow: "auto" }}>{prompt.slice(0, 2500)}</pre>
      </div>
      <div className="card">
        <h2>Import</h2>
        <p className="muted">Imported projects get a new identity and are validated before use.</p>
        <input type="file" accept="application/json,.json" onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try {
            const imported = await importProjectJson(await file.text());
            commit(imported);
          } catch (exc: any) {
            window.alert(exc?.message || "The project could not be imported.");
          }
        }} />
      </div>
    </div>
  );
}
