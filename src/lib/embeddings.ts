/**
 * Main-thread facade for the browser embedding worker.
 *
 * States are explicit; a failure never disables keyword search. Every vector is
 * CLS-pooled and L2-normalised to match the canonical IPA embedding pipeline.
 */

import { trace } from "./observability";

export type EmbedderState =
  | "idle"
  | "loading"
  | "ready"
  | "embedding"
  | "failed"
  | "unsupported";

export interface EmbedderProgress {
  status: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}

export interface EmbedderStatus {
  state: EmbedderState;
  detail: string;
  model: string;
  progress: EmbedderProgress | null;
}

export const EMBEDDING_MODEL_ID = "Xenova/bge-small-en-v1.5";
export const EMBEDDING_MODEL_REVISION = "ea104dacec62c0de699686887e3f920caeb4f3e3";

type Pending = {
  resolve: (value: { vectors: number[][]; latencyMs: number }) => void;
  reject: (reason: Error) => void;
};

export class BrowserEmbedder {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private sequence = 0;
  private readyPromise: Promise<void> | null = null;
  private readyResolve: (() => void) | null = null;
  private readyReject: ((reason: Error) => void) | null = null;
  state: EmbedderState = "idle";
  detail = "not loaded";
  progress: EmbedderProgress | null = null;
  onStatus?: (status: EmbedderStatus) => void;

  private notify(): void {
    this.onStatus?.({
      state: this.state,
      detail: this.detail,
      model: `${EMBEDDING_MODEL_ID}@${EMBEDDING_MODEL_REVISION.slice(0, 8)}`,
      progress: this.progress,
    });
  }

  load(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    trace.record("capability_check", { worker: typeof Worker !== "undefined" });
    if (typeof Worker === "undefined") {
      this.state = "unsupported";
      this.detail = "Web Workers are unavailable in this browser.";
      this.notify();
      return Promise.reject(new Error(this.detail));
    }
    this.state = "loading";
    this.detail = "Acquiring the browser embedding model (cached after first use).";
    this.notify();
    this.worker = new Worker(new URL("../workers/embedding.worker.ts", import.meta.url), {
      type: "module",
    });
    this.readyPromise = new Promise<void>((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
    });
    this.worker.onmessage = (event: MessageEvent) => this.handle(event.data);
    this.worker.onerror = (event) => {
      this.state = "failed";
      this.detail = `Worker error: ${event.message}`;
      this.notify();
      this.readyReject?.(new Error(this.detail));
    };
    this.worker.postMessage({ type: "load", payload: { dtype: "q8" } });
    trace.record("model_acquisition", { model: EMBEDDING_MODEL_ID });
    return this.readyPromise;
  }

  private handle(message: {
    type: string;
    id?: number;
    payload?: Record<string, unknown>;
  }): void {
    if (message.type === "progress") {
      const payload = message.payload ?? {};
      this.progress = {
        status: String(payload.status ?? ""),
        file: payload.file ? String(payload.file) : undefined,
        progress: typeof payload.progress === "number" ? payload.progress : undefined,
        loaded: typeof payload.loaded === "number" ? payload.loaded : undefined,
        total: typeof payload.total === "number" ? payload.total : undefined,
      };
      this.notify();
      return;
    }
    if (message.type === "ready") {
      this.state = "ready";
      this.detail = "Embedding model ready.";
      this.notify();
      trace.record("model_ready", { model: EMBEDDING_MODEL_ID });
      this.readyResolve?.();
      return;
    }
    if (message.type === "embedded" && message.id !== undefined) {
      const pending = this.pending.get(message.id);
      this.pending.delete(message.id);
      this.state = "ready";
      trace.record("query_embedding", {
        latencyMs: Number(message.payload?.latencyMs ?? 0),
        vectors: ((message.payload?.vectors as number[][]) ?? []).length,
      });
      pending?.resolve({
        vectors: (message.payload?.vectors as number[][]) ?? [],
        latencyMs: Number(message.payload?.latencyMs ?? 0),
      });
      return;
    }
    if (message.type === "error") {
      const error = new Error(String(message.payload?.message ?? "embedding failed"));
      if (message.id !== undefined) {
        this.pending.get(message.id)?.reject(error);
        this.pending.delete(message.id);
        this.state = "ready";
        this.detail = `Embedding request failed: ${error.message}`;
        this.notify();
      } else {
        this.state = "failed";
        this.detail = error.message;
        this.notify();
        this.readyReject?.(error);
      }
    }
  }

  embed(texts: string[]): Promise<{ vectors: number[][]; latencyMs: number }> {
    if (!this.worker || this.state !== "ready") {
      return Promise.reject(new Error("embedding model is not ready"));
    }
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({ type: "embed", id, payload: { texts } });
    });
  }

  terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    this.readyPromise = null;
    this.state = "idle";
    this.detail = "terminated";
    this.notify();
  }
}
