import type { CatalogueDocument, CatalogueElectronicResource, CatalogueRecordSummary } from "./catalogue";

const STORAGE_KEY = "ipa.demo.catalogue-workspace.v1";
const MAX_ITEMS = 50;
const MAX_PREVIEW_CHARS = 4000;

export interface SavedCatalogueItem {
  biblionumber: string;
  kind: "reference" | "document";
  title: string;
  authors: string[];
  publisher?: string | null;
  publication_year?: number | null;
  record_url: string;
  availability_summary: string;
  electronic_resources: CatalogueElectronicResource[];
  saved_at: string;
  document?: {
    filename: string;
    content_type: string;
    size_bytes: number;
    sha256: string;
    chunk_count: number;
    resource_url: string;
    retrieved_at: string;
    text_preview: string;
  };
}

function readStorage(raw: string | null): SavedCatalogueItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedCatalogueItem =>
        Boolean(
          item &&
            typeof item.biblionumber === "string" &&
            typeof item.title === "string" &&
            typeof item.record_url === "string" &&
            (item.kind === "reference" || item.kind === "document"),
        ),
    );
  } catch {
    return [];
  }
}

export function loadSavedCatalogueItems(storage: Storage = localStorage): SavedCatalogueItem[] {
  try {
    return readStorage(storage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

function save(items: SavedCatalogueItem[], storage: Storage = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  } catch {
    /* Browser storage may be unavailable or full. */
  }
}

function baseItem(record: CatalogueRecordSummary | SavedCatalogueItem): SavedCatalogueItem {
  return {
    biblionumber: String(record.biblionumber),
    kind: "reference",
    title: record.title,
    authors: record.authors || [],
    publisher: record.publisher ?? null,
    publication_year: record.publication_year ?? null,
    record_url: record.record_url,
    availability_summary: record.availability_summary || "",
    electronic_resources: Array.isArray((record as CatalogueRecordSummary).online_resources)
      ? (record as CatalogueRecordSummary).online_resources || []
      : (record as SavedCatalogueItem).electronic_resources || [],
    saved_at: new Date().toISOString(),
  };
}

export function saveCatalogueReference(
  record: CatalogueRecordSummary | SavedCatalogueItem,
  storage: Storage = localStorage,
): SavedCatalogueItem[] {
  const items = loadSavedCatalogueItems(storage);
  const existing = items.find((item) => item.biblionumber === record.biblionumber);
  const nextItem = existing
    ? { ...existing, ...baseItem(record), saved_at: new Date().toISOString() }
    : baseItem(record);
  const next = [nextItem, ...items.filter((item) => item.biblionumber !== record.biblionumber)];
  save(next, storage);
  return next;
}

export function importCatalogueDocument(
  record: CatalogueRecordSummary | SavedCatalogueItem,
  document: CatalogueDocument,
  storage: Storage = localStorage,
): SavedCatalogueItem[] {
  const items = loadSavedCatalogueItems(storage);
  const existing = items.find((item) => item.biblionumber === record.biblionumber);
  const nextItem: SavedCatalogueItem = {
    ...(existing || baseItem(record)),
    ...baseItem(record),
    kind: "document",
    saved_at: new Date().toISOString(),
    document: {
      filename: document.filename,
      content_type: document.content_type,
      size_bytes: document.size_bytes,
      sha256: document.sha256,
      chunk_count: document.chunk_count,
      resource_url: document.resource_url,
      retrieved_at: document.retrieved_at,
      text_preview: (document.text_preview || "").slice(0, MAX_PREVIEW_CHARS),
    },
  };
  const next = [nextItem, ...items.filter((item) => item.biblionumber !== record.biblionumber)];
  save(next, storage);
  return next;
}

export function removeSavedCatalogueItem(
  biblionumber: string,
  storage: Storage = localStorage,
): SavedCatalogueItem[] {
  const next = loadSavedCatalogueItems(storage).filter(
    (item) => item.biblionumber !== biblionumber,
  );
  save(next, storage);
  return next;
}

export function clearSavedCatalogueItems(storage: Storage = localStorage): void {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
