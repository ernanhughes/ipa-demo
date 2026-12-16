import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { BundleReader, ScholarlyRecordEntry } from "../lib/bundle";
import { availableExports, supersededBy as currentVersionOf } from "../lib/scholarly";

function download(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Scholarly record compiled into the static edition: metadata, versions, related items, exports. */
export function ScholarlyRecord({ reader, documentId }: { reader: BundleReader; documentId: number }) {
  const [entry, setEntry] = useState<ScholarlyRecordEntry | null | undefined>(undefined);
  useEffect(() => {
    reader.records().then((records) => setEntry(records[String(documentId)] ?? null)).catch(() => setEntry(null));
  }, [reader, documentId]);
  if (!entry) return null;
  const { record } = entry;
  const supersededBy = currentVersionOf(entry);
  return (
    <section className="card" data-testid="scholarly-record">
      <h2>Scholarly record</h2>
      {supersededBy && (
        <p className="notice" data-testid="superseded">
          This is an earlier version. <Link to={`/documents/${supersededBy}`}>Go to the current version</Link>.
        </p>
      )}
      <dl className="kv">
        <dt>Creators</dt>
        <dd>
          {record.creators.length ? record.creators.map((c, i) => (
            <span key={`${c.name}-${i}`}>
              {i > 0 && "; "}{c.name}
              {c.orcid && <> (<a href={`https://orcid.org/${c.orcid}`} target="_blank" rel="noreferrer">ORCID</a>)</>}
            </span>
          )) : "Not recorded"}
        </dd>
        {record.contributors.length > 0 && <><dt>Contributors</dt><dd>{record.contributors.map((c) => `${c.name} (${c.role})`).join("; ")}</dd></>}
        <dt>Publisher</dt><dd>{record.publisher}</dd>
        <dt>Resource type</dt><dd>{record.resource_type_general}</dd>
        {record.language && <><dt>Language</dt><dd>{record.language}</dd></>}
        <dt>Licence</dt><dd>{record.rights.url ? <a href={record.rights.url} target="_blank" rel="noreferrer">{record.rights.name}</a> : record.rights.name ?? "Not recorded"}</dd>
        <dt>DOI</dt>
        <dd>{record.doi ? <a href={`https://doi.org/${record.doi}`} target="_blank" rel="noreferrer">https://doi.org/{record.doi}</a> : "No registered DOI"}</dd>
        <dt>Version</dt><dd>{record.version.label}{record.version.note ? ` — ${record.version.note}` : ""}</dd>
      </dl>
      {record.versions.length > 1 && (
        <p data-testid="versions">
          Versions:{" "}
          {record.versions.map((v, i) => (
            <span key={v.document_id}>
              {i > 0 && " · "}
              {v.document_id === documentId ? <strong>{v.label}</strong> : <Link to={`/documents/${v.document_id}`}>{v.label}</Link>}
              {v.is_current && " (current)"}
            </span>
          ))}
        </p>
      )}
      {(record.related_documents.length > 0 || record.related_identifiers.length > 0) && (
        <ul data-testid="related">
          {record.related_documents.map((r) => (
            <li key={`d${r.document_id}`}>{r.relation_type}: <Link to={`/documents/${r.document_id}`}>{r.title ?? r.document_id}</Link></li>
          ))}
          {record.related_identifiers.map((r) => (
            <li key={`i${r.identifier}`}>
              {r.relation_type}:{" "}
              <a href={r.identifier_type === "DOI" ? `https://doi.org/${r.identifier}` : r.identifier} target="_blank" rel="noreferrer">{r.title || r.identifier}</a>
            </li>
          ))}
        </ul>
      )}
      <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
        {availableExports(entry).map((item) => (
          <button key={item.format} className="btn secondary" onClick={() => download(item.filename, item.content)}>
            {item.label}
          </button>
        ))}
      </div>
      <p className="muted small">
        Exports are compiled from the public record. DOI registration, version management and OAI-PMH harvesting are
        services of the full IPA Library application and are not part of this static edition.
      </p>
    </section>
  );
}
