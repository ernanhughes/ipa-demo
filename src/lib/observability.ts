/**
 * Minimal local execution trace (Browser AI Observatory-compatible vocabulary).
 *
 * Records event types, timings and counts only. User questions, prompts and
 * workspace content are never recorded by default.
 */

export interface TraceEvent {
  seq: number;
  at: string;
  type: string;
  detail: Record<string, unknown>;
}

export const TRACE_EVENT_TYPES = [
  "capability_check",
  "runtime_qualified",
  "model_acquisition",
  "model_ready",
  "query_embedding",
  "retrieval",
  "evidence_selection",
  "generation",
  "completion",
  "cancellation",
  "failure",
] as const;

export class ExecutionTrace {
  events: TraceEvent[] = [];
  private started = Date.now();

  record(type: string, detail: Record<string, unknown> = {}): void {
    this.events.push({
      seq: this.events.length + 1,
      at: new Date().toISOString(),
      type,
      detail: { elapsedMs: Date.now() - this.started, ...detail },
    });
  }

  toJSON(meta: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      schema: "ipa.browser-execution-trace.v1",
      recordedAt: new Date().toISOString(),
      privacy: "event types, timings and counts only; no prompts or questions",
      ...meta,
      events: this.events,
    };
  }

  download(filename = "ipa-browser-trace.json", meta: Record<string, unknown> = {}): void {
    const blob = new Blob([JSON.stringify(this.toJSON(meta), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}

export const trace = new ExecutionTrace();
