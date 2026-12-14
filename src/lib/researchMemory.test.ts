import { describe, expect, it } from "vitest";
import {
  EMPTY_MEMORY,
  MAX_ENTRIES,
  MEMORY_KEY,
  MEMORY_VERSION,
  clearAll,
  exportMemory,
  loadMemory,
  recordDocumentVisit,
  recordPassageView,
  recordSearch,
  relativeAge,
  removeEntry,
  saveMemory,
  setEnabled,
  type MemoryState,
} from "./researchMemory";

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

function withStorage<T>(run: (storage: Storage) => T): T {
  return run(memoryStorage());
}

describe("research memory", () => {
  it("records and deduplicates visits, keeping the newest first", () => {
    withStorage((storage) => {
      let state: MemoryState = { ...EMPTY_MEMORY };
      state = recordDocumentVisit(state, { id: 1, title: "First" });
      state = recordDocumentVisit(state, { id: 2, title: "Second" });
      state = recordDocumentVisit(state, { id: 1, title: "First" });
      expect(state.entries).toHaveLength(2);
      expect(state.entries[0].documentId).toBe(1);
      expect(state.lastDocumentId).toBe(1);
      saveMemory(state, storage);
      expect(loadMemory(storage).entries).toHaveLength(2);
    });
  });

  it("bounds retention", () => {
    withStorage(() => {
      let state: MemoryState = { ...EMPTY_MEMORY };
      for (let index = 0; index < MAX_ENTRIES + 25; index += 1) {
        state = recordDocumentVisit(state, { id: index, title: `Doc ${index}` });
      }
      expect(state.entries).toHaveLength(MAX_ENTRIES);
      expect(state.entries[0].documentId).toBe(MAX_ENTRIES + 24);
    });
  });

  it("does not collect while disabled", () => {
    withStorage(() => {
      let state = setEnabled({ ...EMPTY_MEMORY }, false);
      state = recordSearch(state, "open data");
      expect(state.entries).toHaveLength(0);
      state = setEnabled(state, true);
      state = recordSearch(state, "open data");
      expect(state.entries).toHaveLength(1);
    });
  });

  it("records passages with a resume location", () => {
    withStorage(() => {
      const state = recordPassageView(
        { ...EMPTY_MEMORY },
        { id: 11, document_id: 1, chunk_index: 4, section: "Pillars", page_number: 7 },
        "Open Data Strategy",
      );
      const entry = state.entries[0];
      expect(entry.kind).toBe("passage");
      expect(entry.chunkIndex).toBe(4);
      expect(entry.section).toBe("Pillars");
      expect(entry.pageNumber).toBe(7);
    });
  });

  it("removes individual entries and clears the whole history", () => {
    withStorage((storage) => {
      let state = recordDocumentVisit({ ...EMPTY_MEMORY }, { id: 1, title: "A" });
      state = recordSearch(state, "query");
      const firstId = state.entries[0].id;
      state = removeEntry(state, firstId);
      expect(state.entries).toHaveLength(1);
      state = clearAll(state);
      expect(state.entries).toHaveLength(0);
      expect(state.lastDocumentId).toBeUndefined();
      expect(loadMemory(storage).entries).toHaveLength(0);
    });
  });

  it("exports an explicit, labelled artifact", () => {
    withStorage(() => {
      const state = recordSearch({ ...EMPTY_MEMORY }, "sensitive query");
      const exported = JSON.parse(exportMemory(state));
      expect(exported.schema).toBe("ipa.research-memory.v1");
      expect(exported.privacy).toContain("sensitive");
      expect(exported.entries[0].query).toBe("sensitive query");
    });
  });

  it("rejects incompatible or corrupted storage", () => {
    withStorage((storage) => {
      storage.setItem(MEMORY_KEY, "{not json");
      expect(loadMemory(storage)).toEqual(EMPTY_MEMORY);
      storage.setItem(MEMORY_KEY, JSON.stringify({ version: 99, enabled: true, entries: [] }));
      expect(loadMemory(storage)).toEqual(EMPTY_MEMORY);
      storage.setItem(
        MEMORY_KEY,
        JSON.stringify({
          version: MEMORY_VERSION,
          enabled: true,
          entries: [{ id: "x", kind: "unknown", at: 1 }, { id: "y", kind: "search", at: 2, query: "q" }],
        }),
      );
      const loaded = loadMemory(storage);
      expect(loaded.entries).toHaveLength(1);
      expect(loaded.entries[0].id).toBe("y");
    });
  });

  it("formats relative ages", () => {
    const now = Date.now();
    expect(relativeAge(now - 5_000, now)).toBe("5s ago");
    expect(relativeAge(now - 120_000, now)).toBe("2m ago");
    expect(relativeAge(now - 3 * 3600_000, now)).toBe("3h ago");
    expect(relativeAge(now - 2 * 86400_000, now)).toBe("2d ago");
  });
});
