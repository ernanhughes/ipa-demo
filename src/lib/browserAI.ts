/**
 * Browser-managed AI adapter with automatic capability detection and lifecycle.
 *
 * Uses the documented Chrome Prompt API (`LanguageModel`) when the browser
 * provides it. Availability is detected from the browser API, never from a
 * user-agent string. The adapter never downloads a model silently: a download is
 * initiated only by an explicit user action when the browser reports that a
 * download is required. When the API is absent the application reports
 * unsupported and keeps working without generative AI.
 */

export type BrowserAIState =
  | "available"
  | "unsupported"
  | "unavailable"
  | "downloadable"
  | "downloading"
  | "loading"
  | "ready"
  | "running"
  | "cancelled"
  | "failed";

export type AiStatus =
  | "AI available"
  | "AI setup required"
  | "Preparing AI"
  | "AI ready"
  | "AI unavailable";

export interface BrowserAICapability {
  supported: boolean;
  state: BrowserAIState;
  detail: string;
  mechanism: "browser_managed_prompt_api" | "none";
  userAgent: string;
  rawAvailability?: string;
}

/**
 * The same language and modality options are passed to `availability()` and
 * `create()`, as required by the Prompt API documentation.
 */
export const BROWSER_AI_MODEL_OPTIONS = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
} as const;

interface LanguageModelSessionLike {
  promptStreaming?: (
    input: string,
    options?: Record<string, unknown>,
  ) => ReadableStream<string>;
  prompt?: (
    input: string,
    options?: Record<string, unknown>,
  ) => Promise<string>;
  destroy?: () => void;
}

interface LanguageModelLike {
  availability?: (options?: Record<string, unknown>) => Promise<string>;
  capabilities?: () => Promise<Record<string, unknown>>;
  create?: (
    options?: Record<string, unknown>,
  ) => Promise<LanguageModelSessionLike>;
}

function languageModel(): LanguageModelLike | undefined {
  const global = window as unknown as {
    LanguageModel?: LanguageModelLike;
    ai?: { languageModel?: LanguageModelLike };
  };
  return global.LanguageModel ?? global.ai?.languageModel;
}

export function statusForCapability(capability: BrowserAICapability): AiStatus {
  switch (capability.state) {
    case "available":
      return "AI available";
    case "downloadable":
      return "AI setup required";
    case "downloading":
    case "loading":
      return "Preparing AI";
    default:
      return "AI unavailable";
  }
}

export async function detectBrowserAI(): Promise<BrowserAICapability> {
  const userAgent = navigator.userAgent;
  const api = languageModel();
  if (!api?.availability || !api.create) {
    return {
      supported: false,
      state: "unsupported",
      detail:
        "This browser does not offer built-in AI assistance. The research tools remain available.",
      mechanism: "none",
      userAgent,
      rawAvailability: "unsupported",
    };
  }

  let availability = "unknown";
  try {
    availability = await api.availability(BROWSER_AI_MODEL_OPTIONS);
  } catch {
    availability = "failed";
  }

  const mapped: BrowserAIState =
    availability === "available"
      ? "available"
      : availability === "downloadable"
        ? "downloadable"
        : availability === "downloading"
          ? "downloading"
          : availability === "failed"
            ? "failed"
            : "unavailable";

  return {
    supported: true,
    state: mapped,
    detail:
      mapped === "failed"
        ? "The browser could not report whether built-in AI is available."
        : mapped === "unavailable"
          ? "Built-in AI is not available on this browser or device."
          : "This browser supports built-in AI assistance.",
    mechanism: "browser_managed_prompt_api",
    userAgent,
    rawAvailability: availability,
  };
}

export type RuntimeQualification =
  | "api_absent"
  | "api_present"
  | "capability_unavailable"
  | "download_required"
  | "session_created"
  | "stub_or_echo_detected"
  | "generated_output"
  | "behaviorally_qualified";

const STUB_MARKERS = [
  "echoing back the input",
  "on-device model is not available",
  "not available in chromium",
  "this is a stub",
  "mock response",
];

