/**
 * Compiled Intelligence bundle reader.
 *
 * Reads the static `compiled-intelligence.bundle.v1` contract produced by IPA
 * Library's export compiler. All paths are relative to the bundle base, so the
 * application works under any subdirectory. Large assets are loaded lazily.
 */

export interface BundleManifest {
  schema: string;
  application: { id: string; name: string };
  application_revision: string | null;
  compiler_version: string;
  bundle_version: string;
  compiled_at: string;
  profile: string;
  corpus_fingerprint: string;
  export_policy: {
    fail_closed: boolean;
    rule: string;
    exported_documents: number;
    excluded_documents: { document_id: number; reason: string }[];
  };
  documents: {
    id: number;
    title: string;
    state: string;
    private: boolean;
    license: string;
    checksum: string;
  }[];
  passage_manifest: { file: string; count: number; documents: number };
  embeddings: {
    file: string;
    model: string;
    revision: string;
    dimension: number;
    dtype: string;
    byte_order: string;
    normalisation: string;
    count: number;
    stride_bytes: number;
  };
  search: Record<string, unknown>;
  capabilities: {
    supported: string[];
    experimental: string[];
    unavailable_in_this_release: string[];
    notes: string[];
  };
  runtime_requirements: Record<string, unknown>;
  attribution: { publisher: string; licenses: string[]; primary_source: string };
  evaluation_evidence: { note: string; documents: string[] };
  checksums: Record<string, string>;
}

export interface AcademicMetadata {
  abstract?: string;
  publication_type?: string;
  publication_date?: string;
  authors?: { name: string; orcid?: string | null; affiliation?: string | null; order?: number }[];
  affiliations?: string[];
  faculty?: string;
  department?: string;
  keywords?: string[];
  subjects?: string[];
  language?: string;
  doi?: string;
  orcid?: string;
  funding?: { funder: string; award_id?: string | null; programme?: string | null }[];
  publication_version?: string;
  licence?: string;
  source_url?: string;
}

export interface BundleDocument {
  id: number;
  title: string;
  description: string | null;
  collection_id: number | null;
  author_ids: number[];
  subject_ids: number[];
  publication_date: string | null;
  license: string;
  attribution: string | null;
  provenance: string | null;
  source_url: string | null;
  checksum: string;
  version: number;
  content_type: string;
  file_size: number;
  passage_count: number;
  original: { file: string; content_type: string; file_size: number } | null;
  academic?: AcademicMetadata | null;
  // Present in the compiled documents.json; optional for older bundles.
  is_synthetic?: boolean;
  access_level?: string;
  state?: string;
}

export interface BundlePassage {
  id: number;
  document_id: number;
  chunk_index: number;
  section: string | null;
  page_number: number | null;
  text: string;
  embedding_index: number;
  quote_sha256: string;
}

export interface NamedEntity {
  id: number;
  name: string;
}

/** Public scholarly record compiled by IPA Library (COMPLETION-03), with precomputed exports. */
export interface ScholarlyRecordEntry {
  record: {
    document_id: number;
    landing_url: string;
    title: string;
    creators: { name: string; orcid?: string; affiliation?: string }[];
    contributors: { name: string; role: string }[];
    publisher: string;
    publication_date: string | null;
    publication_type: string | null;
    resource_type_general: string;
    language: string | null;
    keywords: string[];
    rights: { name: string | null; url: string | null; licence_id: string | null };
    access: string;
    doi: string | null;
    related_identifiers: { identifier: string; identifier_type: string; relation_type: string; title?: string | null; resource_type?: string | null }[];
    related_documents: { document_id: number; title: string | null; relation_type: string }[];
    version: { number: number; label: string; note: string | null; is_current: boolean; current_document_id: number | null };
    versions: { document_id: number; version: number; label: string; is_current: boolean }[];
    incomplete: string[];
  };
  exports: Record<string, { extension: string; content: string }>;
}

export class BundleError extends Error {}

function join(base: string, relative: string): string {
  const trimmed = base.endsWith("/") ? base.slice(0, -1) : base;
  return `${trimmed}/${relative.replace(/^\.?\//, "")}`;
}

