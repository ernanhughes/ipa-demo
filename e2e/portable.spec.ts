import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

test("portable workspace from preview to continued research and project", async ({
  page,
}) => {
  await page.goto("./#/workspace");
  const file = page.locator(".portable input[type=file]");
  await file.setInputFiles("research/ipa-workspace-research-upgraded.json");
  await expect(page.getByText(/Import preview · 4 briefs/)).toBeVisible();
  const children = page.locator(".portable > details").last();
  await children.locator("summary").first().click();
  await expect(children.locator("article").first()).toContainText(
    "Verified in passage 365",
  );
  await expect(children.locator("article a").first()).toHaveAttribute(
    "href",
    /2030.pdf#page=20$/,
  );
  await page.getByText("Import as new workspace").click();
  await expect(page.getByRole("status")).toContainText("Workspace saved");
  await page.reload();
  await expect(page.locator(".portable > details")).toHaveCount(4);
  await children.locator("summary").first().click();
  await children.getByText("Edit research").click();
  await children
    .getByLabel("IRL-C1 annotation")
    .fill("Check implementation with schools");
  await children
    .getByLabel(/Research questions/)
    .fill("Who evaluates outcomes?");
  await children.getByText("Save changes").click();
  await expect(
    children.getByText("Who evaluates outcomes?", { exact: true }),
  ).toBeVisible();
  await children.getByText("Review context").click();
  await expect(children.locator("pre")).toContainText(
    "Check implementation with schools",
  );
  await page.screenshot({ path: "test-results/workspace.png", fullPage: true });
  const downloaded = page.waitForEvent("download");
  await page.getByText("Export entire workspace").click();
  const saved = await (await downloaded).path();
  expect(JSON.parse(readFileSync(saved, "utf8")).schema).toBe(
    "ipa.workspace.v1",
  );
  await file.setInputFiles(saved);
  await expect(page.getByText(/4 duplicate IDs/)).toBeVisible();
  await page.getByText("Merge and skip duplicate IDs").click();
  await expect(page.locator(".portable > details")).toHaveCount(4);
  await expect(page.getByText(/Import preview/)).toHaveCount(0);
  await children.locator("summary").first().click();
  await children.getByText("Copy to Research Projects").click();
  await expect(page).toHaveURL(/projects\/rp-/);
  await page.getByRole("button", { name: "Evidence", exact: true }).click();
  await expect(
    page
      .locator("textarea")
      .filter({ hasText: "Check implementation with schools" })
      .first(),
  ).toBeVisible();
});

test("drop a reviewed copy, inspect handoff and switch without overwriting", async ({page,context}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./#/workspace");
  const raw = readFileSync("research/ireland-reviewed.workspace.json","utf8");
  const transfer = await page.evaluateHandle(text => {
    const data = new DataTransfer();
    data.items.add(new File([text],"reviewed.json",{type:"application/json"}));
    return data;
  }, raw);
  await page.locator(".portable").dispatchEvent("drop",{dataTransfer:transfer});
  await expect(page.getByText(/Import preview · 4 briefs/)).toBeVisible();
  await page.getByText("Import as new workspace").click();
  await expect(page.getByRole("status")).toContainText("Workspace saved");
  const children = page.locator(".portable > details").last();
  await children.locator("summary").first().click();
  await expect(children.getByText(/Researcher review of hosted analysis/)).toBeVisible();
  await children.getByText("Copy research context").click();
  await expect(page.getByRole("status")).toContainText("Copied");
  const copied = JSON.parse(await page.evaluate(()=>navigator.clipboard.readText()));
  expect(copied.evidence).toHaveLength(8);
  await children.getByText("Copy research prompt").click();
  await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("# Research task");
  const download=page.waitForEvent("download");
  await children.getByText("Export research context").click();
  const saved=JSON.parse(readFileSync(await (await download).path(),"utf8"));
  expect(saved.evidence).toEqual(copied.evidence);
  await expect(children.getByText(/Open ChatGPT/)).toHaveAttribute("href","https://chatgpt.com/");
  const selector=page.getByLabel("Active workspace");
  await selector.selectOption({index:0});
  await expect(page.getByText("No saved briefs yet.")).toBeVisible();
  await selector.selectOption({index:1});
  await expect(page.locator(".portable > details")).toHaveCount(4);
});
