// @vitest-environment node
import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse, merge, reconcile, LIMIT } from "./portable";
import { compile, corpus, transfer } from "./transfer";
const raw = readFileSync(
  "research/ipa-workspace-research-upgraded.json",
  "utf8",
);
const load = (name: string) =>
  JSON.parse(readFileSync("public/bundle/library/" + name + ".json", "utf8"));
const resolve = corpus(load("documents"), load("passages"));
it("preserves the two legacy entries, both extensions and duplicate IDs on explicit merge", () => {
  const w = parse(raw),
    original = parse(JSON.stringify(w.entries.slice(0, 2)));
  expect(merge(original, w).entries).toEqual(w.entries);
  expect(merge(w, w)).toEqual(w);
  expect(parse(JSON.stringify(w))).toEqual(w);
});
it("matches every supplied excerpt and compiles the children's brief", async () => {
  const w = parse(raw),
    m = await reconcile(w, resolve);
  const clips = [...m.values()]
    .flat()
    .filter((x) => x.clip.id.startsWith("IRL-"));
  expect(clips).toHaveLength(14);
  expect(clips.every((x) => x.passageId)).toBe(true);
  const e = w.entries[3],
    rows = m.get(e.id)!.slice(0, 8);
  expect(
    JSON.parse(compile(e, rows).context).evidence.map(
      (c: { id: string }) => c.id,
    ),
  ).toEqual(e.research!.evidence.map((c) => c.id));
  expect(transfer(e, rows).outline).toHaveLength(
    e.research!.documentOutline.length,
  );
});
it("rejects foreign, oversized and malformed inputs", () => {
  expect(() => parse('{"schema":"ipa.research-project.v1"}')).toThrow();
  expect(() => parse(" ".repeat(LIMIT + 1))).toThrow();
  const w = parse(raw);
  w.entries[3].research!.evidence[0].pageNumber = -1;
  expect(() => parse(JSON.stringify(w))).toThrow();
});
it("withholds restricted, mismatched and altered material", async () => {
  const w = parse(raw);
  await expect(
    reconcile(w, async (id) => {
      const x = await resolve(id);
      return { ...x, doc: { ...x.doc, access_level: "restricted" } };
    }),
  ).rejects.toThrow(/restricted/);
  const c = w.entries[3].research!.evidence[0];
  c.documentVersion++;
  await expect(reconcile(w, resolve)).rejects.toThrow(/Version/);
  c.documentVersion--;
  c.quotation += "!";
  await expect(reconcile(w, resolve)).rejects.toThrow(/digest/);
  c.sourceChecksum = "a".repeat(64);
  await expect(reconcile(w, resolve)).rejects.toThrow(/checksum/);
});
it("retains unmatched page clips without manufacturing a passage", async () => {
  const w = parse(raw),
    e = w.entries[3];
  const rows = (
    await reconcile(w, async (id) => ({ ...(await resolve(id)), passages: [] }))
  ).get(e.id)!;
  expect(rows[0].passageId).toBeNull();
  expect(transfer(e, rows).clippings).toHaveLength(0);
});

it("reimports the reviewed policy workspace with the original evidence intact", async () => {
  const reviewed = parse(readFileSync("research/ireland-reviewed.workspace.json", "utf8"));
  const original = parse(raw);
  expect(reviewed.entries.slice(0, 3)).toEqual(original.entries.slice(0, 3));
  expect(reviewed.entries[3].research!.evidence).toEqual(original.entries[3].research!.evidence);
  expect(reviewed.entries[3].research!.workingFindings).toHaveLength(4);
  expect((await reconcile(reviewed, resolve)).size).toBe(4);
});
