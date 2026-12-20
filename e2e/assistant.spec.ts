import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * Product experience qualification for the IPA Research Assistant.
 *
 * These tests simulate the four browser Prompt API availability states and
 * failure paths through a controlled `LanguageModel` implementation. They
 * verify the application's behaviour and copy. They are not evidence of genuine
 * model inference; genuine browser qualification lives in
 * `browser-ai-real.spec.ts`.
 */

const WORKSPACE_RAW = fs.readFileSync(
  "research/ipa-workspace-research-upgraded.json",
  "utf8",
);
const WORKSPACE = JSON.parse(WORKSPACE_RAW);
const WORKSPACE_ENTRIES = Array.isArray(WORKSPACE)
  ? WORKSPACE
  : WORKSPACE.entries;
const LAST_EVIDENCE_ID =
  WORKSPACE_ENTRIES[3].research.evidence[
    WORKSPACE_ENTRIES[3].research.evidence.length - 1
  ].id;

type MockAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "throw";

type MockCreateMode =
  | "ok"
  | "reject"
  | "rejectOnce"
  | "manual"
  | "no-inference";

type MockResponseMode =
  | "valid"
  | "invalid-quote"
  | "invalid-id"
  | "echo"
  | "echo-prompt"
  | "proposals-only"
  | "empty"
  | "throw";

interface MockAIConfig {
  availability?: MockAvailability;
  streaming?: boolean;
  createMode?: MockCreateMode;
  errorName?: string;
  errorMessage?: string;
  responseMode?: MockResponseMode;
  responseModes?: MockResponseMode[];
}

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

