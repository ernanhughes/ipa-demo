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

test("static edition shows the compiled scholarly record and downloads a citation", async ({ page }) => {
  const manifest = await (await page.request.get("./bundle/manifest.json")).json();
  const records = await (await page.request.get("./bundle/library/records.json")).json();
  const id = manifest.documents[0].id;
  expect(Object.keys(records)).toContain(String(id));
  await page.goto(`./#/documents/${id}`);
  const section = page.getByTestId("scholarly-record");
  await expect(section).toBeVisible();
  await expect(section).toContainText("Publisher");
  const download = page.waitForEvent("download");
  await section.getByRole("button", { name: "BibTeX" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`ipa-${id}.bib`);
  const body = Buffer.concat(await (await file.createReadStream())!.toArray()).toString();
  expect(body).toMatch(/^@\w+\{/);
  expect(body).toContain(manifest.documents[0].title.split(" ")[0]);
});
