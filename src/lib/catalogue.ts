/**
 * Client for the IPA Library catalogue bridge (`/api/v1/catalogue`).
 *
 * The compiled Demo is static. Live catalogue operations are proxied through
 * the existing IPA Library backend; when no bridge is configured the UI says
 * so and links to the public catalogue rather than simulating results.
 */

const API_BASE = (import.meta as any).env?.VITE_API_BASE || "/api/v1";

export class CatalogueBridgeError extends Error {
  status: number;
  code: string | null;

  constructor(message: string, status = 0, code: string | null = null) {
    super(message);
    this.name = "CatalogueBridgeError";
    this.status = status;
    this.code = code;
  }
}

export interface CatalogueElectronicResource {
  label: string;
  url: string;
  kind: string;
  direct_download: boolean;
  requires_login: boolean;
}

export interface CatalogueRecordSummary {
  source: string;
  source_label: string;
  biblionumber: string;
  title: string;
  authors: string[];
  publisher?: string | null;
  publication_year?: number | null;
  publication_details?: string | null;
  series: string[];
  subjects: string[];
  record_url: string;
  availability_summary: string;
  available?: boolean | null;
  has_online_resources: boolean;
  online_resources?: CatalogueElectronicResource[];
}

export interface CatalogueSearchResponse {
  source: string;
  source_label: string;
  catalog: string;
  query: string;
  offset: number;
  limit: number;
  page: number;
  total: number;
  has_more: boolean;
  results: CatalogueRecordSummary[];
  note: string;
}

export interface CatalogueAvailability {
  biblionumber: string;
  record_url: string;
  title?: string;
  summary: string;
  status: string;
  available?: boolean | null;
  total_items: number;
  available_items: number;
  items: {
    item_type: string;
    current_library: string;
    shelving_location: string;
    call_number: string;
    copy_number: string;
    status: string;
    due_date: string;
    available?: boolean | null;
  }[];
  online_resource_count: number;
  note: string;
}

export interface CatalogueDocument {
  source: string;
  biblionumber: string;
  record_url: string;
  title: string;
  resource_url: string;
  final_url: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  sha256: string;
  retrieved_at: string;
  chunk_count: number;
  text_characters: number;
  text_preview: string;
  status: string;
}

export interface CatalogueAskResponse {
  status: string;
  question: string;
  answer: string;
  detail?: string;
  error?: string;
  references: {
    biblionumber: string;
    title?: string | null;
    record_url?: string | null;
    evidence_type: string;
    quote?: string | null;
    page_number?: number | null;
    resource_url?: string | null;
  }[];
  invalid_references: { biblionumber?: string | null; reasons: string[] }[];
  execution_trace: {
    step: number;
    kind: string;
    title: string;
    status?: string;
    summary?: string;
    url?: string;
    duration_ms?: number;
    error?: string;
  }[];
  full_texts?: Record<string, unknown>[];
  limitations?: string[];
  model?: string | null;
  latency_ms?: number;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new CatalogueBridgeError(
      "The live IPA Library catalogue bridge is not available in this standalone preview. You can open the public catalogue directly.",
      0,
      "catalogue_bridge_unavailable",
    );
  }
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const detail = body?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : typeof detail?.message === "string"
          ? detail.message
          : response.status === 404 || response.status === 502 || response.status === 503
            ? "The live IPA Library catalogue bridge is not available in this standalone preview. You can open the public catalogue directly."
            : `Catalogue bridge request failed (${response.status}).`;
    throw new CatalogueBridgeError(
      message,
      response.status,
      typeof detail?.code === "string" ? detail.code : null,
    );
  }
  return body as T;
}

export function searchCatalogue(params: {
  q?: string;
  field?: string;
  title?: string;
  author?: string;
  subject?: string;
  publisher?: string;
  isbn?: string;
  item_type?: string;
  available_only?: boolean;
  year_from?: number;
  year_to?: number;
  sort?: string;
  page?: number;
  limit?: number;
}): Promise<CatalogueSearchResponse> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "" && value !== false) {
      search.set(key, String(value));
    }
  }
  return call<CatalogueSearchResponse>(`/catalogue/search?${search.toString()}`);
}

export function getCatalogueAvailability(biblionumber: string): Promise<CatalogueAvailability> {
  return call<CatalogueAvailability>(`/catalogue/records/${encodeURIComponent(biblionumber)}/availability`);
}

export function getCatalogueDocument(
  biblionumber: string,
  question = "",
): Promise<CatalogueDocument> {
  const search = new URLSearchParams();
  if (question) search.set("question", question);
  const query = search.toString();
  return call<CatalogueDocument>(
    `/catalogue/records/${encodeURIComponent(biblionumber)}/document${query ? `?${query}` : ""}`,
  );
}

export function askCatalogue(
  body: { question: string; biblionumber?: string },
): Promise<CatalogueAskResponse> {
  return call<CatalogueAskResponse>("/catalogue/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
