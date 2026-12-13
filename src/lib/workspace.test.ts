import { describe, expect, it } from "vitest";
import type { ResearchBrief } from "./research";
import {
  addEntry,
  loadWorkspace,
  removeEntry,
  saveWorkspace,
  type WorkspaceEntry,
} from "./workspace";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => { map.delete(key); },
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
}

const brief: ResearchBrief = {
  question: "open data",
  mode: "extractive",
  status: "answered",
  generatedAt: "2026-12-13T00:00:00Z",
  groups: [],
  limitations: ["extractive only"],
};

describe("workspace", () => {
  it("round-trips entries and removal", () => {
    const storage = memoryStorage();
    saveWorkspace([], storage);
    const entries = addEntry([], brief, "My brief", storage);
    saveWorkspace(entries, storage);
    const loaded = loadWorkspace(storage);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].title).toBe("My brief");
    const remaining = removeEntry(loaded, loaded[0].id, storage);
    expect(remaining).toHaveLength(0);
  });
  it("returns an empty list for corrupted or foreign data", () => {
    const storage = memoryStorage();
    storage.setItem("ipa.demo.workspace.v1", "{not json");
    expect(loadWorkspace(storage)).toEqual([]);
    storage.setItem("ipa.demo.workspace.v1", JSON.stringify({ nope: true }));
    expect(loadWorkspace(storage)).toEqual([]);
    storage.setItem(
      "ipa.demo.workspace.v1",
      JSON.stringify([{ id: "x" }, { id: "y", brief }] satisfies Partial<WorkspaceEntry>[]),
    );
    const filtered = loadWorkspace(storage);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe("y");
  });
});
