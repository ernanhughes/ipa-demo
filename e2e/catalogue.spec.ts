import { expect, test } from "@playwright/test";

const RECORD = {
  source: "ipa_catalogue",
  source_label: "IPA Library catalogue",
  biblionumber: "49640",
  title:
    "Design for public value: Guidelines for designing better public services through policy, delivery and digital transformation",
  authors: ["Ireland. Department of Public Expenditure, Infrastructure, Public Service Reform and Digitalisation"],
  publisher: "Dublin: Department of Public Expenditure",
  publication_year: 2026,
  publication_details: "Dublin: Department of Public Expenditure, 2026",
  series: [],
  subjects: ["public sector reform", "public service delivery", "digital public services"],
  record_url: "https://search.ipa.ie/bib/49640",
  availability_summary: "1 of 1 listed item(s) available at IPA Library",
  available: true,
  has_online_resources: true,
  online_resources: [
    {
      label: "Click here to access online",
      url: "https://assets.gov.ie/static/documents/4e22c735/Design_for_Public_Value_Guidelines.pdf",
      kind: "direct_document",
      direct_download: true,
      requires_login: false,
    },
  ],
};

const SEARCH_RESPONSE = {
  source: "ipa_catalogue",
  source_label: "IPA Library catalogue",
  catalog: "IPA Library public catalogue (search.ipa.ie, Koha)",
  query: "public sector reform",
  offset: 0,
  limit: 10,
  page: 1,
  total: 1,
  has_more: false,
  next_offset: null,
  query_url: "https://search.ipa.ie/cgi-bin/koha/opac-search.pl?idx=kw&q=public+sector+reform",
  results: [RECORD],
  note: "Results are live bibliographic metadata from the public IPA Library catalogue. Catalogue metadata is not full-text evidence.",
};

async function installCatalogueRoutes(page) {
  const calls: string[] = [];
  await page.route("**/api/v1/catalogue/search**", async (route) => {
    calls.push(route.request().url());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SEARCH_RESPONSE) });
  });
  await page.route("**/api/v1/catalogue/records/49640/availability", async (route) => {
    calls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        biblionumber: "49640",
        record_url: "https://search.ipa.ie/bib/49640",
        title: RECORD.title,
        summary: "1 of 1 listed item(s) available at IPA Library",
        status: "available",
        available: true,
        total_items: 1,
        available_items: 1,
        items: [
          {
            item_type: "Ebook",
            current_library: "IPA Library",
            shelving_location: "EBOOK-OA",
            call_number: "EBOOK-0A",
            copy_number: "",
            status: "Available",
            due_date: "",
            available: true,
          },
        ],
        online_resource_count: 1,
        note: "Physical holdings availability is separate from electronic resource access.",
      }),
    });
  });
  await page.route("**/api/v1/catalogue/records/49640/document**", async (route) => {
    calls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        source: "ipa_catalogue",
        biblionumber: "49640",
        record_url: "https://search.ipa.ie/bib/49640",
        title: RECORD.title,
        resource_url: RECORD.online_resources[0].url,
        final_url: RECORD.online_resources[0].url,
        filename: "Design_for_Public_Value_Guidelines.pdf",
        content_type: "application/pdf",
        size_bytes: 8787072,
        sha256: "d".repeat(64),
        retrieved_at: "2026-12-19T00:00:00Z",
        chunk_count: 127,
        text_characters: 101311,
        text_preview: "Design for public value guidelines for public services.",
        resources_inspected: [],
        status: "accessible",
      }),
    });
  });
  await page.route("**/api/v1/catalogue/ask", async (route) => {
    calls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "answered",
        question: "Find publications in the IPA Library about public sector reform in Ireland.",
        answer:
          "The live public catalogue contains the Design for public value guidelines and related public sector reform publications.",
        references: [
          {
            biblionumber: "49640",
            title: RECORD.title,
            record_url: RECORD.record_url,
            evidence_type: "full_text_excerpt",
            quote: "Design for public value guidelines for public services.",
            page_number: 1,
            resource_url: RECORD.online_resources[0].url,
          },
        ],
        invalid_references: [],
        records: [RECORD],
        full_texts: [
          {
            biblionumber: "49640",
            title: RECORD.title,
            chunk_count: 127,
            resource_url: RECORD.online_resources[0].url,
          },
        ],
        execution_trace: [
          { step: 1, kind: "model", title: "Generate catalogue queries", status: "ok", duration_ms: 12 },
          {
            step: 2,
            kind: "tool",
            title: "Search IPA catalogue",
            status: "ok",
            summary: "10 catalogue result(s); 108 total",
            url: "https://search.ipa.ie/cgi-bin/koha/opac-search.pl?idx=kw&q=public+sector+reform",
            duration_ms: 1200,
          },
          { step: 3, kind: "model", title: "Select relevant catalogue records", status: "ok", duration_ms: 10 },
          { step: 4, kind: "tool", title: "Extract bibliographic record", status: "ok", summary: "Record 49640", url: "https://search.ipa.ie/bib/49640" },
          { step: 5, kind: "tool", title: "Check publication availability", status: "ok", summary: "1 of 1 available" },
          { step: 6, kind: "inspection", title: "Inspect document links", status: "ok", summary: "1 direct document link" },
          { step: 7, kind: "tool", title: "Identify accessible full text", status: "ok", summary: "127 passages" },
          { step: 8, kind: "model", title: "Draft catalogue-grounded answer", status: "ok", duration_ms: 20 },
        ],
        limitations: [
          "Catalogue records are bibliographic metadata, not full-text evidence.",
          "Full-text references are validated against excerpts returned by ipa_get_document.",
        ],
        model: "local-model",
        latency_ms: 4200,
      }),
    });
  });
  return calls;
}