/**
 * Classify what an executed prompt actually produced.
 *
 * API availability, session creation and a non-empty response are not evidence
 * of model inference. The recorded Chromium echo is a regression fixture.
 */
export function classifyRuntimeOutput(
  output: string,
  prompt: string,
): { qualification: RuntimeQualification; reason: string } {
  const lowered = (output || "").toLowerCase();
  if (!lowered.trim()) {
    return { qualification: "capability_unavailable", reason: "empty output" };
  }
  for (const marker of STUB_MARKERS) {
    if (lowered.includes(marker)) {
      return {
        qualification: "stub_or_echo_detected",
        reason: `output states no on-device model executed ("${marker}")`,
      };
    }
  }
  if (prompt.trim() && lowered.includes(prompt.trim().toLowerCase())) {
    return {
      qualification: "stub_or_echo_detected",
      reason: "prompt repeated verbatim",
    };
  }
  const promptTokens = prompt
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 4);
  const outputTokens = new Set(lowered.split(/\s+/));
  const overlap =
    promptTokens.length === 0
      ? 0
      : promptTokens.filter((token) => outputTokens.has(token)).length /
        promptTokens.length;
  if (promptTokens.length >= 5 && overlap > 0.8) {
    return {
      qualification: "stub_or_echo_detected",
      reason: `${Math.round(overlap * 100)}% of the prompt is repeated verbatim`,
    };
  }
  return {
    qualification: "generated_output",
    reason:
      "output differs from the prompt; behavioural evaluation is still required before qualification",
  };
}

export interface BrowserAISession {
  session: LanguageModelSessionLike;
  mechanism: string;
  destroy: () => void;
}

export async function createBrowserAISession(
  systemPrompt: string,
  onState?: (state: BrowserAIState, detail: string) => void,
  progress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<BrowserAISession> {
  const api = languageModel();
  if (!api?.create) {
    throw new Error("Built-in AI is not available in this browser.");
  }
  onState?.("loading", "Your browser is preparing the assistant.");
  const session = await api.create({
    ...BROWSER_AI_MODEL_OPTIONS,
    signal,
    monitor(m: EventTarget) {
      if (!m || typeof m.addEventListener !== "function") return;
      m.addEventListener("downloadprogress", (event) => {
        const loaded = (event as ProgressEvent).loaded;
        if (Number.isFinite(loaded) && loaded >= 0 && loaded <= 1) {
          progress?.(Math.min(1, Math.max(0, loaded)));
        }
      });
    },
    initialPrompts: [{ role: "system", content: systemPrompt }],
  });
  if (!session?.prompt && !session?.promptStreaming) {
    session?.destroy?.();
    throw new Error("The browser did not provide a way to generate a response.");
  }
  onState?.("ready", "The assistant is ready.");
  return {
    session,
    mechanism: "browser_managed_prompt_api",
    destroy: () => session.destroy?.(),
  };
}

export async function runBrowserPrompt(
  session: BrowserAISession,
  prompt: string,
  onToken: (token: string) => void,
  onState?: (state: BrowserAIState, detail: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  onState?.("running", "Asking the assistant.");
  try {
    if (session.session.promptStreaming) {
      const stream = session.session.promptStreaming(
        prompt,
        signal ? { signal } : undefined,
      );
      const reader = stream.getReader();
      let output = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        // Some implementations stream deltas; earlier Chromium builds streamed
        // cumulative text. Handle both without duplicating the visible output.
        if (output && value.startsWith(output)) {
          const delta = value.slice(output.length);
          output = value;
          if (delta) onToken(delta);
        } else {
          output += value;
          onToken(value);
        }
      }
      onState?.("ready", "Response received.");
      return output;
    }
    if (session.session.prompt) {
      const output = await session.session.prompt(
        prompt,
        signal ? { signal } : undefined,
      );
      onToken(output);
      onState?.("ready", "Response received.");
      return output;
    }
    throw new Error("The browser did not provide a way to generate a response.");
  } catch (error) {
    onState?.(
      "failed",
      `The assistant could not finish the response: ${String(error).slice(0, 200)}`,
    );
    throw error;
  }
}
