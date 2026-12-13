/**
 * Browser-managed AI adapter with explicit capability detection and lifecycle.
 *
 * Uses the documented Chrome Prompt API (`LanguageModel`) when the browser
 * provides it. Experimental flags are never required: when the API is absent
 * the application reports unsupported and keeps working extractively.
 */

export type BrowserAIState =
  | "unsupported"
  | "unavailable"
  | "downloadable"
  | "downloading"
  | "loading"
  | "ready"
  | "running"
  | "cancelled"
  | "failed";

export interface BrowserAICapability {
  supported: boolean;
  state: BrowserAIState;
  detail: string;
  mechanism: "browser_managed_prompt_api" | "none";
  userAgent: string;
}

interface LanguageModelSessionLike {
  promptStreaming?: (input: string) => ReadableStream<string>;
  prompt?: (input: string) => Promise<string>;
  destroy?: () => void;
}

interface LanguageModelLike {
  availability?: () => Promise<string>;
  capabilities?: () => Promise<Record<string, unknown>>;
  create?: (options?: Record<string, unknown>) => Promise<LanguageModelSessionLike>;
}

function languageModel(): LanguageModelLike | undefined {
  const global = window as unknown as {
    LanguageModel?: LanguageModelLike;
    ai?: { languageModel?: LanguageModelLike };
  };
  return global.LanguageModel ?? global.ai?.languageModel;
}

export async function detectBrowserAI(): Promise<BrowserAICapability> {
  const userAgent = navigator.userAgent;
  const api = languageModel();
  if (!api) {
    return {
      supported: false,
      state: "unsupported",
      detail:
        "This browser does not expose a browser-managed language model API. Extractive research remains available.",
      mechanism: "none",
      userAgent,
    };
  }
  let availability = "unknown";
  try {
    availability = (await api.availability?.()) ?? "unknown";
  } catch (error) {
    availability = `error: ${String(error).slice(0, 120)}`;
  }
  const mapped: BrowserAIState =
    availability === "available"
      ? "ready"
      : availability === "downloadable"
        ? "downloadable"
        : availability === "downloading"
          ? "downloading"
          : availability === "unavailable"
            ? "unavailable"
            : "unavailable";
  return {
    supported: true,
    state: mapped,
    detail: `Browser-managed language model reported availability: ${availability}.`,
    mechanism: "browser_managed_prompt_api",
    userAgent,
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
  const promptTokens = prompt
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 4);
  const outputTokens = new Set(lowered.split(/\s+/));
  const overlap =
    promptTokens.length === 0
      ? 0
      : promptTokens.filter((token) => outputTokens.has(token)).length / promptTokens.length;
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
): Promise<BrowserAISession> {
  const api = languageModel();
  if (!api || !api.create) {
    throw new Error("browser-managed language model is not available");
  }
  onState?.("loading", "Creating a browser-managed session (explicit user action).");
  const session = await api.create({
    initialPrompts: [{ role: "system", content: systemPrompt }],
  });
  onState?.("ready", "Session created.");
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
): Promise<string> {
  onState?.("running", "Streaming from the browser-managed model.");
  try {
    if (session.session.promptStreaming) {
      const stream = session.session.promptStreaming(prompt);
      const reader = stream.getReader();
      let output = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        output += value;
        onToken(value);
      }
      onState?.("ready", "Completed.");
      return output;
    }
    if (session.session.prompt) {
      const output = await session.session.prompt(prompt);
      onToken(output);
      onState?.("ready", "Completed.");
      return output;
    }
    throw new Error("session exposes neither prompt nor promptStreaming");
  } catch (error) {
    onState?.("failed", `Browser-managed execution failed: ${String(error).slice(0, 200)}`);
    throw error;
  }
}
