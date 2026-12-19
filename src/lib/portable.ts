export const LIMIT = 2_000_000;
export const schema = "ipa.workspace.v1";
export const extension = "ipa.workspace-research-extension.v1";
export interface Source {
  id: number;
  version: number;
  checksum: string;
  title: string;
  license?: string | null;
  source_url?: string | null;
  access_level?: string;
  state?: string;
  private?: boolean;
  licence?: { redistributable?: boolean } | string;
}
export interface Clip {
  id: string;
  documentId: number;
  documentVersion: number;
  sourceChecksum: string;
  quotation: string;
  quoteSha256: string;
  pageNumber: number | null;
  passageId: number | null;
  annotation: string;
  theme: string;
}
export interface Entry {
  id: string;
  title: string;
  createdAt: string;
  brief: {
    question: string;
    limitations: string[];
    groups: {
      document: Source;
      score: number;
      passages: {
        passageId: number;
        quote: string;
        quoteSha256: string;
        pageNumber: number | null;
      }[];
    }[];
  };
  research?: {
    schema: string;
    objective: string;
    evidence: Clip[];
    researchQuestions: string[];
    workingFindings: { text: string; evidenceIds: string[] }[];
    documentOutline: string[];
    sourceNotes: string[];
  };
}
export interface Package {
  schema: string;
  id: string;
  title: string;
  entries: Entry[];
}
export type Resolve = (
  id: number,
) => Promise<{
  doc: Source;
  passages: { id: number; page_number?: number | null; text: string }[];
}>;
export type Match = { clip: Clip; doc: Source; passageId: number | null };
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
const str = (v: unknown) => typeof v === "string" && !!v.trim();
const strings = (a: unknown) => Array.isArray(a) && a.every(str);
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const hash = (v: string) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
function open(d: Source) {
  return (
    d.access_level === "open" &&
    !d.private &&
    d.state === "published" &&
    !(typeof d.licence === "object" && d.licence?.redistributable === false)
  );
}
export function legacy(e: Entry): Clip[] {
  return e.brief.groups.flatMap(({ document: d, passages }) =>
    passages.map((p) => ({
      id: "P-" + d.id + "-" + p.passageId,
      documentId: d.id,
      documentVersion: d.version,
      sourceChecksum: d.checksum,
      quotation: p.quote,
      quoteSha256: p.quoteSha256,
      pageNumber: p.pageNumber,
      passageId: p.passageId,
      annotation: "",
      theme: "",
    })),
  );
}
export function parse(raw: string): Package {
  check(
    new TextEncoder().encode(raw).length <= LIMIT,
    "Workspace exceeds 2 MB.",
  );
  const data = JSON.parse(raw);
  const w: Package = Array.isArray(data)
    ? {
        schema,
        id: crypto.randomUUID(),
        title: "Imported workspace",
        entries: data,
      }
    : data;
  check(
    w?.schema === schema &&
      str(w.id) &&
      str(w.title) &&
      Array.isArray(w.entries) &&
      w.entries.length <= 100,
    "Expected ipa.workspace.v1 or a legacy array of up to 100 briefs.",
  );
  const ids = new Set();
  for (const e of w.entries) {
    check(
      str(e?.id) &&
        !ids.has(e.id) &&
        str(e.title) &&
        str(e.createdAt) &&
        Number.isFinite(Date.parse(e.createdAt)) &&
        str(e.brief?.question) &&
        strings(e.brief.limitations) &&
        Array.isArray(e.brief.groups),
      "Invalid or duplicate brief.",
    );
    ids.add(e.id);
    for (const g of e.brief.groups) {
      const d = g?.document;
      check(
        d &&
          positive(d.id) &&
          positive(d.version) &&
          hash(d.checksum) &&
          str(d.title) &&
          Number.isFinite(g.score) &&
          Array.isArray(g.passages) &&
          g.passages.every((p) => positive(p?.passageId)),
        "Malformed source or passage.",
      );
      check(
        open(d),
        "Restricted source withheld. Import only shareable public material.",
      );
    }
    const r = e.research;
    if (r !== undefined)
      check(
        r?.schema === extension &&
          str(r.objective) &&
          Array.isArray(r.evidence) &&
          strings(r.researchQuestions) &&
          strings(r.documentOutline) &&
          strings(r.sourceNotes) &&
          Array.isArray(r.workingFindings),
        "Invalid research extension.",
      );
    const clips = new Set();
    for (const c of [...(r?.evidence ?? []), ...legacy(e)]) {
      check(
        str(c?.id) &&
          /^[\w.-]{1,100}$/.test(c.id) &&
          !clips.has(c.id) &&
          positive(c.documentId) &&
          positive(c.documentVersion) &&
          hash(c.sourceChecksum) &&
          hash(c.quoteSha256) &&
          str(c.quotation) &&
          typeof c.annotation === "string" &&
          typeof c.theme === "string" &&
          (c.pageNumber === null
            ? c.passageId !== null
            : positive(c.pageNumber)) &&
          (c.passageId === null || positive(c.passageId)),
        "Malformed or duplicate evidence in " + e.title,
      );
      clips.add(c.id);
    }
    for (const f of r?.workingFindings ?? [])
      check(
        str(f?.text) &&
          strings(f.evidenceIds) &&
          f.evidenceIds.every((id) => clips.has(id)),
        "Invalid finding or unknown citation.",
      );
  }
  return w;
}
export async function reconcile(w: Package, resolve: Resolve) {
  const sources = new Map<number, ReturnType<Resolve>>();
  const matches = new Map<string, Match[]>();
  for (const e of w.entries) {
    const rows: Match[] = [];
    for (const { document: d } of e.brief.groups) {
      if (!sources.has(d.id)) sources.set(d.id, resolve(d.id));
      const { doc } = await sources.get(d.id)!;
      check(
        doc && open(doc),
        "Source unavailable or restricted. Content withheld.",
      );
      check(
        doc.id === d.id &&
          doc.version === d.version &&
          doc.checksum === d.checksum,
        "Version or checksum mismatch for source " + d.id,
      );
    }
    for (const clip of [...(e.research?.evidence ?? []), ...legacy(e)]) {
      const id = clip.documentId;
      if (!sources.has(id)) sources.set(id, resolve(id));
      const { doc, passages } = await sources.get(id)!;
      check(
        doc && open(doc),
        "Source " + id + " is unavailable or restricted. Content withheld.",
      );
      check(
        doc.id === id &&
          doc.version === clip.documentVersion &&
          doc.checksum === clip.sourceChecksum,
        "Version or checksum mismatch for source " + id,
      );
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(clip.quotation),
      );
      check(
        Array.from(new Uint8Array(digest), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("") === clip.quoteSha256,
        "Quotation digest mismatch for " + clip.id,
      );
      const candidates = passages.filter(
        (p) =>
          (clip.pageNumber === null || p.page_number === clip.pageNumber) &&
          p.text.includes(clip.quotation),
      );
      const passage =
        candidates.find((p) => p.id === clip.passageId) ?? candidates[0];
      rows.push({ doc, clip, passageId: passage?.id ?? null });
    }
    matches.set(e.id, rows);
  }
  return matches;
}
export function merge(a: Package, b: Package) {
  const ids = new Set(a.entries.map((e) => e.id));
  return parse(
    JSON.stringify({
      ...a,
      entries: [...a.entries, ...b.entries.filter((e) => !ids.has(e.id))],
    }),
  );
}
export const task =
  "Using only the supplied evidence, identify Irish strategy commitments relevant to children and AI literacy, gaps in this evidence, additional research needed and a preliminary policy-paper structure. Distinguish commitments from delivery, interpretations and proposals. Cite each factual claim with exact IDs like [IRL-C1]. No tools. Keep under 500 words.";
