// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse, reconcile } from "./portable";
import { corpus } from "./transfer";
import {
  questionPrompt,
  readAnswer,
  selectedSources,
  sourcesFor,
} from "./assistant";

const workspace = parse(
  readFileSync("research/ipa-workspace-research-upgraded.json", "utf8"),
);
const load = (name: string) =>
  JSON.parse(
    readFileSync("public/bundle/library/" + name + ".json", "utf8"),
  );
const resolve = corpus(load("documents"), load("passages"));

async function childrenSources() {
  const entry = workspace.entries[3];
  const matches = await reconcile(workspace, resolve);
  return {
    entry,
    sources: sourcesFor(entry, matches.get(entry.id)!),
  };
}

describe("research assistant context", () => {
  it("uses the verified workspace excerpts and research objective", async () => {
    const { sources } = await childrenSources();
    expect(sources.evidence).toHaveLength(8);
    expect(sources.evidence.every((item) => item.id.startsWith("IRL-C"))).toBe(
      true,
    );
    expect(sources.evidence.every((item) => item.quote.length > 8)).toBe(true);
    expect(sources.objective.toLowerCase()).toContain("children");
  });

  it("sends only the selected excerpts in the bounded prompt", async () => {
    const { sources } = await childrenSources();
    const first = sources.evidence[0];
    const omitted = sources.evidence[1];
    const selected = selectedSources(
      sources,
      sources.evidence
        .filter((item) => item.id !== omitted.id)
        .map((item) => item.id),
    );
    expect(selected.evidence).toHaveLength(7);
    const prompt = questionPrompt(
      "Which actions address children directly?",
      selected,
    );
    expect(prompt.length).toBeLessThanOrEqual(16000);
    const parsed = JSON.parse(prompt);
    expect(parsed.question).toBe("Which actions address children directly?");
    expect(parsed.sources.evidence).toHaveLength(7);
    expect(parsed.sources.evidence.map((item: { id: string }) => item.id)).toContain(
      first.id,
    );
    expect(
      parsed.sources.evidence.map((item: { id: string }) => item.id),
    ).not.toContain(omitted.id);
    expect(JSON.stringify(parsed.sources)).not.toContain(omitted.quote);
  });

  it("refuses a prompt that exceeds the context budget", async () => {
    const { sources } = await childrenSources();
    const oversized = {
      ...sources,
      evidence: sources.evidence.map((item) => ({
        ...item,
        quote: item.quote.repeat(400),
      })),
    };
    expect(() => questionPrompt("question", oversized)).toThrow(/too long/);
  });
});

describe("research assistant citation validation", () => {
  it("accepts findings whose ID and quotation match the supplied evidence", async () => {
    const { sources } = await childrenSources();
    const evidence = sources.evidence[0];
    const answer = readAnswer(
      JSON.stringify({
        findings: [
          {
            text: "The evidence records a specific commitment.",
            id: evidence.id,
            quote: evidence.quote.slice(0, 60),
          },
        ],
        proposals: ["Implementation evidence would strengthen this assessment."],
      }),
      sources,
    );
    expect(answer.findings).toHaveLength(1);
    expect(answer.findings[0].source.id).toBe(evidence.id);
    expect(answer.findings[0].text).toBe(
      "The evidence records a specific commitment.",
    );
    expect(answer.proposals).toEqual([
      "Implementation evidence would strengthen this assessment.",
    ]);
  });

  it("accepts a fenced JSON response", async () => {
    const { sources } = await childrenSources();
    const evidence = sources.evidence[0];
    const body = JSON.stringify({
      findings: [
        {
          text: "A quoted finding.",
          id: evidence.id,
          quote: evidence.quote.slice(0, 40),
        },
      ],
      proposals: [],
    });
    expect(readAnswer("```json\n" + body + "\n```", sources).findings).toHaveLength(
      1,
    );
  });

  it("rejects an unknown evidence identifier", async () => {
    const { sources } = await childrenSources();
    expect(() =>
      readAnswer(
        JSON.stringify({
          findings: [
            {
              text: "Unsupported claim.",
              id: "UNKNOWN-1",
              quote: sources.evidence[0].quote.slice(0, 40),
            },
          ],
          proposals: [],
        }),
        sources,
      ),
    ).toThrow(/couldn’t check the references/);
  });

  it("rejects a fabricated or altered quotation", async () => {
    const { sources } = await childrenSources();
    expect(() =>
      readAnswer(
        JSON.stringify({
          findings: [
            {
              text: "Unsupported claim.",
              id: sources.evidence[0].id,
              quote: "This sentence was never in the supplied excerpt.",
            },
          ],
          proposals: [],
        }),
        sources,
      ),
    ).toThrow(/couldn’t check the references/);
  });

  it("rejects citations and links embedded in answer text", async () => {
    const { sources } = await childrenSources();
    const base = {
      id: sources.evidence[0].id,
      quote: sources.evidence[0].quote.slice(0, 40),
    };
    for (const text of [
      "A claim with [IRL-C1] embedded.",
      "A claim citing https://example.org.",
    ]) {
      expect(() =>
        readAnswer(
          JSON.stringify({
            findings: [{ ...base, text }],
            proposals: [],
          }),
          sources,
        ),
      ).toThrow(/couldn’t check the references/);
    }
  });

  it("keeps interpretations separate and rejects malformed output", async () => {
    const { sources } = await childrenSources();
    const answer = readAnswer(
      JSON.stringify({
        findings: [],
        proposals: ["A proposed research question."],
      }),
      sources,
    );
    expect(answer.findings).toEqual([]);
    expect(answer.proposals).toEqual(["A proposed research question."]);
    expect(() => readAnswer("not json", sources)).toThrow(
      /couldn’t check the references/,
    );
    expect(() =>
      readAnswer(JSON.stringify({ findings: "none", proposals: [] }), sources),
    ).toThrow(/couldn’t check the references/);
  });
});
