/** Local research workspace persisted in the browser (no server). */

import type { ResearchBrief } from "./research";

export interface WorkspaceEntry {
  id: string;
  title: string;
  createdAt: string;
  brief: ResearchBrief;
}

const KEY = "ipa.demo.workspace.v1";

export function loadWorkspace(storage: Storage = localStorage): WorkspaceEntry[] {
  try {
    const raw = storage.getItem(storage.getItem(KEY+".active")||KEY);
    if (!raw) return [];
    const stored = JSON.parse(raw);
    const parsed=stored?.schema==="ipa.workspace.v1"?stored.entries:stored;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is WorkspaceEntry =>
        Boolean(entry && typeof entry.id === "string" && entry.brief),
    );
  } catch {
    return [];
  }
}

export function saveWorkspace(entries: WorkspaceEntry[], storage: Storage = localStorage): void {
  try {
    const key=storage.getItem(KEY+".active")||KEY;
    const stored=JSON.parse(storage.getItem(key)||"[]");
    storage.setItem(key,JSON.stringify(Array.isArray(stored)?entries:{...stored,entries}));
  } catch {
    // Storage may be unavailable (private mode, quota, embedded contexts).
  }
}

export function addEntry(
  entries: WorkspaceEntry[],
  brief: ResearchBrief,
  title?: string,
  storage: Storage = localStorage,
): WorkspaceEntry[] {
  const entry: WorkspaceEntry = {
    id: `brief-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: title?.trim() || brief.question.slice(0, 120),
    createdAt: new Date().toISOString(),
    brief,
  };
  const next = [entry, ...entries];
  saveWorkspace(next, storage);
  return next;
}

export function removeEntry(
  entries: WorkspaceEntry[],
  id: string,
  storage: Storage = localStorage,
): WorkspaceEntry[] {
  const next = entries.filter((entry) => entry.id !== id);
  saveWorkspace(next, storage);
  return next;
}

export function clearWorkspace(): void {
  localStorage.removeItem(KEY);
}
