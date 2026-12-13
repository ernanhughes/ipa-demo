/// <reference lib="webworker" />
/**
 * Browser embedding worker (transformers.js + ONNX/WASM).
 *
 * The model runs off the main thread. It is loaded only on explicit request and
 * is cached by the browser after the first download.
 */

import { env, pipeline } from "@huggingface/transformers";

env.allowLocalModels = false;

type Extractor = (
  texts: string[],
  options: Record<string, unknown>,
) => Promise<{ tolist: () => number[][] }>;

let extractor: Extractor | null = null;

self.onmessage = async (event: MessageEvent) => {
  const { type, payload, id } = event.data ?? {};
  try {
    if (type === "load") {
      if (!extractor) {
        extractor = (await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", {
          dtype: "q8",
          progress_callback: (progress: Record<string, unknown>) => {
            self.postMessage({ type: "progress", payload: progress });
          },
        })) as unknown as Extractor;
      }
      self.postMessage({ type: "ready", id });
      return;
    }
    if (type === "embed") {
      if (!extractor) throw new Error("embedding model is not loaded");
      const started = performance.now();
      const output = await extractor(payload.texts as string[], {
        // Canonical IPA configuration: BGE uses CLS pooling and L2 normalisation.
        pooling: "cls",
        normalize: true,
      });
      self.postMessage({
        type: "embedded",
        id,
        payload: { vectors: output.tolist(), latencyMs: performance.now() - started },
      });
      return;
    }
    throw new Error(`unknown worker operation: ${type}`);
  } catch (error) {
    self.postMessage({
      type: "error",
      id,
      payload: { message: error instanceof Error ? error.message : String(error) },
    });
  }
};
