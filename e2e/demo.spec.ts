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

test("compiled edition: collections, metadata inspection, missing source, refresh and responsive layout", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  const collections = await (await page.request.get("./bundle/library/collections.json")).json();
  const documents = await (await page.request.get("./bundle/library/documents.json")).json();

  // Collection browsing filters the library to that collection.
  await page.goto("./#/library");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  const withDocuments = collections.find((collection: any) =>
    documents.some((document: any) => document.collection_id === collection.id),
  );
  if (withDocuments) {
    await page.locator("select").selectOption(String(withDocuments.id));
    const expected = documents.filter((document: any) => document.collection_id === withDocuments.id).length;
    await expect(page.getByText(`${expected} documents`)).toBeVisible();
  }

  // Document discovery and metadata inspection, including a refresh of the
  // deep link while served under the deployment subpath.
  const document = documents[0];
  await page.goto(`./#/documents/${document.id}`);
  await expect(page.getByRole("heading", { name: document.title })).toBeVisible();
  await expect(page.getByText("Document id")).toBeVisible();
  await expect(page.getByText("Indexed passages")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: document.title })).toBeVisible();

  // A missing source is reported honestly, not rendered as an empty page.
  await page.goto("./#/documents/999999");
  await expect(page.getByText("Document not found in this compiled edition.")).toBeVisible();

  // Responsive layout: a phone-sized viewport still navigates.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "IPA Library", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Browse the library →" }).click();
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();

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

test("cited passages link to the original source at the cited page", async ({ page }) => {
  const passages = await (await page.request.get("./bundle/library/passages.json")).json();
  const documents = await (await page.request.get("./bundle/library/documents.json")).json();
  // The named case: Digital Ireland strategy, passage 434, page 42.
  const target = passages.find((passage: any) => passage.id === 434);
  expect(target).toBeTruthy();
  expect(target.document_id).toBe(35);
  expect(target.page_number).toBe(42);
  const source = documents.find((document: any) => document.id === 35);
  expect(source.source_url).toMatch(/\.pdf$/);

  await page.goto("./#/documents/35");
  await expect(page.getByRole("button", { name: /Show more/ })).toBeVisible();
  // 40 passages are shown initially and each click adds 40; the target is the
  // 121st passage of this document.
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByRole("button", { name: /Show more/ }).click();
  }
  await expect(page.getByText("chunk 120", { exact: false }).first()).toBeVisible();
  const link = page.getByRole("link", { name: "View source · Page 42" }).first();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", `${source.source_url}#page=42`);

  // A document without a source explains the limitation instead of inventing one.
  const unavailable = documents.find((document: any) => !document.source_url && !document.original);
  await page.goto(`./#/documents/${unavailable.id}`);
  await expect(page.getByText(/Original not available in this edition/).first()).toBeVisible();

  // Research briefs expose the same source action on their citations.
  await page.goto("./#/research");
  await page.locator("textarea").fill("What are Ireland's digital and artificial intelligence ambitions?");
  await page.getByRole("button", { name: "Run extractive research" }).click();
  await expect(
    page.getByText(/View source|Open original publication|Original not available/).first(),
  ).toBeVisible();
});
