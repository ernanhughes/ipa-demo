import { describe, expect, it } from "vitest";
import { ExecutionTrace, TRACE_EVENT_TYPES } from "./observability";

describe("execution trace", () => {
  it("records sequenced events with timings", () => {
    const trace = new ExecutionTrace();
    trace.record("capability_check", { worker: true });
    trace.record("retrieval", { mode: "keyword", passages: 12 });
    expect(trace.events.map((event) => event.seq)).toEqual([1, 2]);
    expect(trace.events[1].detail.mode).toBe("keyword");
    expect(typeof trace.events[1].detail.elapsedMs).toBe("number");
  });

  it("serialises a versioned trace with an explicit privacy statement", () => {
    const trace = new ExecutionTrace();
    trace.record("model_ready", { model: "Xenova/bge-small-en-v1.5" });
    const payload = trace.toJSON({ bundle: "1.0.0" });
    expect(payload.schema).toBe("ipa.browser-execution-trace.v1");
    expect(payload.privacy).toContain("no prompts or questions");
    expect(payload.bundle).toBe("1.0.0");
    expect((payload.events as unknown[]).length).toBe(1);
  });

  it("declares the Observatory-compatible event vocabulary", () => {
    expect(TRACE_EVENT_TYPES).toContain("capability_check");
    expect(TRACE_EVENT_TYPES).toContain("retrieval");
    expect(TRACE_EVENT_TYPES).toContain("generation");
    expect(TRACE_EVENT_TYPES).toContain("cancellation");
    expect(TRACE_EVENT_TYPES).toContain("failure");
    expect(new Set(TRACE_EVENT_TYPES).size).toBe(TRACE_EVENT_TYPES.length);
  });
});
