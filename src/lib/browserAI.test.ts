import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BROWSER_AI_MODEL_OPTIONS,
  classifyRuntimeOutput,
  createBrowserAISession,
  detectBrowserAI,
  runBrowserPrompt,
  statusForCapability,
  type BrowserAISession,
} from "./browserAI";

// Retained regression fixture from the Chromium execution (IPA-COMPILED-02).
const CHROMIUM_ECHO =
  "On-device model is not available in Chromium, this API is just echoing back the input:\n" +
  "You are a concise assistant for a document library. Answer only from the user's prompt." +
  "Summarise what this research library does in one sentence.";

function installLanguageModel(api: unknown) {
  const global = window as unknown as {
    LanguageModel?: unknown;
    ai?: unknown;
    __ai?: unknown;
  };
  global.LanguageModel = api;
}

function clearLanguageModel() {
  const global = window as unknown as {
    LanguageModel?: unknown;
    ai?: unknown;
  };
  delete global.LanguageModel;
  delete global.ai;
}

afterEach(() => {
  clearLanguageModel();
});

describe("browser AI capability detection", () => {
  it("reports unsupported when the browser exposes no prompt API", async () => {
    const capability = await detectBrowserAI();
    expect(capability.supported).toBe(false);
    expect(capability.state).toBe("unsupported");
    expect(capability.mechanism).toBe("none");
    expect(statusForCapability(capability)).toBe("AI unavailable");
  });

  it("requires both availability and create", async () => {
    installLanguageModel({ availability: async () => "available" });
    expect((await detectBrowserAI()).state).toBe("unsupported");
  });

  it.each([
    ["available", "available", "AI available"],
    ["downloadable", "downloadable", "AI setup required"],
    ["downloading", "downloading", "Preparing AI"],
    ["unavailable", "unavailable", "AI unavailable"],
  ])(
    "maps browser availability %s to %s",
    async (reported, expectedState, expectedStatus) => {
      const availability = vi.fn(async () => reported);
      installLanguageModel({ availability, create: vi.fn() });
      const capability = await detectBrowserAI();
      expect(capability.supported).toBe(true);
      expect(capability.state).toBe(expectedState);
      expect(capability.rawAvailability).toBe(reported);
      expect(capability.mechanism).toBe("browser_managed_prompt_api");
      expect(availability).toHaveBeenCalledWith(BROWSER_AI_MODEL_OPTIONS);
      expect(statusForCapability(capability)).toBe(expectedStatus);
    },
  );

  it("supports the prefixed ai.languageModel location", async () => {
    const global = window as unknown as { ai?: unknown };
    global.ai = {
      languageModel: {
        availability: async () => "available",
        create: vi.fn(),
      },
    };
    expect((await detectBrowserAI()).state).toBe("available");
  });

  it("maps an availability exception to failed rather than claiming support", async () => {
    installLanguageModel({
      availability: async () => {
        throw new Error("blocked");
      },
      create: vi.fn(),
    });
    const capability = await detectBrowserAI();
    expect(capability.supported).toBe(true);
    expect(capability.state).toBe("failed");
    expect(statusForCapability(capability)).toBe("AI unavailable");
  });
});

describe("browser AI runtime qualification", () => {
  it("rejects the recorded Chromium echo as a stub", () => {
    const result = classifyRuntimeOutput(
      CHROMIUM_ECHO,
      "Summarise what this research library does in one sentence.",
    );
    expect(result.qualification).toBe("stub_or_echo_detected");
    expect(result.reason).toContain("no on-device model");
  });

  it("rejects verbatim prompt repetition even without a known marker", () => {
    const prompt =
      "Summarise the objectives of the open data strategy for the public service";
    const result = classifyRuntimeOutput(prompt, prompt);
    expect(result.qualification).toBe("stub_or_echo_detected");
    expect(result.reason).toContain("repeated verbatim");
  });

  it("rejects an empty output as unavailable, not as generation", () => {
    expect(classifyRuntimeOutput("", "prompt").qualification).toBe(
      "capability_unavailable",
    );
  });

  it("accepts genuinely different text only as unqualified generated output", () => {
    const result = classifyRuntimeOutput(
      "The library stores public documents and answers questions from cited passages.",
      "What does the library do?",
    );
    expect(result.qualification).toBe("generated_output");
    expect(result.reason).toContain("behavioural evaluation is still required");
  });
});

