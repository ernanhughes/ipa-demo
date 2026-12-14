import { expect, test } from "@playwright/test";

test("compiled application works under a nested static path", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "IPA Library", exact: true })).toBeVisible();
  const manifest = await (await page.request.get("./bundle/manifest.json")).json();
  await expect(page.getByText(`${manifest.documents.length} public documents`)).toBeVisible();

  await page.getByRole("link", { name: "Browse the library →" }).click();
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  await page.getByPlaceholder("Filter by title…").fill("Open Data");
  await expect(page.getByText(/Open Data Strategy/).first()).toBeVisible();

  await page.getByRole("link", { name: "Search", exact: true }).click();
  await page.getByPlaceholder(/Search the public library/).fill("open data");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/passages in \d+ documents/)).toBeVisible();

  await page.getByRole("link", { name: "Research", exact: true }).click();
  await page
    .getByPlaceholder(/Ask a research question/)
    .fill("What are the objectives of open data?");
  await page.getByRole("button", { name: "Run extractive research" }).click();
  await expect(page.getByText(/documents ·/)).toBeVisible();

  await page.getByRole("link", { name: "Workspace", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Research workspace" })).toBeVisible();

  expect(consoleErrors).toEqual([]);
});
