import type { ScholarlyRecordEntry } from "./bundle";

export const FORMAT_LABELS: [string, string][] = [
  ["bibtex", "BibTeX"], ["ris", "RIS"], ["csl", "CSL JSON"], ["jsonld", "JSON-LD"],
  ["oai_dc", "Dublin Core"], ["datacite", "DataCite XML"],
];

/** Export formats actually compiled for this record (DataCite only when a resolvable DOI exists). */
export function availableExports(entry: ScholarlyRecordEntry): { format: string; label: string; filename: string; content: string }[] {
  return FORMAT_LABELS.filter(([format]) => entry.exports[format]).map(([format, label]) => ({
    format,
    label,
    filename: `ipa-${entry.record.document_id}.${entry.exports[format].extension}`,
    content: entry.exports[format].content,
  }));
}

/** Current version to point readers at when this record is superseded, else null. */
export function supersededBy(entry: ScholarlyRecordEntry): number | null {
  const { version } = entry.record;
  return !version.is_current && version.current_document_id && version.current_document_id !== entry.record.document_id
    ? version.current_document_id
    : null;
}
