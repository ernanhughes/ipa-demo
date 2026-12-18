import fs from "node:fs";

import { expect, test } from "@playwright/test";

// Completion criterion: a researcher creates a project, discovers related
// research, clips source evidence, organises it, drafts a research document,
// exports the project and recovers it by import.
test("research workbench journey: discover, clip, organise, compose, export, recover", async ({ page }) => {
  test.setTimeout(300_000);
  const marker = Date.now();

  // 1. Create a project with a template outline.
  await page.goto("./#/projects");
  await page.getByPlaceholder("e.g. Digital inclusion for children").fill(`Digital inclusion research ${marker}`);
  await page.locator("select").first().selectOption("Research proposal");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/projects\/rp-/);

  // 2. Discover a source, inspect it, find related material.
  await page.goto("./#/documents/35");
  await expect(page.getByRole("heading", { name: /Digital Ireland/ })).toBeVisible();
  await page.getByRole("button", { name: "Find related passages" }).first().click();
  await expect(page.getByText(/Related by passage embedding similarity/)).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Find related research" }).click();
  await expect(page.getByText(/similarity 0\./).first()).toBeVisible({ timeout: 120_000 });

  // 3. Clip a source passage into the project.
  await page.getByRole("button", { name: "Save to project" }).first().click();
  await expect(page.getByText(/Saved to Digital inclusion research/).first()).toBeVisible();

  // 4. Organise evidence: note, role, theme and question.
  await page.getByRole("link", { name: "Research Projects" }).first().click();
  await page.getByRole("link", { name: "Open" }).first().click();
  await page.getByRole("button", { name: "Themes" }).click();
  await page.getByPlaceholder("New theme").fill("Transferability");
  await page.getByRole("button", { name: "Add theme" }).click();
  await page.getByRole("button", { name: "Questions" }).click();
  await page.getByPlaceholder("New question").fill("Which mechanisms transfer to children?");
  await page.getByRole("button", { name: "Add question" }).click();
  await page.getByRole("button", { name: "Evidence" }).click();
  const evidenceCard = page.locator("div.card").filter({ hasText: "digest" }).first();
  await evidenceCard.locator("label", { hasText: "Researcher note" }).locator("textarea")
    .fill("Relevant to skills investment for children.");
  await evidenceCard.locator("label", { hasText: "Role" }).locator("select").selectOption("supporting");
  await evidenceCard.locator("label", { hasText: "Theme" }).locator("select").selectOption({ label: "Transferability" });
  await evidenceCard.locator("label", { hasText: "Question" }).locator("select")
    .selectOption({ label: "Which mechanisms transfer to children?" });
  await page.getByRole("button", { name: "Verify against source" }).first().click();
  await expect(page.getByText(/intact:/)).toBeVisible({ timeout: 30_000 });

  // 5. Compose a research document with cited evidence.
  await page.getByRole("button", { name: "Research document" }).click();
  await page.getByPlaceholder("New section title").fill("Findings");
  await page.getByRole("button", { name: "Add section" }).click();
  await page.locator("select").filter({ hasText: "Section…" }).selectOption({ label: "Findings" });
  await page.locator("select").filter({ hasText: "Evidence…" }).selectOption({ index: 1 });
  await page.getByRole("button", { name: /Insert quotation and citation/ }).click();
  // Exactly one section received the citation (the others are template sections).
  await expect(page.getByText("1 evidence items inserted")).toBeVisible();

  // 6. Research by analogy field with associated evidence.
  await page.getByRole("button", { name: "Analogy" }).click();
  await page.locator("textarea").first().fill("Digital inclusion strategy for the general population");
  await expect(page.locator("textarea").first()).toHaveValue(/Digital inclusion strategy/);

  // 7. Export the project and the research prompt.
  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export project (JSON)" }).click(),
  ]);
  const path = await download.path();
  const exported = JSON.parse(fs.readFileSync(path!, "utf8"));
  expect(exported.schema).toBe("ipa.research-project.v1");
  expect(exported.project.clippings.length).toBeGreaterThan(0);
  expect(exported.project.outline.some((section: any) => section.content.includes("[Digital Ireland"))).toBe(true);
  await expect(page.getByRole("button", { name: "Copy research prompt" })).toBeVisible();

  // 8. Reload (browser-local persistence) and recover by import.
  await page.reload();
  await expect(page.getByRole("button", { name: "Copy research prompt" })).toBeVisible();
  await page.locator('input[type="file"]').last().setInputFiles(path!);
  await expect(page.getByRole("heading", { name: /\(imported\)/ })).toBeVisible();
});
