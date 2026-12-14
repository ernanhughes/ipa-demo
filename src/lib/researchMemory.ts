/**
 * Research Memory: local, private browsing and research history.
 *
 * Versioned storage contract. Bounded retention. Never transmitted anywhere.
 * Search queries are treated as potentially sensitive: history can be disabled
 * and cleared, and exports are explicit user actions.
 */

export const MEMORY_KEY = "ipa.demo.research-memory.v1";
export const MEMORY_VERSION = 1;
export const MAX_ENTRIES = 100;

export type MemoryKind = "document" | "passage" | "search";

export interface MemoryEntry {
  id: string;
  kind: MemoryKind;
  at: number;
  documentId?: number;
  documentTitle?: string;
  passageId?: number;
  chunkIndex?: number;
  section?: string | null;
  pageNumber?: number | null;
  query?: string;
}

export interface MemoryState {
  version: number;
  enabled: boolean;
  entries: MemoryEntry[];
  lastDocumentId?: number;
}

export const EMPTY_MEMORY: MemoryState = {
  version: MEMORY_VERSION,
  enabled: true,
  entries: [],
};

function safeStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadMemory(storage?: Storage): MemoryState {
  const target = safeStorage(storage);
  if (!target) return { ...EMPTY_MEMORY };
  try {
    const raw = target.getItem(MEMORY_KEY);
    if (!raw) return { ...EMPTY_MEMORY };
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      parsed.version !== MEMORY_VERSION ||
      !Array.isArray(parsed.entries) ||
      typeof parsed.enabled !== "boolean"
    ) {
      return { ...EMPTY_MEMORY };
    }
    const entries = parsed.entries.filter(
      (entry: MemoryEntry) =>
        entry &&
        typeof entry.id === "string" &&
        ["document", "passage", "search"].includes(entry.kind) &&
        typeof entry.at === "number",
    );
    return {
      version: MEMORY_VERSION,
      enabled: parsed.enabled,
      entries: entries.slice(0, MAX_ENTRIES),
      lastDocumentId:
        typeof parsed.lastDocumentId === "number" ? parsed.lastDocumentId : undefined,
    };
  } catch {
    return { ...EMPTY_MEMORY };
  }
}

export function saveMemory(state: MemoryState, storage?: Storage): void {
  const target = safeStorage(storage);
  if (!target) return;
  try {
    target.setItem(
      MEMORY_KEY,
      JSON.stringify({ ...state, version: MEMORY_VERSION, entries: state.entries.slice(0, MAX_ENTRIES) }),
    );
  } catch {
    // Storage may be full or unavailable; history is optional.
  }
}

function identity(entry: MemoryEntry): string {
  if (entry.kind === "document") return `document:${entry.documentId}`;
  if (entry.kind === "passage") return `passage:${entry.passageId}`;
  return `search:${(entry.query ?? "").trim().toLowerCase()}`;
}

function push(state: MemoryState, entry: Omit<MemoryEntry, "id" | "at">): MemoryState {
  if (!state.enabled) return state;
  const full: MemoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
  };
  const key = identity(full);
  const entries = [full, ...state.entries.filter((item) => identity(item) !== key)].slice(
    0,
    MAX_ENTRIES,
  );
  const next: MemoryState = {
    ...state,
    entries,
    lastDocumentId:
      full.kind === "document" ? full.documentId : state.lastDocumentId,
  };
  saveMemory(next);
  return next;
}

export function recordDocumentVisit(
  state: MemoryState,
  document: { id: number; title: string },
): MemoryState {
  return push(state, {
    kind: "document",
    documentId: document.id,
    documentTitle: document.title,
  });
}

export function recordPassageView(
  state: MemoryState,
  passage: {
    id: number;
    document_id: number;
    chunk_index: number;
    section?: string | null;
    page_number?: number | null;
  },
  documentTitle?: string,
): MemoryState {
  return push(state, {
    kind: "passage",
    passageId: passage.id,
    documentId: passage.document_id,
    documentTitle,
    chunkIndex: passage.chunk_index,
    section: passage.section,
    pageNumber: passage.page_number,
  });
}

export function recordSearch(state: MemoryState, query: string): MemoryState {
  const trimmed = query.trim();
  if (!trimmed) return state;
  return push(state, { kind: "search", query: trimmed });
}

export function removeEntry(state: MemoryState, id: string): MemoryState {
  const next = { ...state, entries: state.entries.filter((entry) => entry.id !== id) };
  saveMemory(next);
  return next;
}

export function clearAll(state: MemoryState): MemoryState {
  const next = { ...state, entries: [], lastDocumentId: undefined };
  saveMemory(next);
  return next;
}

export function setEnabled(state: MemoryState, enabled: boolean): MemoryState {
  const next = { ...state, enabled };
  saveMemory(next);
  return next;
}

export function exportMemory(state: MemoryState): string {
  return JSON.stringify(
    {
      schema: "ipa.research-memory.v1",
      exportedAt: new Date().toISOString(),
      privacy: "local browser history; contains search queries which may be sensitive",
      enabled: state.enabled,
      entries: state.entries,
    },
    null,
    2,
  );
}

export function relativeAge(at: number, now = Date.now()): string {
  const seconds = Math.max(1, Math.round((now - at) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}
