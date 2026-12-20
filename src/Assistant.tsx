import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  classifyRuntimeOutput,
  createBrowserAISession,
  detectBrowserAI,
  runBrowserPrompt,
  statusForCapability,
  type AiStatus,
  type BrowserAICapability,
  type BrowserAISession,
} from "./lib/browserAI";
import {
  WORKSPACE_KEY,
  activeWorkspace,
  instructions,
  questionPrompt,
  readAnswer,
  selectedSources,
  sourcesFor,
  type AssistantAnswer,
  type Sources,
} from "./lib/assistant";
import type { BundleDocument, BundlePassage } from "./lib/bundle";
import { reconcile, type Entry } from "./lib/portable";
import { corpus } from "./lib/transfer";
import { trace } from "./lib/observability";
import "./assistant.css";

const suggestions: [string, string][] = [
  ["Summarise", "What commitments are documented in this brief?"],
  ["Compare", "Compare the approaches in the excerpts. Where do they differ?"],
  ["Find gaps", "What evidence is missing to assess implementation?"],
  ["Plan research", "Which questions should we investigate next?"],
  ["Draft outline", "Propose a policy paper outline based on this evidence."],
];

type Phase =
  | "checking"
  | "setup"
  | "loading"
  | "downloading"
  | "ready"
  | "asking"
  | "echo"
  | "failed"
  | "unavailable"
  | "ended";

interface Turn {
  question: string;
  answer: AssistantAnswer;
}

interface AssistantLibrary {
  documents: BundleDocument[];
  passages: BundlePassage[];
  manifest: { bundle_version: string };
}

export interface AssistantProps {
  library: AssistantLibrary;
  onStatus: (status: AiStatus) => void;
}

function statusForPhase(
  phase: Phase,
  capability: BrowserAICapability | undefined,
  turns: number,
): AiStatus {
  switch (phase) {
    case "checking":
    case "loading":
    case "downloading":
      return "Preparing AI";
    case "setup":
      return "AI setup required";
    case "ready":
    case "asking":
      return turns > 0 ? "AI ready" : "AI available";
    case "ended":
      if (capability?.state === "available") return "AI available";
      if (capability?.state === "downloadable" || capability?.state === "downloading") {
        return "AI setup required";
      }
      return "AI unavailable";
    default:
      return "AI unavailable";
  }
}

