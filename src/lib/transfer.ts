import {
  addQuestion,
  addSection,
  addSource,
  newProject,
  buildContextPackage,
  buildResearchPrompt,
} from "./researchProject";
import type { BundleDocument, BundlePassage } from "./bundle";
import { task, type Entry, type Match } from "./portable";

export function corpus(documents: BundleDocument[], passages: BundlePassage[]) {
  return async (id: number) => ({
    doc: documents.find((d) => d.id === id)!,
    passages: passages.filter((p) => p.document_id === id),
  });
}
export function transfer(e: Entry, rows: Match[]) {
  let p = newProject(e.title);
  const r = e.research;
  p.objective = r?.objective ?? e.brief.question;
  p.notes = (r?.workingFindings ?? [])
    .map((f) => "Interpretation (" + f.evidenceIds.join(", ") + ") " + f.text)
    .join("\n");
  for (const q of r?.researchQuestions ?? []) p = addQuestion(p, q);
  for (const s of r?.documentOutline ?? []) p = addSection(p, s);
  for (const { clip: c, doc, passageId } of rows) {
    if (!passageId) continue;
    p = addSource(p, doc as BundleDocument);
    p.clippings.push({
      id: c.id,
      source: {
        document_id: doc.id,
        title: doc.title,
        checksum: doc.checksum,
        source_url: doc.source_url ?? null,
        license: doc.license ?? null,
        page_number: c.pageNumber,
        section: null,
        passage_id: passageId,
        chunk_index: null,
        quote_sha256: c.quoteSha256,
      },
      quote: c.quotation,
      selected_text: null,
      selection: null,
      content_digest: c.quoteSha256,
      annotation: c.annotation,
      tags: c.theme ? [c.theme] : [],
      theme_ids: [],
      question_ids: [],
      role: "unresolved",
      created_at: e.createdAt,
      provenance: { kind: "selection", method: "workspace" },
      restrictions: null,
    });
  }
  return p;
}
export function compile(e: Entry, rows: Match[]) {
  const project = transfer(e, rows);
  const prompt = buildResearchPrompt(project, task);
  if (prompt.length > 32000)
    throw Error("Context exceeds 32,000 characters. Select a smaller brief.");
  return {
    context: JSON.stringify(buildContextPackage(project), null, 2),
    prompt,
  };
}