describe("browser AI session lifecycle", () => {
  it("passes language options, monitor, signal and system prompt to create()", async () => {
    const listeners: ((event: { loaded: number }) => void)[] = [];
    const destroy = vi.fn();
    let captured: Record<string, unknown> | undefined;
    installLanguageModel({
      availability: async () => "downloadable",
      create: vi.fn(async (options: Record<string, unknown>) => {
        captured = options;
        (options.monitor as (target: EventTarget) => void)({
          addEventListener: (
            _type: string,
            listener: (event: { loaded: number }) => void,
          ) => listeners.push(listener),
        } as unknown as EventTarget);
        return { prompt: async () => "answer", destroy };
      }),
    });
    const progress = vi.fn();
    const states: string[] = [];
    const controller = new AbortController();
    const session = await createBrowserAISession(
      "System instructions",
      (state) => states.push(state),
      progress,
      controller.signal,
    );
    expect(captured?.expectedInputs).toEqual(
      BROWSER_AI_MODEL_OPTIONS.expectedInputs,
    );
    expect(captured?.expectedOutputs).toEqual(
      BROWSER_AI_MODEL_OPTIONS.expectedOutputs,
    );
    expect(captured?.initialPrompts).toEqual([
      { role: "system", content: "System instructions" },
    ]);
    expect(captured?.signal).toBe(controller.signal);
    expect(captured?.monitor).toBeTypeOf("function");
    listeners[0]({ loaded: 0.25 });
    listeners[0]({ loaded: 1.4 });
    expect(progress).toHaveBeenCalledTimes(1);
    expect(progress).toHaveBeenCalledWith(0.25);
    expect(states).toEqual(["loading", "ready"]);
    expect(session.mechanism).toBe("browser_managed_prompt_api");
    session.destroy();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("rejects a session without an inference method and destroys it", async () => {
    const destroy = vi.fn();
    installLanguageModel({
      availability: async () => "available",
      create: vi.fn(async () => ({ destroy })),
    });
    await expect(createBrowserAISession("System")).rejects.toThrow(
      /did not provide a way/,
    );
    expect(destroy).toHaveBeenCalled();
  });

  it("rejects when the API disappears before creation", async () => {
    await expect(createBrowserAISession("System")).rejects.toThrow(
      /not available/,
    );
  });

  it("handles incremental streaming chunks without duplication", async () => {
    const tokens: string[] = [];
    const states: string[] = [];
    const stream = {
      getReader: () => {
        const chunks = ["Hello ", "world"];
        let index = 0;
        return {
          read: async () =>
            index < chunks.length
              ? { done: false, value: chunks[index++] }
              : { done: true, value: undefined },
        };
      },
    } as unknown as ReadableStream<string>;
    const session: BrowserAISession = {
      session: { promptStreaming: () => stream },
      mechanism: "browser_managed_prompt_api",
      destroy: vi.fn(),
    };
    const output = await runBrowserPrompt(
      session,
      "question",
      (token) => tokens.push(token),
      (state) => states.push(state),
    );
    expect(output).toBe("Hello world");
    expect(tokens.join("")).toBe("Hello world");
    expect(states).toEqual(["running", "ready"]);
  });

  it("handles legacy cumulative streaming chunks without duplication", async () => {
    const tokens: string[] = [];
    const stream = {
      getReader: () => {
        const chunks = ["Hello", "Hello world"];
        let index = 0;
        return {
          read: async () =>
            index < chunks.length
              ? { done: false, value: chunks[index++] }
              : { done: true, value: undefined },
        };
      },
    } as unknown as ReadableStream<string>;
    const session: BrowserAISession = {
      session: { promptStreaming: () => stream },
      mechanism: "browser_managed_prompt_api",
      destroy: vi.fn(),
    };
    const output = await runBrowserPrompt(session, "question", (token) =>
      tokens.push(token),
    );
    expect(output).toBe("Hello world");
    expect(tokens.join("")).toBe("Hello world");
  });

  it("uses prompt() when streaming is not available and reports failures", async () => {
    const session: BrowserAISession = {
      session: { prompt: async (input: string) => `answer to ${input}` },
      mechanism: "browser_managed_prompt_api",
      destroy: vi.fn(),
    };
    await expect(
      runBrowserPrompt(session, "question", vi.fn()),
    ).resolves.toBe("answer to question");

    const states: string[] = [];
    const failing: BrowserAISession = {
      session: {
        prompt: async () => {
          throw new Error("model stopped");
        },
      },
      mechanism: "browser_managed_prompt_api",
      destroy: vi.fn(),
    };
    await expect(
      runBrowserPrompt(
        failing,
        "question",
        vi.fn(),
        (state) => states.push(state),
      ),
    ).rejects.toThrow(/model stopped/);
    expect(states).toEqual(["running", "failed"]);
  });
});
