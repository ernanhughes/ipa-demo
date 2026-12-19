import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Genuine browser qualification (no API mocking).
 *
 * Records what the real qualification browser reports and, if a model is
 * already available, exercises the actual inference path and citation checks.
 * When the browser requires a model download, the test does not start a large
 * unattended download; it records that limitation precisely.
 */

const WORKSPACE_RAW = fs.readFileSync(
  "research/ipa-workspace-research-upgraded.json",
  "utf8",
);

async function seedWorkspace(page: Page) {
  await page.addInitScript(
    (data) => {
      if (!localStorage.getItem(data.key)) {
        localStorage.setItem(data.key, data.raw);
      }
    },
    { key: "ipa.demo.workspace.v1", raw: WORKSPACE_RAW },
  );
}

test("browser-managed AI: observe the real availability state and exercise inference only when available", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  await seedWorkspace(page);
  await page.goto("./#/assistant");
  await expect(
    page.getByRole("heading", { name: "IPA Research Assistant" }),
  ).toBeVisible();

  const apiInfo = await page.evaluate(async () => {
    const w = window as unknown as {
      LanguageModel?: { availability?: (options?: unknown) => Promise<string> };
      ai?: { languageModel?: { availability?: (options?: unknown) => Promise<string> } };
    };
    const api = w.LanguageModel ?? w.ai?.languageModel;
    if (!api?.availability) {
      return {
        exposed: typeof api,
        availability: null,
        error: "availability API not exposed",
        userAgent: navigator.userAgent,
      };
    }
    try {
      const availability = await api.availability({
        expectedInputs: [{ type: "text", languages: ["en"] }],
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      });
      return {
        exposed: typeof api,
        availability,
        error: null,
        userAgent: navigator.userAgent,
      };
    } catch (error) {
      return {
        exposed: typeof api,
        availability: null,
        error: String(error),
        userAgent: navigator.userAgent,
      };
    }
  });

  await expect
    .poll(async () => (await page.locator(".ai-indicator").innerText()).trim(), {
      timeout: 30_000,
    })
    .toMatch(/^(AI available|AI setup required|AI unavailable)$/);
  const statusText = (await page.locator(".ai-indicator").innerText()).trim();
  const heading = await page.locator(".ai-panel h2").first().textContent();
  const enableButton = page.getByRole("button", { name: "Enable AI Assistant" });
  const questionBox = page.getByRole("textbox", { name: "Ask a question" });
  const alternatives = await page
    .locator("aside a")
    .allInnerTexts();

  const record: Record<string, unknown> = {
    recordedAt: new Date().toISOString(),
    browserVersion: browser.version(),
    apiInfo,
    uiStatus: statusText,
    heading: heading?.trim() ?? null,
    enableButtonVisible: await enableButton.isVisible(),
    questionFormVisible: await questionBox.isVisible(),
    alternatives,
    outcome: "unknown",
    detail: {},
  };

  if (statusText === "AI setup required") {
    record.outcome = "activation_required_no_download_initiated";
    record.detail = {
      message:
        "The browser reports that built-in AI requires a model download. Qualification did not start a large unattended download.",
      explanation:
        "The one-click Enable AI Assistant activation path is exercised with simulated API states in assistant.spec.ts.",
    };
    await expect(enableButton).toBeVisible();
    await expect(questionBox).toHaveCount(0);
    await expect(page.getByText("Your questions stay on this device.")).toBeVisible();
  } else if (statusText === "AI unavailable") {
    record.outcome = "unavailable_in_qualification_browser";
    record.detail = {
      message: apiInfo.exposed === "undefined"
        ? "The browser does not expose the Prompt API."
        : "The browser exposes the API but reports no usable on-device model on this device.",
      apiAvailability: apiInfo.availability,
    };
    await expect(
      page.getByRole("heading", { name: "Continue with your research tools" }),
    ).toBeVisible();
    await expect(questionBox).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Search by keyword or meaning" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Share research from Workspace" }),
    ).toBeVisible();
  } else if (statusText === "AI available") {
    await expect(questionBox).toBeVisible();
    await questionBox.fill("Which actions address children directly?");
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    await page
      .locator(".ai-turn, .ai-issue")
      .first()
      .waitFor({ state: "visible", timeout: 180_000 });

    const turn = page.locator(".ai-turn");
    const issue = page.locator(".ai-issue");
    if (await turn.count()) {
      const answerText = (await turn.first().innerText()).slice(0, 3000);
      const citation = turn.first().locator("details").first();
      let quote = "";
      if (await citation.count()) {
        await citation.locator("summary").click();
        quote = (await citation.locator("blockquote").innerText()).slice(0, 1200);
      }
      record.outcome = "genuine_inference_answer_accepted";
      record.detail = { answerText, citationQuote: quote };
      await expect(turn.first()).toContainText("Evidence and findings");
      await expect(page.locator(".ai-indicator")).toHaveText("AI ready");
    } else if (
      await page
        .getByRole("heading", { name: "This browser isn’t generating answers" })
        .isVisible()
    ) {
      const issueText = (await issue.innerText().catch(() => "")) || "";
      record.outcome = "echo_detected_not_genuine";
      record.detail = { issueText };
      // The echo is never presented as a research answer.
      await expect(turn).toHaveCount(0);
      await expect(page.locator(".ai-indicator")).toHaveText("AI unavailable");
    } else {
      const issueText = (await issue.innerText().catch(() => "")) || "";
      record.outcome = "output_withheld_or_inference_failed";
      record.detail = { issueText };
      await expect(issue).toBeVisible();
      await expect(turn).toHaveCount(0);
      await expect(page.locator(".ai-indicator")).not.toHaveText("AI ready");
    }
  } else {
    record.outcome = "preparing_or_other_state";
    record.detail = { statusText };
  }

  fs.mkdirSync(path.join("evaluation", "results"), { recursive: true });
  fs.writeFileSync(
    path.join("evaluation", "results", "ai-ux-01-genuine-browser.json"),
    JSON.stringify(record, null, 2),
  );
  await page.screenshot({
    path: path.join("evaluation", "results", "ai-ux-01-genuine-browser.png"),
    fullPage: true,
  });
  console.log(JSON.stringify(record, null, 2).slice(0, 4000));
});
