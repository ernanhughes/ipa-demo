/**
 * Extractive research: retrieve ranked passages, group them by document and
 * build a cited brief. Every quotation is copied verbatim from the bundle.
 * No generative model is required; browser-managed AI is an optional layer.
 */

import type { BundleDocument } from "./bundle";
import type { PassageHit } from "./search";

export interface ResearchGroup {
  document: BundleDocument;
  score: number;
  passages: {
    passageId: number;
    chunkIndex: number;
    section: string | null;
    pageNumber: number | null;
    quote: string;
    quoteSha256: string;
    score: number;
  }[];
}

export interface ResearchBrief {
  question: string;
  mode: "extractive";
  status: "answered" | "insufficient_evidence";
  generatedAt: string;
  groups: ResearchGroup[];
  limitations: string[];
}

export function buildExtractiveBrief(
  question: string,
  hits: PassageHit[],
  options: { maxGroups?: number; maxPassagesPerGroup?: number } = {},
): ResearchBrief {
  const maxGroups = options.maxGroups ?? 6;
  const maxPassages = options.maxPassagesPerGroup ?? 3;
  const groups = new Map<number, ResearchGroup>();
  for (const hit of hits) {
    if (!hit.document) continue;
    let group = groups.get(hit.document.id);
    if (!group) {
      group = { document: hit.document, score: hit.score, passages: [] };
      groups.set(hit.document.id, group);
    }
    if (group.passages.length >= maxPassages) continue;
    group.passages.push({
      passageId: hit.passage.id,
      chunkIndex: hit.passage.chunk_index,
      section: hit.passage.section,
      pageNumber: hit.passage.page_number,
      quote: hit.passage.text,
      quoteSha256: hit.passage.quote_sha256,
      score: hit.score,
    });
  }
  const ordered = [...groups.values()].sort((a, b) => b.score - a.score).slice(0, maxGroups);
  return {
    question,
    mode: "extractive",
    status: ordered.length ? "answered" : "insufficient_evidence",
    generatedAt: new Date().toISOString(),
    groups: ordered,
    limitations: [
      "Extractive only: passages are quoted verbatim and no interpretation is generated.",
      "Evidence coverage depends on the keyword ranking; semantic support is not assessed.",
      "Absence of a result is not evidence that the library does not cover the topic.",
    ],
  };
}

export function briefToMarkdown(brief: ResearchBrief): string {
  const lines = [
    `# Research brief`,
    "",
    `**Question:** ${brief.question}`,
    "",
    `**Mode:** ${brief.mode} · **Status:** ${brief.status} · **Generated:** ${brief.generatedAt}`,
    "",
  ];
  if (!brief.groups.length) {
    lines.push("_Insufficient evidence: no indexed passage matched the question._");
  }
  for (const group of brief.groups) {
    lines.push(`## ${group.document.title}`);
    lines.push(
      `Document id ${group.document.id} · ${group.document.license} · score ${group.score.toFixed(3)}`,
      "",
    );
    for (const passage of group.passages) {
      const location = [
        passage.section ? `section: ${passage.section}` : null,
        passage.pageNumber ? `page ${passage.pageNumber}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      lines.push(
        `> ${passage.quote}`,
        "",
        `- passage ${passage.passageId}, chunk ${passage.chunkIndex}${location ? `, ${location}` : ""}`,
        `- quote sha256: ${passage.quoteSha256}`,
        "",
      );
    }
  }
  lines.push("## Limitations", "");
  lines.push(...brief.limitations.map((item) => `- ${item}`));
  return lines.join("\n");
}

export function briefToJson(brief: ResearchBrief): string {
  return JSON.stringify(brief, null, 2);
}