test("IPA Catalogue search works without AI and exposes publication actions and source labels", async ({ page }) => {
  const calls = await installCatalogueRoutes(page);
  await page.goto("./#/catalogue");
  await expect(page.getByRole("heading", { name: "IPA Catalogue Integration" })).toBeVisible();
  for (const label of ["Search IPA Library", "Search Digital Repository", "Search Both", "Ask AI"]) {
    await expect(page.getByRole("tab", { name: label })).toBeVisible();
  }
  await page.getByLabel("Search query").fill("public sector reform");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(RECORD.title)).toBeVisible();
  await expect(page.getByText("IPA Library catalogue").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "View original catalogue record ↗" })).toHaveAttribute(
    "href",
    "https://search.ipa.ie/bib/49640",
  );
  await page.getByRole("button", { name: "Check availability" }).click();
  await expect(page.getByText(/Availability — 1 of 1 listed item/)).toBeVisible();
  await expect(page.getByText("EBOOK-0A")).toBeVisible();
  await page.getByRole("button", { name: "Retrieve accessible document" }).click();
  await expect(page.getByText(/Publicly accessible document: Design_for_Public_Value_Guidelines.pdf/)).toBeVisible();
  await page.getByRole("button", { name: "Add reference to workspace" }).click();
  await expect(page.getByRole("status")).toContainText("saved in this browser's workspace");
  await page.getByRole("link", { name: /Saved catalogue items \(1\)/ }).click();
  await expect(page.getByRole("heading", { name: "Research workspace" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saved catalogue items" })).toBeVisible();
  await expect(page.getByText(RECORD.title)).toBeVisible();
  expect(calls.some((url) => url.includes("/catalogue/search"))).toBe(true);
  expect(calls.some((url) => url.includes("/availability"))).toBe(true);
  expect(calls.some((url) => url.includes("/document"))).toBe(true);
});

test("Search Both combines live IPA catalogue and Digital Repository results with distinct source labels", async ({ page }) => {
  await installCatalogueRoutes(page);
  await page.goto("./#/catalogue");
  await page.getByRole("tab", { name: "Search Both" }).click();
  await page.getByLabel("Search query").fill("open data");
  await page.route("**/api/v1/catalogue/search**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SEARCH_RESPONSE) });
  });
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: /IPA Library catalogue/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Digital Repository/ })).toBeVisible();
  await expect(page.getByText("Live public catalogue")).toBeVisible();
  await expect(page.getByText("This repository")).toBeVisible();
  // The local repository search is deterministic and requires no backend AI.
  await expect(page.getByText(/deterministic keyword search/)).toBeVisible();
});

test("Ask AI displays the genuine tool trace and verified references", async ({ page }) => {
  await installCatalogueRoutes(page);
  await page.goto("./#/catalogue");
  await page.getByRole("tab", { name: "Ask AI" }).click();
  await page.getByRole("button", { name: "Ask the IPA Research Assistant" }).click();
  await expect(page.getByText(/The live public catalogue contains the Design for public value guidelines/)).toBeVisible();
  await expect(page.getByText("Full-text excerpt")).toBeVisible();
  await expect(page.getByRole("link", { name: RECORD.title })).toHaveAttribute("href", RECORD.record_url);
  await expect(page.getByRole("heading", { name: "Execution trace — actual catalogue interaction" })).toBeVisible();
  for (const title of [
    "Generate catalogue queries",
    "Search IPA catalogue",
    "Extract bibliographic record",
    "Check publication availability",
    "Inspect document links",
    "Identify accessible full text",
    "Draft catalogue-grounded answer",
  ]) {
    await expect(page.getByText(title).first()).toBeVisible();
  }
});

test("when the catalogue bridge is unavailable the Demo explains it and offers the public catalogue", async ({ page }) => {
  await page.goto("./#/catalogue");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(/catalogue bridge is not available|bridge is not configured/i);
  await expect(page.getByRole("alert").getByRole("link", { name: /Open the public IPA Library catalogue/ })).toHaveAttribute(
    "href",
    "https://search.ipa.ie/cgi-bin/koha/opac-search.pl",
  );
});

test("Catalogue Help Centre explains setup, modes, privacy and limitations", async ({ page }) => {
  await page.goto("./#/help");
  await expect(page.getByRole("heading", { name: "Help Centre" })).toBeVisible();
  await page.getByRole("link", { name: "IPA Catalogue Integration" }).click();
  await expect(page).toHaveURL(/#\/help\/catalogue$/);
  await expect(page.getByRole("heading", { name: "IPA Catalogue Integration", level: 1 })).toBeVisible();
  for (const name of [/Search modes/, /Publication actions/, /Standalone Demo limitation/, /Limitations and future API/]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
});
