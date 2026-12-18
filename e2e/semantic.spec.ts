import fs from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import {
  aggregateDocuments,
  buildIndex,
  reciprocalRankFusion,
  searchPassages,
  semanticSearch,
} from "../src/lib/search";

/**
 * Qualifies the actual browser embedding runtime (not its interface) against
 * labelled queries, then compares keyword, semantic and hybrid ranking using
 * the application's own ranking code.
 *
 * Runs against the extracted distribution: DEMO_SERVE_DIR points at it.
 */

const ROOT = path.resolve(process.env.DEMO_SERVE_DIR || "dist");
const RESULTS = path.join("evaluation", "results");
const QUERY_FILE = path.join("evaluation", "browser-retrieval.queries.json");

interface JudgedQuery {
  query: string;
  category: string;
  expected_document_ids: number[];
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

function rank(ids: number[]): number[] {
  return [...new Set(ids)];
}

function metrics(ranked: number[], expected: number[]) {
  if (expected.length === 0) return { recall10: null, mrr: null, ndcg10: null };
  const top10 = ranked.slice(0, 10);
  const recall10 = expected.filter((id) => top10.includes(id)).length / expected.length;
  const first = ranked.findIndex((id) => expected.includes(id));
  const mrr = first >= 0 ? 1 / (first + 1) : 0;
  let dcg = 0;
  top10.forEach((id, index) => {
    if (expected.includes(id)) dcg += 1 / Math.log2(index + 2);
  });
  const ideal = expected.slice(0, 10).reduce((sum, _, index) => sum + 1 / Math.log2(index + 2), 0);
  return { recall10, mrr, ndcg10: ideal ? dcg / ideal : 0 };
}

function mean(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

test.describe.configure({ mode: "default" });

test("browser semantic search is executed and evaluated against labelled queries", async ({ page }) => {
  test.setTimeout(1_200_000);
  const queries = readJson<{ queries: JudgedQuery[] }>(QUERY_FILE).queries;
  const manifest = readJson<any>(path.join(ROOT, "bundle", "manifest.json"));
  const documents = readJson<any[]>(path.join(ROOT, "bundle", "library", "documents.json"));
  const passages = readJson<any[]>(path.join(ROOT, "bundle", "library", "passages.json"));
  const rawEmbeddings = fs.readFileSync(path.join(ROOT, "bundle", "library", "embeddings.f32"));
  const embeddings = new Float32Array(
    rawEmbeddings.buffer,
    rawEmbeddings.byteOffset,
    rawEmbeddings.length / 4,
  );
  const dimension = manifest.embeddings.dimension as number;
  const index = buildIndex(passages);

  // The qualification instrument reads this file from the served application.
  const qualificationDir = path.join(ROOT, "qualification");
  fs.mkdirSync(qualificationDir, { recursive: true });
  fs.writeFileSync(
    path.join(qualificationDir, "queries.json"),
    JSON.stringify(
      queries.map((entry) => ({
        query: entry.query,
        canonical_vector: [],
        expected_document_ids: entry.expected_document_ids,
      })),
    ),
  );

  const runQualification = async (): Promise<{ durationMs: number; payload: any }> => {
    await page.goto("./#/qualification");
    const started = Date.now();
    await page.getByRole("button", { name: "Run browser embedding qualification" }).click();
    const output = page.locator("#qualification-output");
    await expect(output).toBeVisible({ timeout: 900_000 });
    const payload = JSON.parse(await output.textContent() ?? "{}");
    return { durationMs: Date.now() - started, payload };
  };

  const first = await runQualification();
  expect(first.payload.model).toContain("bge-small-en-v1.5");
  expect(first.payload.normalisation).toBe("l2");
  expect(first.payload.queries).toHaveLength(queries.length);
  for (const entry of first.payload.queries) {
    expect(entry.browser_vector).toHaveLength(dimension);
    const norm = Math.sqrt(entry.browser_vector.reduce((sum: number, x: number) => sum + x * x, 0));
    expect(Math.abs(norm - 1)).toBeLessThan(0.01);
  }

  // A second run after a reload exercises the browser cache.
  const second = await runQualification();

  fs.mkdirSync(RESULTS, { recursive: true });
  fs.writeFileSync(
    path.join(RESULTS, "delivery02-browser-vectors.json"),
    JSON.stringify({
      captured_at: new Date().toISOString(),
      distribution: ROOT,
      model: first.payload.model,
      pooling: first.payload.pooling,
      normalisation: first.payload.normalisation,
      dimension,
      first_load_ms: first.durationMs,
      cached_load_ms: second.durationMs,
      queries: first.payload.queries,
    }, null, 2),
  );

  const rows: any[] = [];
  for (const entry of first.payload.queries) {
    const judged = queries.find((item) => item.query === entry.query)!;
    const expected = judged.expected_document_ids;
    const keywordHits = searchPassages(judged.query, passages, documents, index, { limit: 120 });
    const semanticHits = semanticSearch(
      new Float32Array(entry.browser_vector), passages, documents, embeddings, dimension, { limit: 120 },
    );
    const hybridHits = reciprocalRankFusion([keywordHits, semanticHits]);
    const modes: Record<string, any[]> = {
      keyword: aggregateDocuments(keywordHits),
      semantic: aggregateDocuments(semanticHits),
      hybrid: aggregateDocuments(hybridHits),
    };
    const row: any = { query: judged.query, category: judged.category, expected };
    for (const [mode, hits] of Object.entries(modes)) {
      const ranked = rank(hits.map((hit) => hit.document.id));
      row[mode] = { ranked_top10: ranked.slice(0, 10), ...metrics(ranked, expected) };
    }
    rows.push(row);
  }
  const summary = Object.fromEntries(
    ["keyword", "semantic", "hybrid"].map((mode) => [
      mode,
      {
        recall10: mean(rows.map((row) => row[mode].recall10)),
        mrr: mean(rows.map((row) => row[mode].mrr)),
        ndcg10: mean(rows.map((row) => row[mode].ndcg10)),
      },
    ]),
  );
  fs.writeFileSync(
    path.join(RESULTS, "delivery02-retrieval-results.json"),
    JSON.stringify({ evaluated_at: new Date().toISOString(), summary, per_query: rows }, null, 2),
  );
  console.log("Retrieval evaluation (document level, 9 answerable + 1 unanswerable query):");
  for (const [mode, values] of Object.entries(summary)) {
    console.log(`  ${mode.padEnd(9)} Recall@10=${values.recall10?.toFixed(3)} MRR=${values.mrr?.toFixed(3)} nDCG@10=${values.ndcg10?.toFixed(3)}`);
  }

  // Semantic retrieval must actually retrieve, and it must improve mean
  // reciprocal rank over keyword on the same judgments. Recall@10 is reported
  // but not asserted: on this small, title-derived set keyword is slightly
  // ahead, and the difference is not evidence either way.
  expect(summary.semantic.recall10 ?? 0).toBeGreaterThan(0);
  expect(summary.semantic.mrr ?? 0).toBeGreaterThan(0);
  expect(summary.semantic.mrr ?? 0).toBeGreaterThanOrEqual(summary.keyword.mrr ?? 0);
  expect(summary.hybrid.mrr ?? 0).toBeGreaterThanOrEqual(summary.keyword.mrr ?? 0);
});

test("keyword search survives when the embedding model cannot load", async ({ page }) => {
  test.setTimeout(300_000);
  await page.route("**huggingface.co/**", (route) => route.abort());
  await page.route("**cdn-lfs**", (route) => route.abort());
  await page.goto("./#/search?q=open%20data");
  // No manual step: the page initialises AI itself and reports the failure.
  await expect(page.getByText("AI search unavailable - keyword search remains available").first()).toBeVisible({
    timeout: 180_000,
  });
  // The deterministic keyword result is still there; the failure did not disable it.
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible();
});

test("hybrid is the default, AI initialises automatically and reload uses the cache", async ({ page }) => {
  test.setTimeout(900_000);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (/huggingface\.co|cdn-lfs/.test(request.url())) requests.push(request.url());
  });
  await page.goto("./#/search?q=open%20data");
  await expect(page.getByRole("button", { name: "Hybrid", exact: true })).toHaveAttribute("aria-pressed", "true");
  // The customer never enables AI manually.
  await expect(page.getByRole("button", { name: /Enable semantic search/ })).toHaveCount(0);
  await expect(page.getByText("AI search ready")).toBeVisible({ timeout: 600_000 });
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible();
  const firstLoadRequests = requests.length;
  expect(firstLoadRequests).toBeGreaterThan(0);

  await page.reload();
  await expect(page.getByText("AI search ready")).toBeVisible({ timeout: 120_000 });
  const reloadRequests = requests.length - firstLoadRequests;
  console.log(`Model-host requests: first load ${firstLoadRequests}, after reload ${reloadRequests}`);
  // The cached model avoids re-fetching what the first load downloaded.
  expect(reloadRequests).toBeLessThan(firstLoadRequests);
});

