import {Link} from "react-router-dom";
import { useEffect, useState } from "react";
import {
  LIMIT,
  extension,
  legacy,
  merge,
  parse,
  reconcile,
  type Entry,
  type Match,
  type Package,
  type Resolve,
} from "./lib/portable";
import "./portable.css";

interface Props {
  storageKey: string;
  resolve: Resolve;
  transfer: (e: Entry, rows: Match[]) => Promise<void>;
  compile: (e: Entry, rows: Match[]) => { prompt: string; context: string };
}
function download(name: string, data: string) {
  const url = URL.createObjectURL(
    new Blob([data], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function source(row: Match) {
  try {
    const u = new URL(row.doc.source_url ?? "");
    if (u.protocol === "https:") {
      if (row.clip.pageNumber) u.hash = "page=" + row.clip.pageNumber;
      return u.href;
    }
  } catch {
    /* No trusted publication URL. */
  }
}
export function Portable({ storageKey, resolve, transfer, compile }: Props) {
  const active = storageKey + ".active";
  const [key, setKey] = useState(
    () => localStorage.getItem(active) || storageKey,
  );
  const [raw, setRaw] = useState(() => localStorage.getItem(key));
  const [preview, setPreview] = useState<Package>();
  const [data, setData] = useState<{
    w: Package;
    rows: Map<string, Match[]>;
  }>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [handoff, setHandoff] = useState<{ id: string; text: string }>();
  const read = (): Package => {
    const w = parse(raw ?? "[]");
    if (!raw || Array.isArray(JSON.parse(raw)))
      return { ...w, title: "My workspace", id: storageKey };
    return w;
  };
  useEffect(() => {
    let current = true;
    setData(undefined);
    setHandoff(undefined);
    (async () => {
      const w = preview ?? read();
      const rows = await reconcile(w, resolve);
      if (current) setData({ w, rows });
    })().catch((e) => {
      if (current) setError(String(e));
    });
    return () => {
      current = false;
    };
  }, [raw, preview, key, resolve]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  function choose(k: string) {
    localStorage.setItem(active, k);
    setKey(k);
    setRaw(localStorage.getItem(k));
    setPreview(undefined);
    setEditing(undefined);
    setError("");
  }
  async function inspect(file?: File) {
    if (!file) return;
    if (file.size > LIMIT) throw Error("Workspace exceeds 2 MB.");
    const w = parse(await file.text());
    await reconcile(w, resolve);
    setExpanded(undefined);
    setPreview(w);
    setEditing(undefined);
  }
  async function save(w: Package, fresh = false) {
    const value = JSON.stringify(w);
    await reconcile(parse(value), resolve);
    const target = fresh ? storageKey + ".copy." + crypto.randomUUID() : key;
    if (localStorage.getItem(target) !== (fresh ? null : raw))
      throw Error("Workspace changed in another tab. Reload before saving.");
    localStorage.setItem(target, value);
    choose(target);
    setMessage("Workspace saved in this browser.");
  }
  const keys = [
    storageKey,
    ...Object.keys(localStorage).filter((k) =>
      k.startsWith(storageKey + ".copy."),
    ),
  ];
  const w = data?.w;
  let duplicates = 0;
  if (preview) {
    try {
      duplicates = preview.entries.filter((b) =>
        read().entries.some((a) => a.id === b.id),
      ).length;
    } catch {
      /* Damaged local data must never be overwritten. */
    }
  }
  return (
    <section
      className="portable"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!busy) void run(() => inspect(e.dataTransfer.files[0]));
      }}
    >
      <div className="tools">
        <select
          aria-label="Active workspace"
          value={key}
          onChange={(e) => choose(e.target.value)}
        >
          {keys.map((k, i) => {
            let title = "My workspace";
            try {
              title =
                JSON.parse(localStorage.getItem(k) || "[]").title || title;
            } catch {
              title = "Unreadable workspace";
            }
            return (
              <option key={k} value={k}>
                {i + 1}. {title}
              </option>
            );
          })}
        </select>
        <label className="import">
          Import workspace
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => {
              void run(() => inspect(e.target.files?.[0]));
              e.target.value = "";
            }}
          />
        </label>
        <button
          disabled={!w || busy || !!preview}
          onClick={() =>
            run(async () => {
              if (w) {
                await reconcile(w, resolve);
                download("workspace.json", JSON.stringify(w));
              }
            })
          }
        >
          Export entire workspace
        </button>
      </div>
      <p>
        Drop a JSON file here to preview it. Portable briefs stay in this
        browser. Projects are separate copies.
      </p>
      {error && <p role="alert">{error}</p>}
      {/* The live region is always present so the message is announced when it appears (4.1.3). */}
      <div role="status" aria-live="polite">{message && <p>{message}</p>}</div>
      {preview && (
        <div className="tools">
          <strong>
            Import preview · {preview.entries.length} briefs · {duplicates}{" "}
            duplicate IDs
          </strong>
          <button
            disabled={busy || !w}
            onClick={() => run(() => save(preview, true))}
          >
            Import as new workspace
          </button>
          <button
            disabled={busy || !w}
            onClick={() => run(() => save(merge(read(), preview)))}
          >
            Merge and skip duplicate IDs
          </button>
          <button
            onClick={() => {
              setPreview(undefined);
              setError("");
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {w && !w.entries.length && <p>No saved briefs yet.</p>}
      {w?.entries.map((e) => {
        const rows = data!.rows.get(e.id)!;
        const r = e.research;
        const evidence = rows.slice(0, r?.evidence.length ?? 0);
        const additional = rows.slice(evidence.length);
        const selected = evidence.length ? evidence : additional;
        function show(row: Match) {
          const c = row.clip;
          return (
            <article key={c.id}>
              <strong>
                {c.id} · {c.theme || row.doc.title}
              </strong>
              <p>
                {row.passageId
                  ? "Verified in passage " + row.passageId
                  : "Unverified page evidence"}{" "}
                ·{" "}
                <a href={source(row)} target="_blank" rel="noreferrer">
                  {row.doc.title} {c.pageNumber ? "· Page " + c.pageNumber : ""}
                </a>{" "}
                · {row.doc.license}
              </p>
              <blockquote>{c.quotation}</blockquote>
              {c.annotation && (
                <p>
                  <b>Researcher annotation</b> {c.annotation}
                </p>
              )}
            </article>
          );
        }
        return (
          <details
            key={e.id}
            open={expanded === e.id || editing === e.id || undefined}
          >
            <summary>
              {e.title} · {evidence.length || additional.length} excerpts
            </summary>
            <p>{r?.objective ?? e.brief.question}</p>
            {evidence.map(show)}
            {r && (
              <>
                <h3>Working interpretations</h3>
                {r.workingFindings.map((f, i) => (
                  <p key={i}>
                    {f.text} [{f.evidenceIds.join(", ")}]
                  </p>
                ))}
                <h3>Open questions and evidence gaps</h3>
                {r.researchQuestions.map((q, i) => (
                  <p key={i}>{q}</p>
                ))}
                <h3>Proposed outline</h3>
                <ol>
                  {r.documentOutline.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <p>
                  Source notes supplied by the researcher ·{" "}
                  {r.sourceNotes.join(" ")}
                </p>
              </>
            )}
            <details>
              <summary>Original brief · {additional.length} passages</summary>
              {additional.map(show)}
              {e.brief.limitations.join(" ")}
            </details>
            {!preview && (
              <>
                <div className="tools">
                  <Link to={"/assistant?brief="+encodeURIComponent(e.id)}>Ask about this brief</Link>
                  <button
                    onClick={() =>
                      setEditing(editing === e.id ? undefined : e.id)
                    }
                  >
                    Edit research
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const checked = await reconcile(
                          { ...w, entries: [e] },
                          resolve,
                        );
                        await transfer(
                          e,
                          checked.get(e.id)!.slice(0, selected.length),
                        );
                        setMessage("Project copy created.");
                      })
                    }
                  >
                    Copy to Research Projects
                  </button>
                  <button
                    onClick={() =>
                      download("brief.json", JSON.stringify(e.brief))
                    }
                  >
                    JSON
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Remove this brief?"))
                        void run(() =>
                          save({
                            ...w,
                            entries: w.entries.filter((x) => x !== e),
                          }),
                        );
                    }}
                  >
                    Remove
                  </button>
                </div>
                {editing === e.id && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      const fields = new FormData(event.currentTarget);
                      const picked = additional
                        .filter((_, i) => fields.has("pick" + i))
                        .map(({ clip }) => ({ ...clip, id: "E-" + clip.id }));
                      const lines = (name: string) =>
                        String(fields.get(name))
                          .split("\n")
                          .filter((x) => x.trim());
                      const research = {
                        schema: extension,
                        objective: e.brief.question,
                        workingFindings: [],
                        sourceNotes: [],
                        ...r,
                        evidence: [
                          ...(
                            r?.evidence ??
                            legacy(e).map((c) => ({ ...c, id: "E-" + c.id }))
                          ).map((c, i) => ({
                            ...c,
                            annotation: String(fields.get("note" + i)),
                          })),
                          ...picked,
                        ],
                        researchQuestions: lines("questions"),
                        documentOutline: lines("outline"),
                      };
                      setExpanded(e.id);
                      void run(() =>
                        save({
                          ...w,
                          entries: w.entries.map((x) =>
                            x === e ? { ...e, research } : x,
                          ),
                        }),
                      );
                    }}
                  >
                    {selected.map(({ clip: c }, i) => (
                      <label key={i}>
                        {c.id} annotation
                        <textarea
                          name={"note" + i}
                          defaultValue={c.annotation}
                        />
                      </label>
                    ))}
                    {r && (
                      <details>
                        <summary>
                          Collect evidence from the original brief
                        </summary>
                        {additional.map(
                          ({ clip }, i) =>
                            !r.evidence.some(
                              (c) => c.id === "E-" + clip.id,
                            ) && (
                              <p key={i}>
                                <label>
                                  <input type="checkbox" name={"pick" + i} />{" "}
                                  {clip.id} · {clip.quotation}
                                </label>
                              </p>
                            ),
                        )}
                      </details>
                    )}
                    <label>
                      Research questions · one per line
                      <textarea
                        name="questions"
                        defaultValue={r?.researchQuestions.join("\n")}
                      />
                    </label>
                    <label>
                      Proposed outline · one heading per line
                      <textarea
                        name="outline"
                        defaultValue={r?.documentOutline.join("\n")}
                      />
                    </label>
                    <button disabled={busy}>Save changes</button>
                  </form>
                )}
                <p>
                  Only matched excerpts enter the research context. Review your
                  notes before sharing. Opening ChatGPT sends nothing until you
                  paste and submit.
                </p>
                <div className="tools">
                  {[
                    "Review context",
                    "Copy research context",
                    "Export research context",
                    "Copy research prompt",
                  ].map((label, i) => (
                    <button
                      key={label}
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const checked = (
                            await reconcile({ ...w, entries: [e] }, resolve)
                          )
                            .get(e.id)!
                            .slice(0, selected.length)
                            .filter((x) => x.passageId);
                          if (!checked.length)
                            throw Error("No verified excerpts.");
                          const { prompt, context } = compile(e, checked);
                          if (i === 0)
                            setHandoff(
                              handoff?.id === e.id
                                ? undefined
                                : { id: e.id, text: prompt },
                            );
                          else if (i === 2) download("context.json", context);
                          else {
                            await navigator.clipboard.writeText(
                              i === 3 ? prompt : context,
                            );
                            setMessage("Copied to clipboard.");
                          }
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                  <a
                    href="https://chatgpt.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open ChatGPT ↗
                  </a>
                </div>
                {handoff?.id === e.id && <pre>{handoff.text}</pre>}
              </>
            )}
          </details>
        );
      })}
    </section>
  );
}
