import { describe, expect, it } from "vitest";
import { classifyRuntimeOutput } from "./browserAI";

// Retained regression fixture from the Chromium execution (IPA-COMPILED-02).
const CHROMIUM_ECHO =
  "On-device model is not available in Chromium, this API is just echoing back the input:\n" +
  "You are a concise assistant for a document library. Answer only from the user's prompt." +
  "Summarise what this research library does in one sentence.";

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
    const prompt = "Summarise the objectives of the open data strategy for the public service";
    const result = classifyRuntimeOutput(prompt, prompt);
    expect(result.qualification).toBe("stub_or_echo_detected");
    expect(result.reason).toContain("repeated verbatim");
  });
  it("rejects an empty output as unavailable, not as generation", () => {
    expect(classifyRuntimeOutput("", "prompt").qualification).toBe("capability_unavailable");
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