async function installMockAI(page: Page, config: MockAIConfig = {}) {
  await page.addInitScript((mockConfig: MockAIConfig) => {
    const w = window as unknown as Record<string, unknown>;
    const state = {
      availabilityCalls: [] as unknown[],
      createCalls: [] as Record<string, unknown>[],
      prompts: [] as string[],
      destroyed: 0,
      createCount: 0,
      responseMode: mockConfig.responseMode || "valid",
      responseModes: [...(mockConfig.responseModes || [])],
      listeners: [] as ((event: { loaded: number }) => void)[],
      manualResolve: null as null | (() => void),
      manualReject: null as null | ((error: unknown) => void),
      emitProgress(loaded: number) {
        for (const listener of state.listeners) listener({ loaded });
      },
      resolveCreate() {
        state.manualResolve?.();
      },
      rejectCreate() {
        state.manualReject?.(new DOMException("create failed", "Error"));
      },
    };
    w.__aiMock = state;

    function responseFor(input: string): string {
      const mode = state.responseModes.length
        ? state.responseModes.shift()!
        : state.responseMode;
      if (mode === "throw") {
        throw new DOMException("model unavailable", "NotSupportedError");
      }
      if (mode === "echo") {
        return (
          "On-device model is not available in Chromium, this API is just echoing back the input:\n" +
          input
        );
      }
      if (mode === "echo-prompt") return input;
      if (mode === "empty") {
        return JSON.stringify({ findings: [], proposals: [] });
      }
      if (mode === "proposals-only") {
        return JSON.stringify({
          findings: [],
          proposals: ["Consider collecting implementation records."],
        });
      }
      const parsed = JSON.parse(input);
      const evidence = parsed.sources?.evidence?.[0];
      if (mode === "invalid-quote") {
        return JSON.stringify({
          findings: [
            {
              text: "A fabricated finding.",
              id: evidence.id,
              quote: "This sentence is not in the supplied excerpt.",
            },
          ],
          proposals: [],
        });
      }
      if (mode === "invalid-id") {
        return JSON.stringify({
          findings: [
            {
              text: "A finding with a wrong identifier.",
              id: "UNKNOWN-1",
              quote: evidence.quote.slice(0, 50),
            },
          ],
          proposals: [],
        });
      }
      return JSON.stringify({
        findings: evidence
          ? [
              {
                text: "The evidence records a specific commitment.",
                id: evidence.id,
                quote: evidence.quote.slice(0, 60),
              },
            ]
          : [],
        proposals: ["Implementation evidence would strengthen this assessment."],
      });
    }

    function makeSession() {
      const session: Record<string, unknown> = {
        destroy() {
          state.destroyed += 1;
        },
      };
      const prompt = async (input: string) => {
        state.prompts.push(input);
        return responseFor(input);
      };
      if (mockConfig.streaming !== false) {
        session.promptStreaming = (input: string) => {
          state.prompts.push(input);
          const text = responseFor(input);
          const middle = Math.ceil(text.length / 2);
          const chunks = [text.slice(0, middle), text.slice(middle)];
          let index = 0;
          return {
            getReader() {
              return {
                async read() {
                  if (index < chunks.length) {
                    return { done: false, value: chunks[index++] };
                  }
                  return { done: true, value: undefined };
                },
              };
            },
          };
        };
      }
      session.prompt = prompt;
      return session;
    }

    const api = {
      async availability(options: unknown) {
        state.availabilityCalls.push(options ?? null);
        if (mockConfig.availability === "throw") {
          throw new Error("availability blocked");
        }
        return mockConfig.availability || "available";
      },
      async create(options: Record<string, unknown>) {
        state.createCount += 1;
        state.createCalls.push({
          initialPrompts: options?.initialPrompts,
          expectedInputs: options?.expectedInputs,
          expectedOutputs: options?.expectedOutputs,
          hasSignal: Boolean(options?.signal),
          monitor: typeof options?.monitor,
        });
        if (typeof options?.monitor === "function") {
          (options.monitor as (target: EventTarget) => void)({
            addEventListener(type: string, listener: (event: { loaded: number }) => void) {
              if (type === "downloadprogress") state.listeners.push(listener);
            },
          } as unknown as EventTarget);
        }
        const reject = () => {
          throw new DOMException(
            mockConfig.errorMessage || "setup failed",
            mockConfig.errorName || "Error",
          );
        };
        if (mockConfig.createMode === "reject") reject();
        if (mockConfig.createMode === "rejectOnce" && state.createCount === 1) {
          reject();
        }
        if (mockConfig.createMode === "manual") {
          await new Promise<void>((resolve, rejectPromise) => {
            state.manualResolve = resolve;
            state.manualReject = rejectPromise;
            const signal = options?.signal as AbortSignal | undefined;
            signal?.addEventListener("abort", () =>
              rejectPromise(new DOMException("aborted", "AbortError")),
            );
          });
        }
        if (mockConfig.createMode === "no-inference") {
          return { destroy() {} };
        }
        return makeSession();
      },
    };
    Object.defineProperty(w, "LanguageModel", {
      value: api,
      configurable: true,
      writable: true,
    });
  }, config);
}

async function openAssistant(page: Page) {
  await page.goto("./#/assistant");
  await expect(
    page.getByRole("heading", { name: "IPA Research Assistant" }),
  ).toBeVisible();
}