export class BundleReader {
  private manifestPromise?: Promise<BundleManifest>;
  private passagesPromise?: Promise<BundlePassage[]>;
  private documentsPromise?: Promise<BundleDocument[]>;
  private embeddingsPromise?: Promise<Float32Array>;
  private collectionsPromise?: Promise<NamedEntity[]>;
  private authorsPromise?: Promise<NamedEntity[]>;
  private subjectsPromise?: Promise<NamedEntity[]>;
  private recordsPromise?: Promise<Record<string, ScholarlyRecordEntry>>;

  constructor(private readonly baseUrl = "./bundle/") {}

  async fetchJson<T>(relative: string): Promise<T> {
    const response = await fetch(join(this.baseUrl, relative));
    if (!response.ok) {
      throw new BundleError(`could not load ${relative}: HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  }

  manifest(): Promise<BundleManifest> {
    this.manifestPromise ??= this.fetchJson<BundleManifest>("manifest.json").then(
      (manifest) => {
        if (manifest.schema !== "compiled-intelligence.bundle.v1") {
          throw new BundleError(`unsupported bundle schema: ${manifest.schema}`);
        }
        return manifest;
      },
    );
    return this.manifestPromise;
  }

  documents(): Promise<BundleDocument[]> {
    this.documentsPromise ??= this.fetchJson<BundleDocument[]>("library/documents.json");
    return this.documentsPromise;
  }

  passages(): Promise<BundlePassage[]> {
    this.passagesPromise ??= this.fetchJson<BundlePassage[]>("library/passages.json");
    return this.passagesPromise;
  }

  collections(): Promise<NamedEntity[]> {
    this.collectionsPromise ??= this.fetchJson<NamedEntity[]>("library/collections.json");
    return this.collectionsPromise;
  }

  authors(): Promise<NamedEntity[]> {
    this.authorsPromise ??= this.fetchJson<NamedEntity[]>("library/authors.json");
    return this.authorsPromise;
  }

  /** Scholarly records; bundles compiled before v0.3.0 have none (returns an empty map). */
  records(): Promise<Record<string, ScholarlyRecordEntry>> {
    this.recordsPromise ??= this.manifest().then((manifest) =>
      (manifest as BundleManifest & { scholarly_records?: { file: string } }).scholarly_records
        ? this.fetchJson<Record<string, ScholarlyRecordEntry>>("library/records.json")
        : {},
    );
    return this.recordsPromise;
  }

  subjects(): Promise<NamedEntity[]> {
    this.subjectsPromise ??= this.fetchJson<NamedEntity[]>("library/subjects.json");
    return this.subjectsPromise;
  }

  async embeddings(): Promise<Float32Array> {
    if (!this.embeddingsPromise) {
      const manifest = await this.manifest();
      this.embeddingsPromise = fetch(join(this.baseUrl, manifest.embeddings.file))
        .then((response) => {
          if (!response.ok) {
            throw new BundleError(`could not load embeddings: HTTP ${response.status}`);
          }
          return response.arrayBuffer();
        })
        .then((buffer) => new Float32Array(buffer));
    }
    return this.embeddingsPromise;
  }

  async vector(index: number): Promise<Float32Array> {
    const manifest = await this.manifest();
    const data = await this.embeddings();
    const start = index * manifest.embeddings.dimension;
    if (start < 0 || start + manifest.embeddings.dimension > data.length) {
      throw new BundleError(`embedding index out of range: ${index}`);
    }
    return data.subarray(start, start + manifest.embeddings.dimension);
  }

  async validate(): Promise<{ ok: boolean; errors: string[] }> {
    const errors: string[] = [];
    const manifest = await this.manifest();
    if (manifest.documents.some((doc) => doc.private)) {
      errors.push("manifest contains a private document");
    }
    const [passages, documents] = await Promise.all([this.passages(), this.documents()]);
    if (passages.length !== manifest.passage_manifest.count) {
      errors.push("passage count does not match the manifest");
    }
    const documentIds = new Set(documents.map((doc) => doc.id));
    if (passages.some((passage) => !documentIds.has(passage.document_id))) {
      errors.push("a passage references an unexported document");
    }
    const embeddings = await this.embeddings();
    if (embeddings.length !== manifest.embeddings.count * manifest.embeddings.dimension) {
      errors.push("embedding length does not match the manifest");
    }
    return { ok: errors.length === 0, errors };
  }
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