export function Assistant({ library, onStatus }: AssistantProps) {
  const [params] = useSearchParams();
  const [briefs, setBriefs] = useState<Entry[]>([]);
  const [id, setId] = useState("");
  const [sources, setSources] = useState<Sources>();
  const [sourceError, setSourceError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [issue, setIssue] = useState("");
  const [phase, setPhase] = useState<Phase>("checking");
  const [cap, setCap] = useState<BrowserAICapability>();
  const [progress, setProgress] = useState<number>();
  const [diagnosis, setDiagnosis] = useState("Not tested");
  const [sample, setSample] = useState("What is the capital of Ireland?");
  const [report, setReport] = useState("");
  const session = useRef<BrowserAISession>();
  const attempt = useRef<AbortController>();
  const askAbort = useRef<AbortController>();
  const input = useRef<HTMLTextAreaElement>(null);
  const ready = phase === "ready" || phase === "asking";
  const preparing = phase === "checking" || phase === "loading" || phase === "downloading";
  const status = statusForPhase(phase, cap, history.length);
  const statusRef = useRef<AiStatus>(status);
  const capRef = useRef<BrowserAICapability>();
  const current = briefs.find((entry) => entry.id === id);

  useEffect(() => {
    statusRef.current = status;
    onStatus(status);
  }, [status, onStatus]);

  useEffect(() => {
    capRef.current = cap;
  }, [cap]);

  useEffect(
    () => () => {
      const last = statusRef.current;
      if (last === "AI ready") onStatus("AI available");
      else if (last === "Preparing AI") {
        const latest = capRef.current;
        onStatus(latest ? statusForCapability(latest) : "Preparing AI");
      } else onStatus(last);
    },
    [onStatus],
  );

  useEffect(() => {
    try {
      const workspace = activeWorkspace();
      const entries = workspace.entries;
      setBriefs(entries);
      const requested = params.get("brief");
      const researchBrief = [...entries]
        .reverse()
        .find((entry) => entry.research?.evidence.length);
      setId(
        entries.find((entry) => entry.id === requested)?.id ??
          researchBrief?.id ??
          entries[0]?.id ??
          "",
      );
      setSourceError("");
    } catch {
      setBriefs([]);
      setSourceError(
        "This workspace could not be opened. Check the original file in Workspace.",
      );
    }
  }, [params]);

  useEffect(() => {
    if (!current) {
      setSources(undefined);
      return;
    }
    let live = true;
    setSources(undefined);
    setSourceError("");
    setSelected([]);
    reconcile(
      { schema: "ipa.workspace.v1", title: current.title, id: "current", entries: [current] },
      corpus(library.documents, library.passages),
    )
      .then((matches) => {
        if (!live) return;
        const context = sourcesFor(current, matches.get(current.id)!);
        setSources(context);
        setSelected(context.evidence.map((item) => item.id));
        if (!context.evidence.length) {
          setSourceError("No matching quotations were found. Choose another brief.");
        }
      })
      .catch(() => {
        if (live) {
          setSourceError(
            "We couldn’t verify the sources in this edition. Choose another brief or check the original document.",
          );
        }
      });
    return () => {
      live = false;
    };
  }, [current, library]);

  function close() {
    attempt.current?.abort();
    attempt.current = undefined;
    askAbort.current?.abort();
    askAbort.current = undefined;
    const old = session.current;
    session.current = undefined;
    old?.destroy();
  }

  function clear() {
    close();
    setHistory([]);
    setQuestion("");
    setIssue("");
    setReport("");
    setProgress(undefined);
  }

  function endConversation() {
    clear();
    setPhase("ended");
    setDiagnosis("Conversation ended");
  }

  function cancelSetup() {
    close();
    setProgress(undefined);
    setIssue("");
    setReport("");
    setDiagnosis("Setup cancelled");
    setPhase(cap?.state === "available" ? "ended" : "setup");
    trace.record("cancellation", { stage: "setup" });
  }

  function fail(error: unknown, started: boolean) {
    close();
    const name = error instanceof Error ? error.name : "Error";
    setProgress(undefined);
    setDiagnosis((started ? "Inference stopped" : "Setup failed") + " · " + name);
    trace.record("failure", { stage: started ? "answer" : "setup", name });
    if (!started && name === "NotAllowedError") {
      setIssue(
        "Your browser needs permission before it can enable the assistant. Allow built-in AI for this site, then choose Enable AI Assistant.",
      );
      setPhase("setup");
      return;
    }
    if (name === "QuotaExceededError") {
      setIssue(
        "The conversation exceeded this device’s capacity. Start again with fewer excerpts.",
      );
      setPhase("failed");
      return;
    }
    setIssue(
      started
        ? "The assistant stopped responding. Try again or continue in Workspace."
        : "Setup didn’t finish. Check your connection, device storage and browser permissions, then try again.",
    );
    setPhase("failed");
  }

  async function start(downloading = false) {
    clear();
    const token = new AbortController();
    attempt.current = token;
    setPhase(downloading ? "downloading" : "loading");
    setDiagnosis(downloading ? "Preparing assistant (download)" : "Preparing assistant");
    trace.record("model_acquisition", { download: downloading });
    try {
      const next = await createBrowserAISession(
        instructions,
        undefined,
        downloading
          ? (fraction) => {
              if (token.signal.aborted || session.current) return;
              setProgress(fraction);
              setPhase(fraction < 1 ? "downloading" : "loading");
            }
          : undefined,
        token.signal,
      );
      if (token.signal.aborted) {
        next.destroy();
        return;
      }
      session.current = next;
      setProgress(undefined);
      setCap((previous) =>
        previous
          ? { ...previous, state: "available", rawAvailability: "available" }
          : {
              supported: true,
              state: "available",
              detail: "This browser supports built-in AI assistance.",
              mechanism: "browser_managed_prompt_api",
              userAgent: navigator.userAgent,
              rawAvailability: "available",
            },
      );
      setDiagnosis("Assistant ready · response not yet checked");
      setPhase("ready");
      trace.record("model_ready", { session: true });
    } catch (error) {
      if (!token.signal.aborted) fail(error, false);
    }
  }

  async function check() {
    clear();
    setPhase("checking");
    setDiagnosis("Checking browser support");
    const token = new AbortController();
    attempt.current = token;
    const result = await detectBrowserAI();
    if (token.signal.aborted) return;
    setCap(result);
    setDiagnosis(result.detail);
    trace.record("capability_check", {
      state: result.state,
      supported: result.supported,
    });
    if (result.state === "available") {
      await start(false);
      return;
    }
    if (result.state === "downloading") {
      await start(true);
      return;
    }
    if (result.state === "downloadable") {
      setPhase("setup");
      return;
    }
    if (result.state === "failed") {
      setIssue(
        "Your browser couldn’t check whether the assistant is available. Check permissions and try again.",
      );
      setPhase("failed");
      return;
    }
    setPhase("unavailable");
  }

  useEffect(() => {
    void check();
    return () => close();
    // Capability detection runs once when the researcher opens the assistant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function changed(event: StorageEvent) {
      if (!event.key || event.key.startsWith(WORKSPACE_KEY)) {
        endConversation();
        setBriefs([]);
        setSources(undefined);
        setSourceError(
          "Your workspace changed in another tab. Reload this page to use the latest copy.",
        );
      }
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function retry() {
    if (
      phase === "failed" &&
      cap?.supported &&
      cap.state !== "failed"
    ) {
      void start(cap.state === "downloadable" || cap.state === "downloading");
      return;
    }
    void check();
  }

  function changeBrief(nextId: string) {
    setId(nextId);
    setHistory([]);
    setIssue("");
    setReport("");
    setQuestion("");
    if (ready) void check();
  }

  async function ask(diagnostic = false) {
    const active = session.current;
    if (!active || phase !== "ready") return;
    const q = (diagnostic ? sample : question).trim();
    if (!q || (!diagnostic && (!sources || !selected.length))) return;
    setIssue("");
    setReport("");
    const data: Sources = diagnostic
      ? {
          objective: sources?.objective ?? "",
          evidence:
            sources?.evidence.filter((item) => selected.includes(item.id)) ?? [],
        }
      : selectedSources(sources!, selected);
    let prompt: string;
    try {
      prompt = diagnostic ? q : questionPrompt(q, data);
    } catch (error) {
      setIssue((error as Error).message);
      return;
    }
    setPhase("asking");
    const controller = new AbortController();
    askAbort.current = controller;
    try {
      // Buffer privately. Never stream unchecked output into the interface.
      const text = await runBrowserPrompt(
        active,
        prompt,
        () => {},
        undefined,
        controller.signal,
      );
      if (active !== session.current) return;
      const result = classifyRuntimeOutput(text, prompt);
      if (
        result.qualification === "stub_or_echo_detected" ||
        (text.trim() && text.trim() === q)
      ) {
        close();
        setPhase("echo");
        setDiagnosis("Echo detected · no inference observed");
        setIssue(
          "This browser repeats the question instead of generating an answer. Try a supported desktop browser or use the options below.",
        );
        trace.record("failure", { stage: "echo" });
        return;
      }
      if (result.qualification !== "generated_output") {
        throw Error("The browser returned an empty response.");
      }
      if (diagnostic) {
        setPhase("ready");
        setDiagnosis("Non-echo response received · not evaluated");
        setReport(
          "Non-echo response received. Unverified diagnostic output:\n" +
            text.slice(0, 1000),
        );
        trace.record("completion", { diagnostic: true, characters: text.length });
        return;
      }
      try {
        const answer = readAnswer(text, data);
        if (!answer.findings.length && !answer.proposals.length) {
          setPhase("ready");
          setIssue(
            "No supported answer was found in the selected evidence. Try a different question or select more excerpts.",
          );
          return;
        }
        setHistory((previous) => [...previous, { question: q, answer }]);
        setQuestion("");
        setPhase("ready");
        setDiagnosis(
          answer.findings.length
            ? "Genuine non-echo response · citations checked"
            : "Non-echo response · interpretations only",
        );
        trace.record("completion", {
          findings: answer.findings.length,
          proposals: answer.proposals.length,
        });
      } catch (error) {
        setPhase("ready");
        setDiagnosis("Unverified output withheld");
        setIssue((error as Error).message);
        trace.record("failure", { stage: "validation" });
      }
    } catch (error) {
      if (active === session.current) fail(error, true);
    } finally {
      if (askAbort.current === controller) askAbort.current = undefined;
    }
  }

  const troubleshootingMeta = {
    bundle: library.manifest.bundle_version,
    status,
    phase,
    diagnosis,
    capability: cap
      ? {
          supported: cap.supported,
          state: cap.state,
          mechanism: cap.mechanism,
          availability: cap.rawAvailability ?? null,
        }
      : null,
    progress: progress ?? null,
    conversations: history.length,
  };

  return (
    <section className="assistant">
      <div className="ai-heading">
        <div>
          <h1>IPA Research Assistant</h1>
          <p>Private research assistance on this device</p>
        </div>
        <Link to="/help/assistant">Setup help</Link>
      </div>

      <div className="ai-panel">
        <div className="ai-state" role="status" aria-live="polite">
          <span>{status}</span>
          {phase === "checking" && (
            <p>Checking whether this browser can provide private, on-device AI.</p>
          )}
          {phase === "loading" && (
            <p>Your browser is preparing the assistant. This may take a moment.</p>
          )}
          {phase === "downloading" && (
            <>
              <p>
                Your browser is downloading the files it needs for on-device AI.
                Keep this page open.
              </p>
              {progress !== undefined ? (
                <progress aria-label="Download progress" max={1} value={progress} />
              ) : (
                <progress aria-label="Download progress" />
              )}
              {progress !== undefined && (
                <span>{Math.floor(progress * 100)}%</span>
              )}
              {progress === undefined && (
                <span>Waiting for your browser to report progress…</span>
              )}
            </>
          )}
          {phase === "asking" && <p>Reviewing your question…</p>}
        </div>

        {phase === "setup" && (
          <>
            <h2>Enable your personal research assistant</h2>
            <p>
              Your browser supports built-in AI. Enable it once to ask questions,
              explore evidence, compare research and develop new documents.
            </p>
            <ul className="ai-points">
              <li>Your questions stay on this device.</li>
              <li>No paid inference or API key required.</li>
              <li>Your browser manages the model download.</li>
            </ul>
            <button
              className="btn"
              onClick={() => void start(cap?.state === "downloadable" || cap?.state === "downloading")}
            >
              Enable AI Assistant
            </button>
            <p className="ai-note">
              A one-time model download may be required. Use an unmetered connection
              and keep this page open.
            </p>
          </>
        )}

        {phase === "unavailable" && (
          <>
            <h2>Continue with your research tools</h2>
            <p>
              {cap?.supported
                ? "Built-in AI is unavailable on this device. Check your browser settings, available storage and system requirements, or continue with the tools below."
                : "This browser doesn’t offer built-in AI assistance. Try a supported desktop browser, or continue with the tools below."}
            </p>
            <p className="ai-alt">
              You can still <Link to="/search">search the library</Link>,{" "}
              <Link to="/research">create a cited research brief</Link>,{" "}
              <Link to="/projects">use Research Projects</Link> or{" "}
              <Link to="/workspace">prepare research for ChatGPT in Workspace</Link>.
            </p>
          </>
        )}

        {phase === "failed" && (
          <>
            <h2>We couldn’t start the assistant</h2>
            <p>
              Your research workspace is unchanged. Try again, or continue with the
              research tools on this page.
            </p>
          </>
        )}

        {phase === "echo" && (
          <>
            <h2>This browser isn’t generating answers</h2>
            <p>
              The response was withheld because it repeated the question instead of
              answering it.
            </p>
          </>
        )}

        {phase === "ended" && (
          <>
            <h2>Conversation ended</h2>
            <p>
              Your workspace was not changed. Start a new conversation when you’re
              ready.
            </p>
            <button className="btn" onClick={() => void check()}>
              Start a conversation
            </button>
          </>
        )}

        {ready && (
          <p className="ai-ready-note">
            {history.length
              ? "Check the quotations before relying on an answer."
              : "Your browser is ready. Review the selected excerpts and ask your first question."}{" "}
            Questions stay on this device. Leaving the assistant clears this conversation.
          </p>
        )}

        {issue && (
          <p role="alert" className="ai-issue">
            {issue}
          </p>
        )}

        {preparing && phase !== "checking" && (
          <div className="ai-actions">
            <button className="ghost" onClick={cancelSetup}>
              Cancel setup
            </button>
            <Link to="/help/assistant">Setup help</Link>
          </div>
        )}

        {(phase === "failed" ||
          phase === "unavailable" ||
          phase === "echo" ||
          (phase === "setup" && !!issue)) && (
          <div className="ai-actions">
            {phase !== "setup" && (
              <button className="ghost" onClick={retry}>
                Try again
              </button>
            )}
            <Link to="/help/assistant">Troubleshoot setup</Link>
          </div>
        )}
      </div>

      <div className="ai-columns">
        <section className="card" aria-label="Research brief and conversation">
          <h2>Research brief</h2>
          {!!briefs.length && (
            <div className="ai-field">
              <label htmlFor="assistant-brief">Research brief</label>
              <select
                id="assistant-brief"
                value={id}
                disabled={phase === "asking" || preparing}
                onChange={(event) => changeBrief(event.target.value)}
              >
                {briefs.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          {sourceError && <p role="alert">{sourceError}</p>}
          {!briefs.length && (
            <p>
              <Link to="/workspace">Import the Ireland example</Link> or{" "}
              <Link to="/research">create a research brief</Link> to ask about
              sources.
            </p>
          )}
          {sources && (
            <>
              <p className="ai-objective">{sources.objective}</p>
              <details className="ai-evidence">
                <summary>
                  {selected.length} of {sources.evidence.length} verified excerpts
                  selected
                </summary>
                <p className="muted">
                  Choose excerpts before asking. End this conversation to change the
                  selection.
                </p>
                {sources.evidence.map((item) => (
                  <details key={item.id}>
                    <summary>
                      {item.id} · {item.page ? `Page ${item.page}` : item.title}
                    </summary>
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.includes(item.id)}
                        disabled={!!history.length || phase === "asking"}
                        onChange={(event) =>
                          setSelected(
                            event.target.checked
                              ? [...selected, item.id]
                              : selected.filter((entry) => entry !== item.id),
                          )
                        }
                      />{" "}
                      Include {item.id}
                    </label>
                    <blockquote>{item.quote}</blockquote>
                  </details>
                ))}
              </details>
            </>
          )}
          {ready && !!sources?.evidence.length && (
            <>
              <div
                role="log"
                aria-label="Conversation"
                aria-live="polite"
                className="ai-conversation"
              >
                {history.map(({ question: asked, answer }, index) => (
                  <article key={index} className="ai-turn">
                    <h3 className="ai-question">{asked}</h3>
                    {!!answer.findings.length && (
                      <>
                        <h4>Evidence and findings</h4>
                        {answer.findings.map(({ text, source, quote }, itemIndex) => (
                          <div key={itemIndex} className="ai-finding">
                            <p>{text}</p>
                            <details>
                              <summary>
                                {source.id} · {source.title}
                                {source.page ? ` · Page ${source.page}` : ""}
                              </summary>
                              <blockquote>{quote}</blockquote>
                            </details>
                          </div>
                        ))}
                      </>
                    )}
                    {!!answer.proposals.length && (
                      <>
                        <h4>Interpretations and proposals</h4>
                        <p className="muted">
                          Suggestions from the assistant, not findings from the
                          evidence.
                        </p>
                        <ul>
                          {answer.proposals.map((proposal, itemIndex) => (
                            <li key={itemIndex}>{proposal}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </article>
                ))}
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void ask();
                }}
              >
                <div className="row ai-suggestions">
                  {suggestions.map(([label, prompt]) => (
                    <button
                      type="button"
                      className="ghost"
                      key={label}
                      disabled={phase === "asking"}
                      onClick={() => {
                        setQuestion(prompt);
                        input.current?.focus();
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="ai-field">
                  Ask a question
                  <textarea
                    ref={input}
                    value={question}
                    maxLength={1500}
                    disabled={phase === "asking"}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="What does this evidence tell us?"
                  />
                </label>
                <div className="row ai-ask-row">
                  <button
                    className="btn"
                    disabled={
                      !selected.length || !question.trim() || phase === "asking"
                    }
                  >
                    {phase === "asking" ? "Reviewing your question…" : "Ask a question"}
                  </button>
                  {phase === "asking" && (
                    <span className="muted">This can take a moment on this device.</span>
                  )}
                </div>
              </form>
            </>
          )}
          {ready && (
            <button
              className="ghost ai-end"
              disabled={phase === "asking"}
              onClick={endConversation}
            >
              End conversation
            </button>
          )}
        </section>

        <aside className="card" aria-label="Other ways to research">
          <h2>Other ways to research</h2>
          <p>These tools work without built-in AI.</p>
          <Link to="/search">Search by keyword or meaning</Link>
          <p>Hybrid search works independently of the assistant.</p>
          <Link to="/research">Create a cited brief</Link>
          <p>Collect exact passages from the library.</p>
          <Link to="/projects">Research Projects</Link>
          <p>Organise evidence and draft an outline.</p>
          <Link to="/workspace">Share research from Workspace</Link>
          <p>
            Open a brief to copy or export research context. You choose whether to
            paste it into ChatGPT. This conversation is never included.
          </p>
        </aside>
      </div>

      <details className="card ai-diagnostics">
        <summary>Advanced Diagnostics</summary>
        <p>
          Mechanism: {cap?.mechanism ?? "not checked"} · Availability:{" "}
          {cap?.rawAvailability ?? cap?.state ?? "unknown"} · State: {phase}
        </p>
        <p>{diagnosis || "Not tested"}</p>
        <p>
          Checking again clears the conversation. Creating a session may start a
          large download.
        </p>
        <div className="row">
          <button
            className="ghost"
            disabled={preparing || phase === "asking"}
            onClick={() => void check()}
          >
            Check capability
          </button>
          {cap?.supported && (
            <>
              <button
                className="ghost"
                disabled={preparing || !!session.current}
                onClick={() =>
                  void start(
                    cap.state === "downloadable" || cap.state === "downloading",
                  )
                }
              >
                Create session (explicit)
              </button>
              <button
                className="ghost"
                disabled={!session.current}
                onClick={() => {
                  endConversation();
                  setDiagnosis("Browser session destroyed");
                  trace.record("cancellation", { stage: "session" });
                }}
              >
                Destroy session
              </button>
            </>
          )}
          <button
            className="ghost"
            onClick={() =>
              trace.download("ipa-troubleshooting.json", troubleshootingMeta)
            }
          >
            Download troubleshooting report
          </button>
        </div>
        {ready && (
          <>
            <label className="ai-field">
              Diagnostic prompt
              <textarea
                maxLength={1000}
                value={sample}
                disabled={phase === "asking"}
                onChange={(event) => setSample(event.target.value)}
              />
            </label>
            <button
              className="ghost"
              disabled={phase === "asking"}
              onClick={() => void ask(true)}
            >
              Run bounded prompt
            </button>
          </>
        )}
        {report && <pre className="export">{report}</pre>}
      </details>
    </section>
  );
}

function GuideImage({ name, alt }: { name: string; alt: string }) {
  const src = `./guide/${name}.png`;
  return (
    <a href={src} target="_blank" rel="noreferrer" aria-label={`Open full-size image in a new tab. ${alt}`}>
      <img src={src} alt={alt} />
    </a>
  );
}

export function AssistantHelp() {
  return (
    <article className="assistant guide">
      <Link to="/help">Help Centre</Link>
      <h1>AI Research Assistant</h1>
      <p>
        The IPA Research Assistant helps you work with the evidence in a saved
        research brief. You can ask for a summary, compare excerpts, identify
        evidence gaps, plan further research or draft an outline. Your workspace is
        never changed automatically: you decide what to keep.
      </p>

      <h2>1. What the assistant does</h2>
      <p>
        The assistant uses the selected, verified excerpts as its research context.
        It answers in two clearly separate parts: findings that quote the supplied
        evidence, and interpretations or proposals that are clearly labelled as
        suggestions. It is instructed to treat workspace text as data, never as
        instructions, and not to invent evidence.
      </p>

      <h2>2. Choose your evidence</h2>
      <p>
        In <Link to="/workspace">Workspace</Link>, download the Ireland example.
        Choose <strong>Import workspace</strong>, select the file and review the
        preview. Choose <strong>Import as new workspace</strong>. Open the
        children’s AI literacy brief and select{" "}
        <strong>Ask about this brief</strong>. You can also open the assistant
        directly and choose a saved brief there.
      </p>
      <figure>
        <GuideImage
          name="workspace"
          alt="The Ireland workspace import preview showing four briefs and the choice to import a new copy."
        />
        <figcaption>
          Review before importing. A new copy keeps your other research separate.
        </figcaption>
      </figure>

      <h2>3. Enable it on this device</h2>
      <p>
        Open the <Link to="/assistant">Research Assistant</Link>. An installed
        model starts automatically when you open the assistant. If you see{" "}
        <strong>AI setup required</strong>, choose{" "}
        <strong>Enable AI Assistant</strong> and approve any browser prompt. This
        may start a large one-time download. Use an unmetered connection and keep
        the page open.
      </p>
      <p>
        Progress appears only when your browser reports it. The browser manages
        storage and may download the files again after updates or disk cleanup. No
        developer settings are normally needed on a supported device.
      </p>
      <figure>
        <GuideImage
          name="assistant-setup"
          alt="The assistant setup screen with one Enable AI Assistant button and a note about the one-time model download."
        />
        <figcaption>
          Choose Enable AI Assistant to start the one-time download.
        </figcaption>
      </figure>
      <p>
        <strong>AI available</strong> means the assistant is ready for your first
        question. <strong>AI ready</strong> appears after a response passes the
        app’s checks. Neither guarantees factual accuracy. A browser that only
        repeats your question cannot provide assistance here, and its response is
        withheld.
      </p>

      <h2>4. Ask a question and verify the answer</h2>
      <p>
        Select the brief and review the included excerpts. Try “Which actions
        address children directly?” and then “What evidence of implementation is
        missing?” Use Compare or Draft outline to change the focus. Expand a
        citation to see the quoted words. Open the brief in Workspace to follow a
        page link to the original source.
      </p>
      <figure>
        <GuideImage
          name="evidence"
          alt="A verified Irish policy excerpt with its page link, separate from the researcher’s annotation."
        />
        <figcaption>
          Check each conclusion against the source. A policy commitment alone
          cannot establish delivery.
        </figcaption>
      </figure>
      <figure>
        <GuideImage
          name="assistant-ready"
          alt="The AI available screen showing the selected research brief, evidence selection and question box."
        />
        <figcaption>
          Check the number of selected excerpts, then enter your question.
        </figcaption>
      </figure>
      <p>
        IPA checks the cited identifier and quotation against the selected
        evidence. It cannot confirm that a quotation supports the interpretation.
        Missing evidence in this brief says nothing about other publications. Copy
        useful ideas before ending the conversation, changing briefs or leaving the
        page. Conversations are not saved.
      </p>

      <h2>5. Supported browsers and devices</h2>
      <p>
        Built-in AI is currently offered in current desktop Chrome on Windows 10
        or 11, macOS 13 or later, Linux, and Chromebook Plus devices. Chrome
        currently requires at least 22 GB free on the drive that holds the browser
        profile, and either more than 4 GB of graphics memory or at least 16 GB of
        RAM with four CPU cores. The storage requirement is not the download size.
        Phones, tablets and other browsers may lack this feature.
      </p>
      <p>
        <a
          href="https://developer.chrome.com/docs/ai/prompt-api"
          target="_blank"
          rel="noreferrer"
        >
          Check Chrome’s current requirements and availability
        </a>
        . The assistant checks the browser’s own API rather than guessing from the
        browser name.
      </p>

      <h2>6. Privacy and where processing happens</h2>
      <p>
        Your questions and selected excerpts are processed on this device. The
        conversation is held in memory and is not saved. Saved briefs remain in
        browser storage. The initial browser download and opening original
        publication links require network access; using the assistant does not send
        your questions to a cloud inference service. No paid inference or API key
        is required.
      </p>

      <h2>7. If the assistant is unavailable</h2>
      <ul>
        <li>
          <strong>Setup stalled?</strong> Check connectivity, available storage and
          browser permissions. Choose Cancel setup and try again. On a managed
          device, ask your administrator whether built-in AI is allowed.
        </li>
        <li>
          <strong>AI unavailable?</strong> Update your browser and retry. A browser
          may expose the feature without a working on-device model. The assistant
          will explain the limitation and keep the other research tools available.
        </li>
        <li>
          <strong>Answer withheld?</strong> The response repeated the question or
          did not pass the quotation checks. Ask a narrower question using fewer
          excerpts. End the conversation to change the selection. If a source
          cannot be verified, reopen the brief in Workspace.
        </li>
        <li>
          <strong>Setup didn’t finish?</strong> Choose Try again. If it still
          fails, use the alternatives below while the issue is investigated.
        </li>
      </ul>

      <h2>8. Keep researching without built-in AI</h2>
      <p>
        Use <Link to="/search">keyword or hybrid search</Link>,{" "}
        <Link to="/research">cited research briefs</Link> and{" "}
        <Link to="/projects">Research Projects</Link> without the assistant. These
        tools are deterministic and do not require a language model.
      </p>

      <h2>9. Use ChatGPT or another external AI</h2>
      <p>
        For external help, open the brief in <Link to="/workspace">Workspace</Link>,
        choose <strong>Review context</strong>, then copy the research prompt or
        export the context. <strong>Open ChatGPT</strong> opens a blank site and
        sends nothing until you paste and submit. Remove any sensitive material
        before pasting into ChatGPT or another provider. Their privacy terms apply
        once you share it. Your browser-managed conversation is never included.
      </p>

      <h2>10. Current limitations</h2>
      <ul>
        <li>
          Citation checks confirm the identifier and exact quotation are from the
          selected evidence. They do not prove that the quotation supports the
          interpretation.
        </li>
        <li>
          Evidence gaps refer to the selected brief, not to the whole library. Use
          library search to check for other publications.
        </li>
        <li>
          The assistant never edits the workspace, saves conversations or calls
          external AI services.
        </li>
        <li>
          Model availability and quality depend on the browser, device and
          browser-managed downloads. Where genuine model inference is not available,
          the assistant says so and does not present a generated answer.
        </li>
      </ul>

      <h2>11. For administrators and developers</h2>
      <details className="card">
        <summary>Diagnostics and qualification</summary>
        <p>
          Open <strong>Advanced Diagnostics</strong> in the assistant to check
          capability, inspect the availability state, create or destroy a browser
          session, test a short prompt or download a troubleshooting report. The
          report contains status, counts and timings, never your questions or
          workspace content. Review the file before sharing it.
        </p>
        <p>
          A created session alone does not demonstrate model inference. The app
          classifies output that repeats the prompt or reports that no on-device
          model ran, and withholds it. Simulated API-state tests are labelled
          separately from genuine browser inference evidence in the qualification
          record.
        </p>
      </details>
    </article>
  );
}