test.describe("IPA Research Assistant - simulated browser API states", () => {
  test("automatically detects support, initialises an available model and answers from workspace evidence", async ({
    page,
  }) => {
    await installMockAI(page, { availability: "available", responseMode: "valid" });
    await seedWorkspace(page);
    await openAssistant(page);

    await expect(page.getByRole("status")).toContainText("AI available");
    await expect(page.locator(".ai-indicator")).toHaveText("AI available");
    const mock = await page.evaluate(() => (window as any).__aiMock);
    expect(mock.createCalls).toHaveLength(1);
    expect(mock.createCalls[0].initialPrompts[0].role).toBe("system");
    expect(mock.createCalls[0].initialPrompts[0].content).toContain(
      "only the supplied excerpts",
    );
    expect(mock.createCalls[0].expectedInputs).toEqual([
      { type: "text", languages: ["en"] },
    ]);
    expect(mock.createCalls[0].expectedOutputs).toEqual([
      { type: "text", languages: ["en"] },
    ]);
    expect(mock.createCalls[0].hasSignal).toBe(true);
    expect(mock.createCalls[0].monitor).toBe("function");

    // Product interface: diagnostics stay behind the advanced section.
    await expect(
      page.getByRole("button", { name: "Check capability" }),
    ).toBeHidden();
    await expect(page.getByText("8 of 8 verified excerpts selected")).toBeVisible();

    const box = page.getByRole("textbox", { name: "Ask a question" });
    await box.fill("Which actions address children directly?");
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    const log = page.getByRole("log", { name: "Conversation" });
    await expect(
      log.getByRole("heading", { name: "Which actions address children directly?" }),
    ).toBeVisible();
    await expect(
      log.getByRole("heading", { name: "Evidence and findings" }),
    ).toBeVisible();
    await expect(
      log.getByText("The evidence records a specific commitment."),
    ).toBeVisible();
    await expect(
      log.getByRole("heading", { name: "Interpretations and proposals" }),
    ).toBeVisible();
    await expect(
      log.getByText("Suggestions from the assistant, not findings from the evidence."),
    ).toBeVisible();
    const citation = log.locator("details").first();
    await citation.locator("summary").click();
    await expect(citation.locator("blockquote")).not.toBeEmpty();

    await expect(page.locator(".ai-indicator")).toHaveText("AI ready");
    const after = await page.evaluate(() => (window as any).__aiMock);
    expect(after.prompts).toHaveLength(1);
    const prompt = JSON.parse(after.prompts[0]);
    expect(prompt.question).toBe("Which actions address children directly?");
    expect(prompt.sources.evidence).toHaveLength(8);
    expect(prompt.sources.objective.toLowerCase()).toContain("children");
  });

  test("download-required activation waits for Enable AI Assistant and reports genuine progress", async ({
    page,
  }) => {
    await installMockAI(page, {
      availability: "downloadable",
      createMode: "manual",
    });
    await seedWorkspace(page);
    await openAssistant(page);

    await expect(page.getByRole("status")).toContainText("AI setup required");
    await expect(page.locator(".ai-indicator")).toHaveText("AI setup required");
    await expect(
      page.getByRole("heading", { name: "Enable your personal research assistant" }),
    ).toBeVisible();
    await expect(page.getByText("Your questions stay on this device.")).toBeVisible();
    await expect(
      page.getByText("No paid inference or API key required."),
    ).toBeVisible();
    let mock = await page.evaluate(() => (window as any).__aiMock);
    expect(mock.createCount).toBe(0);

    await page.getByRole("button", { name: "Enable AI Assistant" }).click();
    await expect(
      page.getByText(/Your browser is downloading the files it needs/i),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel setup" })).toBeVisible();
    mock = await page.evaluate(() => (window as any).__aiMock);
    expect(mock.createCount).toBe(1);
    expect(mock.createCalls[0].monitor).toBe("function");

    const progress = page.getByRole("progressbar", { name: "Download progress" });
    await expect(progress).toBeVisible();
    expect(await progress.getAttribute("value")).toBeNull();
    await expect(page.locator(".ai-panel")).not.toContainText("%");

    await page.evaluate(() => (window as any).__aiMock.emitProgress(0.35));
    await expect(progress).toHaveAttribute("value", "0.35");
    await expect(page.locator(".ai-panel")).toContainText("35%");
    await page.evaluate(() => (window as any).__aiMock.emitProgress(0.8));
    await expect(page.getByRole("progressbar", { name: "Download progress" })).toHaveAttribute(
      "value",
      "0.8",
    );
    await expect(page.locator(".ai-panel")).toContainText("80%");
    await page.evaluate(() => (window as any).__aiMock.emitProgress(1));
    await expect(
      page.getByText("Your browser is preparing the assistant. This may take a moment."),
    ).toBeVisible();
    await page.evaluate(() => (window as any).__aiMock.resolveCreate());
    await expect(page.getByRole("status")).toContainText("AI available");
    await expect(page.getByRole("textbox", { name: "Ask a question" })).toBeVisible();
  });

  test("an in-progress browser download is monitored and reports preparing status", async ({
    page,
  }) => {
    await installMockAI(page, {
      availability: "downloading",
      createMode: "manual",
    });
    await seedWorkspace(page);
    await openAssistant(page);

    await expect(page.getByRole("status")).toContainText("Preparing AI");
    await expect(
      page.getByText(/Your browser is downloading the files it needs/i),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => (window as any).__aiMock.createCount as number),
      )
      .toBe(1);
    await page.evaluate(() => (window as any).__aiMock.emitProgress(0.5));
    await expect(page.locator(".ai-panel")).toContainText("50%");
    await page.evaluate(() => (window as any).__aiMock.resolveCreate());
    await expect(page.getByRole("status")).toContainText("AI available");
  });

  test("unsupported browsers explain the limitation and offer alternatives", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      delete w.LanguageModel;
      delete w.ai;
    });
    await seedWorkspace(page);
    await openAssistant(page);

    await expect(page.locator(".ai-indicator")).toHaveText("AI unavailable");
    await expect(page.getByRole("status")).toContainText("AI unavailable");
    await expect(
      page.getByRole("heading", { name: "Continue with your research tools" }),
    ).toBeVisible();
    await expect(
      page.getByText(/This browser doesn’t offer built-in AI assistance/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Enable AI Assistant" }),
    ).toHaveCount(0);
    const alternatives = page.getByRole("complementary", {
      name: "Other ways to research",
    });
    await expect(
      alternatives.getByRole("link", { name: "Search by keyword or meaning" }),
    ).toBeVisible();
    await expect(
      alternatives.getByRole("link", { name: "Create a cited brief" }),
    ).toBeVisible();
    await expect(
      alternatives.getByRole("link", { name: "Research Projects" }),
    ).toBeVisible();
    await expect(
      alternatives.getByRole("link", { name: "Share research from Workspace" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Troubleshoot setup" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create session (explicit)" }),
    ).toBeHidden();
  });

  test("a browser reporting an unavailable model offers alternatives", async ({
    page,
  }) => {
    await installMockAI(page, { availability: "unavailable" });
    await seedWorkspace(page);
    await openAssistant(page);

    await expect(page.locator(".ai-indicator")).toHaveText("AI unavailable");
    await expect(
      page.getByText(/Built-in AI is unavailable on this device/),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Continue with your research tools" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Enable AI Assistant" }),
    ).toHaveCount(0);
  });

  test("download failure shows actionable recovery and can be retried", async ({
    page,
  }) => {
    await installMockAI(page, {
      availability: "downloadable",
      createMode: "rejectOnce",
      errorMessage: "Network unavailable",
    });
    await seedWorkspace(page);
    await openAssistant(page);

    await page.getByRole("button", { name: "Enable AI Assistant" }).click();
    await expect(page.locator(".ai-indicator")).toHaveText("AI unavailable");
    await expect(
      page.getByRole("heading", { name: "We couldn’t start the assistant" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("Setup didn’t finish");
    await expect(page.getByRole("link", { name: "Troubleshoot setup" })).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("status")).toContainText("AI available");
    await expect(page.getByRole("textbox", { name: "Ask a question" })).toBeVisible();
    const mock = await page.evaluate(() => (window as any).__aiMock);
    expect(mock.createCount).toBe(2);
  });

  test("permission refusal returns to activation with a help link", async ({
    page,
  }) => {
    await installMockAI(page, {
      availability: "downloadable",
      createMode: "rejectOnce",
      errorName: "NotAllowedError",
    });
    await seedWorkspace(page);
    await openAssistant(page);

    await page.getByRole("button", { name: "Enable AI Assistant" }).click();
    await expect(page.getByRole("status")).toContainText("AI setup required");
    await expect(page.getByRole("alert")).toContainText("needs permission");
    await expect(page.getByRole("link", { name: "Troubleshoot setup" })).toBeVisible();
    await page.getByRole("button", { name: "Enable AI Assistant" }).click();
    await expect(page.getByRole("status")).toContainText("AI available");
  });

  test("available-model initialisation failure offers recovery", async ({ page }) => {
    await installMockAI(page, {
      availability: "available",
      createMode: "rejectOnce",
    });
    await seedWorkspace(page);
    await openAssistant(page);

    await expect(page.locator(".ai-indicator")).toHaveText("AI unavailable");
    await expect(page.getByRole("alert")).toContainText("Setup didn’t finish");
    await expect(page.getByRole("link", { name: "Troubleshoot setup" })).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("status")).toContainText("AI available");
    await expect(page.getByRole("textbox", { name: "Ask a question" })).toBeVisible();
  });

  test("the assistant recovers when the model stops responding after setup", async ({
    page,
  }) => {
    await installMockAI(page, { availability: "available", responseMode: "throw" });
    await seedWorkspace(page);
    await openAssistant(page);

    const box = page.getByRole("textbox", { name: "Ask a question" });
    await box.fill("Which actions address children directly?");
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    await expect(page.locator(".ai-indicator")).toHaveText("AI unavailable");
    await expect(page.getByRole("alert")).toContainText("stopped responding");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

    await page.evaluate(() => {
      (window as any).__aiMock.responseMode = "valid";
    });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("status")).toContainText("AI available");
    await page.getByRole("textbox", { name: "Ask a question" }).fill(
      "Which actions address children directly?",
    );
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    await expect(page.getByRole("log", { name: "Conversation" })).toContainText(
      "The evidence records a specific commitment.",
    );
  });

  test("echo output is detected and never presented as an answer", async ({ page }) => {
    await installMockAI(page, { availability: "available", responseMode: "echo" });
    await seedWorkspace(page);
    await openAssistant(page);

    await page.getByRole("textbox", { name: "Ask a question" }).fill(
      "Which actions address children directly?",
    );
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    await expect(page.locator(".ai-indicator")).toHaveText("AI unavailable");
    await expect(
      page.getByRole("heading", { name: "This browser isn’t generating answers" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("repeats the question");
    await expect(
      page.getByRole("log", { name: "Conversation" }).getByText("The evidence records"),
    ).toHaveCount(0);
    await expect(page.getByText("echoing back the input")).toHaveCount(0);
    await page.getByText("Advanced Diagnostics").click();
    await expect(page.locator(".ai-diagnostics")).toContainText(
      "Echo detected · no inference observed",
    );
  });

  test("responses with unchecked citations are withheld and valid ones are accepted", async ({
    page,
  }) => {
    await installMockAI(page, {
      availability: "available",
      responseModes: ["invalid-quote", "invalid-id", "valid"],
    });
    await seedWorkspace(page);
    await openAssistant(page);

    const box = page.getByRole("textbox", { name: "Ask a question" });
    const ask = page.getByRole("button", { name: "Ask a question", exact: true });
    await box.fill("Which actions address children directly?");
    await ask.click();
    await expect(page.getByRole("alert")).toContainText(
      "couldn’t check the references",
    );
    await expect(
      page.getByRole("log", { name: "Conversation" }),
    ).not.toContainText("A fabricated finding.");

    await box.fill("Which actions address children directly?");
    await ask.click();
    await expect(
      page.getByRole("log", { name: "Conversation" }),
    ).not.toContainText("wrong identifier");

    await box.fill("Which actions address children directly?");
    await ask.click();
    await expect(page.getByRole("log", { name: "Conversation" })).toContainText(
      "The evidence records a specific commitment.",
    );
    await expect(page.locator(".ai-indicator")).toHaveText("AI ready");
  });

  test("research context uses only selected excerpts and never modifies the workspace", async ({
    page,
  }) => {
    await installMockAI(page, { availability: "available", responseMode: "valid" });
    await seedWorkspace(page);
    await openAssistant(page);
    await expect(page.getByRole("textbox", { name: "Ask a question" })).toBeVisible();

    const before = await page.evaluate(() =>
      localStorage.getItem("ipa.demo.workspace.v1"),
    );
    await page.getByText("8 of 8 verified excerpts selected").click();
    await expect(
      page.locator(".ai-evidence input[type=checkbox]:checked"),
    ).toHaveCount(8);
    await page.locator(".ai-evidence details").last().locator("summary").click();
    await page
      .locator(".ai-evidence details")
      .last()
      .locator("input[type=checkbox]")
      .uncheck();
    await expect(page.getByText("7 of 8 verified excerpts selected")).toBeVisible();

    await page.getByRole("textbox", { name: "Ask a question" }).fill(
      "Which actions address children directly?",
    );
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    await expect(page.getByRole("log", { name: "Conversation" })).toContainText(
      "The evidence records a specific commitment.",
    );
    const mock = await page.evaluate(() => (window as any).__aiMock);
    const prompt = JSON.parse(mock.prompts[0]);
    expect(prompt.sources.evidence).toHaveLength(7);
    expect(
      prompt.sources.evidence.map((item: { id: string }) => item.id),
    ).not.toContain(LAST_EVIDENCE_ID);
    expect(
      prompt.sources.evidence.every(
        (item: { id: string; title: string; quote: string }) =>
          item.id && item.title && item.quote,
      ),
    ).toBe(true);
    const after = await page.evaluate(() =>
      localStorage.getItem("ipa.demo.workspace.v1"),
    );
    expect(after).toBe(before);
  });

  test("conversation stays private and external AI handoff is explicit", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await installMockAI(page, { availability: "available", responseMode: "valid" });
    await seedWorkspace(page);
    const requests: string[] = [];
    page.on("request", (request) => {
      requests.push(
        `${request.method()} ${request.url()} ${request.postData() ?? ""}`,
      );
    });
    await openAssistant(page);

    const secret = "Which actions address children directly? PRIVATE-TOKEN-4242";
    await page.getByRole("textbox", { name: "Ask a question" }).fill(secret);
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    await expect(page.getByRole("log", { name: "Conversation" })).toContainText(
      "The evidence records a specific commitment.",
    );
    expect(requests.some((entry) => entry.includes("PRIVATE-TOKEN-4242"))).toBe(
      false,
    );
    expect(requests.every((entry) => entry.includes("127.0.0.1:5299"))).toBe(true);

    await page.getByText("Advanced Diagnostics").click();
    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download troubleshooting report" })
      .click();
    const download = await downloadPromise;
    const reportRaw = fs.readFileSync(await download.path(), "utf8");
    expect(reportRaw).not.toContain("PRIVATE-TOKEN-4242");
    expect(reportRaw).not.toContain("Which actions address children directly?");
    const report = JSON.parse(reportRaw);
    expect(report.schema).toBe("ipa.browser-execution-trace.v1");
    expect(report.events.length).toBeGreaterThan(0);
    expect(report.capability.state).toBe("available");

    await page.getByRole("link", { name: "Share research from Workspace" }).click();
    await expect(page.getByRole("heading", { name: "Research workspace" })).toBeVisible();
    const children = page.locator(".portable > details").last();
    await children.locator("summary").first().click();
    await children.getByText("Review context").click();
    await expect(children.locator("pre")).toContainText("# Research task");
    const chatGpt = children.getByRole("link", { name: /Open ChatGPT/ });
    await expect(chatGpt).toHaveAttribute("href", "https://chatgpt.com/");
    await expect(chatGpt).toHaveAttribute("target", "_blank");
    await children.getByText("Copy research prompt").click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toContain("# Research task");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).not.toContain("PRIVATE-TOKEN-4242");
    expect(requests.some((entry) => entry.includes("chatgpt.com"))).toBe(false);
  });

  test("help centre explains setup, privacy, troubleshooting and alternatives with screenshots", async ({
    page,
  }) => {
    await installMockAI(page, { availability: "downloadable" });
    await seedWorkspace(page);
    await page.goto("./#/help");
    await expect(page.getByRole("heading", { name: "Help Centre" })).toBeVisible();
    await page.getByRole("link", { name: "AI Research Assistant" }).click();
    await expect(page).toHaveURL(/#\/help\/assistant$/);
    await expect(
      page.getByRole("heading", { name: "AI Research Assistant", level: 1 }),
    ).toBeVisible();
    for (const name of [
      /What the assistant does/,
      /Choose your evidence/,
      /Enable it on this device/,
      /Ask a question and verify the answer/,
      /Supported browsers and devices/,
      /Privacy and where processing happens/,
      /If the assistant is unavailable/,
      /Keep researching without built-in AI/,
      /Use ChatGPT or another external AI/,
      /Current limitations/,
      /For administrators and developers/,
    ]) {
      await expect(page.getByRole("heading", { name })).toBeVisible();
    }
    await expect(
      page.getByRole("link", { name: "keyword or hybrid search" }),
    ).toBeVisible();
    const images = page.locator("article.guide img");
    await expect(images).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      const image = images.nth(index);
      await expect(image).toHaveJSProperty("complete", true);
      await expect(image.locator("..")).toHaveAttribute("href", (await image.getAttribute("src"))!);
      expect(
        await image.evaluate((element: HTMLImageElement) => element.naturalWidth),
      ).toBeGreaterThan(1500);
    }
    await expect(page.getByText("Open Advanced Diagnostics in the assistant")).toBeHidden();
    await page.getByText("Diagnostics and qualification").click();
    await expect(
      page.getByText("Open Advanced Diagnostics in the assistant"),
    ).toBeVisible();

    await page.goto("./#/assistant");
    await expect(
      page.getByRole("heading", { name: "Enable your personal research assistant" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Setup help" }).click();
    await expect(page).toHaveURL(/#\/help\/assistant$/);
  });

  test("keyboard access and mobile layout work during activation and asking", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installMockAI(page, { availability: "downloadable" });
    await seedWorkspace(page);
    await openAssistant(page);
    await expect(
      page.getByRole("heading", { name: "Enable your personal research assistant" }),
    ).toBeVisible();
    const enable = page.getByRole("button", { name: "Enable AI Assistant" });
    await enable.focus();
    await expect(enable).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toContainText("AI available");

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
    await expect(page.getByLabel("Research brief", { exact: true })).toBeVisible();
    await page.getByText("8 of 8 verified excerpts selected").click();
    await page.locator(".ai-evidence details").last().locator("summary").click();
    const checkbox = page
      .locator(".ai-evidence details")
      .last()
      .locator("input[type=checkbox]");
    await checkbox.focus();
    await expect(checkbox).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByText("7 of 8 verified excerpts selected")).toBeVisible();

    const box = page.getByRole("textbox", { name: "Ask a question" });
    await box.focus();
    await box.fill("Which actions address children directly?");
    const ask = page.getByRole("button", { name: "Ask a question", exact: true });
    await ask.focus();
    await expect(ask).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("log", { name: "Conversation" })).toContainText(
      "The evidence records a specific commitment.",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  });

  test("first-time researcher imports the example workspace and starts the assistant", async ({
    page,
  }) => {
    await installMockAI(page, { availability: "available", responseMode: "valid" });
    await page.goto("./#/workspace");
    await expect(page.getByRole("heading", { name: "Research workspace" })).toBeVisible();
    await expect(page.getByText(/New here\? Download the example/)).toBeVisible();
    const file = page.locator(".portable input[type=file]");
    await file.setInputFiles("research/ipa-workspace-research-upgraded.json");
    await expect(page.getByText(/Import preview · 4 briefs/)).toBeVisible();
    await page.getByText("Import as new workspace").click();
    await expect(page.getByRole("status")).toContainText("Workspace saved");
    const children = page.locator(".portable > details").last();
    await children.locator("summary").first().click();
    await children.getByRole("link", { name: "Ask about this brief" }).click();
    await expect(page).toHaveURL(/#\/assistant\?brief=/);
    await expect(
      page.getByRole("heading", { name: "IPA Research Assistant" }),
    ).toBeVisible();
    await expect(page.getByRole("status")).toContainText("AI available");
    await expect(page.getByText("8 of 8 verified excerpts selected")).toBeVisible();
    await page.getByRole("textbox", { name: "Ask a question" }).fill(
      "Which actions address children directly?",
    );
    await page
      .getByRole("button", { name: "Ask a question", exact: true })
      .click();
    await expect(page.getByRole("log", { name: "Conversation" })).toContainText(
      "The evidence records a specific commitment.",
    );
  });
});

// Regenerate only on request, against a fresh build. The two browser capability
// states are simulated. No synthetic answer is displayed in the guide.
if (process.env.IPA_CAPTURE_GUIDE === "1") {
  test.describe("Guide captures", () => {
    test.use({ viewport: { width: 1220, height: 1450 }, deviceScaleFactor: 2 });
    const output = (name: string) => `public/guide/${name}.png`;
    async function through(page: Page, selector: string, name: string) {
      await page.evaluate(() => document.fonts.ready);
      const end = await page.locator(selector).last().boundingBox();
      if (!end) throw Error("Missing guide content");
      await page.screenshot({
        path: output(name), animations: "disabled", caret: "hide",
        clip: { x: 0, y: 0, width: 1220, height: Math.ceil(end.y + end.height + 12) },
      });
    }
    test("workspace and evidence", async ({ page }) => {
      await installMockAI(page, { availability: "downloadable" });
      await page.goto("./#/workspace");
      await page.locator(".portable input[type=file]").setInputFiles(
        "research/ipa-workspace-research-upgraded.json",
      );
      await expect(page.locator(".portable > details")).toHaveCount(4);
      await through(page, ".portable > details", "workspace");
      await page.getByText("Import as new workspace").click();
      await expect(page.getByRole("status")).toContainText("Workspace saved");
      await page.setViewportSize({ width: 840, height: 1250 });
      const brief = page.locator(".portable > details").last();
      await brief.locator("summary").first().click();
      const quote = brief.locator("article").filter({ hasText: "Researcher annotation" }).first();
      await expect(quote).toContainText("Verified in passage");
      await page.mouse.move(0, 0);
      const box = await quote.boundingBox();
      if (!box) throw Error("Missing verified excerpt");
      await page.screenshot({
        path: output("evidence"),
        clip: { ...box, x: box.x - 16, width: box.width + 32 },
      });
    });
    for (const availability of ["downloadable", "available"] as const) {
      test(availability, async ({ page }) => {
        await installMockAI(page, { availability });
        await seedWorkspace(page);
        await openAssistant(page);
        if (availability === "downloadable") {
          await expect(page.getByRole("button", { name: "Enable AI Assistant" })).toBeVisible();
          await through(page, ".ai-panel", "assistant-setup");
        } else {
          await expect(page.getByText("8 of 8 verified excerpts selected")).toBeVisible();
          await page.getByRole("textbox", { name: "Ask a question" }).fill(
            "Which actions address children directly?",
          );
          await through(page, ".ai-columns", "assistant-ready");
        }
      });
    }
  });
}