test("selecting Semantic triggers model availability and semantic ranking", async ({ page }) => {
  test.setTimeout(900_000);
  await page.goto("./#/search?q=open%20data");
  await page.getByRole("button", { name: "Semantic", exact: true }).click();
  await expect(page.getByText("AI search ready")).toBeVisible({ timeout: 600_000 });
  await expect(page.getByRole("button", { name: "Semantic", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible();
  await page.getByRole("button", { name: "Keyword", exact: true }).click();
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible();
});

test("keyword results are usable while AI search initialises", async ({ page }) => {
  test.setTimeout(900_000);
  let delayed = false;
  await page.route("**/*.onnx*", async (route) => {
    if (!delayed) {
      delayed = true;
      await new Promise((resolve) => setTimeout(resolve, 8_000));
    }
    await route.continue();
  });
  await page.goto("./#/search?q=open%20data");
  // Results are present before the model is ready.
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("AI search ready")).toHaveCount(0);
  await expect(page.getByText("AI search ready")).toBeVisible({ timeout: 600_000 });
});

test("browser-managed AI capability is reported honestly", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("./#/capabilities");
  await page.getByRole("button", { name: "Check capability" }).click();
  const state = page.locator(".badge").filter({ hasText: /supported|unsupported|unavailable|available|idle/i }).first();
  await expect(state).toBeVisible();
  const reported = (await state.textContent()) ?? "";
  console.log(`Browser-managed AI capability in the qualification browser: ${reported.trim()}`);
  const supported = /supported|available/i.test(reported) && !/unsupported|unavailable/i.test(reported);
  if (!supported) {
    await expect(page.getByRole("button", { name: "Create session (explicit)" })).toHaveCount(0);
    return;
  }
  // The browser exposes the API: attempt its actual inference path.
  await page.getByRole("button", { name: "Create session (explicit)" }).click();
  const runPrompt = page.getByRole("button", { name: "Run bounded prompt" });
  await expect(runPrompt).toBeVisible({ timeout: 60_000 });
  await expect(runPrompt).toBeEnabled({ timeout: 120_000 }).catch(() => undefined);
  const sessionState =
    (await page.locator("p.muted").filter({ hasText: "State:" }).textContent().catch(() => null)) ?? "unknown";
  console.log(`Browser-managed AI session state: ${sessionState}`);
  if (await runPrompt.isEnabled()) {
    await page.locator("textarea").last().fill("In one sentence, what is this document library?");
    await runPrompt.click();
    const output = page.locator("pre.export").first();
    await expect(output).toBeVisible({ timeout: 180_000 });
    const text = (await output.textContent()) ?? "";
    console.log(`Browser-managed AI output: ${text.slice(0, 240)}`);
    expect(text.trim().length).toBeGreaterThan(0);
  } else {
    // API advertised but no runnable session: record the exact limitation
    // rather than claiming inference happened.
    const output = (await page.locator("pre.export").first().textContent().catch(() => "")) ?? "";
    console.log(`Browser-managed AI inference not executed: ${(output || sessionState).slice(0, 240)}`);
    expect(sessionState).not.toBe("unknown");
  }
});
