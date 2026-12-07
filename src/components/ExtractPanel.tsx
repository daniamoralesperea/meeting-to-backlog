"use client";

import { useState } from "react";
import type { ExtractionProgress } from "@/lib/extraction/run";
import type { Session } from "@/lib/session/types";
import { FORMAT_LABEL } from "@/lib/format";
import { formatTime } from "@/lib/transcript/parse";

type State =
  | { kind: "idle" }
  | { kind: "running"; startedAt: number; progress: ExtractionProgress | null }
  | { kind: "error"; message: string };

export function ExtractPanel({ session, onDone }: { session: Session; onDone: () => void }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [now, setNow] = useState(() => Date.now());
  const t = session.transcript;

  async function run() {
    const startedAt = Date.now();
    setState({ kind: "running", startedAt, progress: null });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    try {
      const res = await fetch(`/api/sessions/${session.id}/extract`, { method: "POST" });
      if (!res.body) throw new Error("No response from the server.");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line);
          if (event.type === "progress") setState({ kind: "running", startedAt, progress: event });
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "done") onDone();
        }
      }
    } catch (e) {
      setState({ kind: "error", message: e instanceof Error ? e.message : "Extraction failed." });
    } finally {
      clearInterval(timer);
    }
  }

  const elapsed = state.kind === "running" ? Math.max(0, Math.round((now - state.startedAt) / 1000)) : 0;
  const progress = state.kind === "running" ? state.progress : null;

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section className="space-y-6">
        <div>
          <p className="text-sm text-muted">{t.sourceName}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t.title ?? "Untitled meeting"}</h1>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {[
            ["Format", FORMAT_LABEL[t.format]],
            ["Speakers", String(t.attendees.length)],
            ["Turns", String(t.segments.length)],
            ["Words", t.wordCount.toLocaleString()],
            ["Length", t.durationSec ? formatTime(t.durationSec) : "—"],
            ["Data", session.isSample ? "Fictional sample" : "Your meeting"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-line bg-surface p-3">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-0.5 font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="rounded-xl border border-line bg-surface p-5">
          {state.kind !== "running" ? (
            <>
              <h2 className="font-semibold">Draft the backlog</h2>
              <p className="mt-1 text-sm text-muted">
                Claude reads the transcript and drafts requirements, stories, open questions, contradictions and
                assumptions. Nothing is sent to Jira or Azure DevOps until you approve it.
              </p>
              <button onClick={run} className="mt-4 w-full rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-white">
                {state.kind === "error" ? "Try again" : "Draft backlog with Claude"}
              </button>
              {state.kind === "error" && (
                <p role="alert" className="mt-3 rounded-md bg-discard-soft px-3 py-2 text-sm text-discard">
                  {state.message}
                </p>
              )}
            </>
          ) : (
            <div aria-live="polite">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Step {progress?.step ?? 1} of 2</p>
              <h2 className="mt-1 font-semibold">
                {(progress?.step ?? 1) === 1
                  ? progress?.phase === "writing"
                    ? "Drafting requirements and stories…"
                    : "Reading the meeting…"
                  : progress?.phase === "writing"
                    ? "Logging open questions and risks…"
                    : "Checking the draft against the transcript…"}
              </h2>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-accent-soft">
                <div
                  className={`h-full animate-pulse rounded-full bg-accent transition-all ${(progress?.step ?? 1) === 1 ? "w-1/3" : "w-2/3"}`}
                />
              </div>
              <ul className="mt-4 space-y-1 text-sm text-muted">
                <li>{progress?.requirements ?? 0} requirements</li>
                <li>{progress?.stories ?? 0} user stories</li>
                <li>{progress?.questions ?? 0} open questions</li>
                <li>{progress?.contradictions ?? 0} contradictions</li>
                <li>{progress?.assumptions ?? 0} assumptions</li>
              </ul>
              <p className="mt-3 text-xs text-muted">{elapsed}s · usually 2 to 4 minutes</p>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface">
        <h2 className="border-b border-line px-5 py-3 text-sm font-semibold">Transcript</h2>
        <ol className="max-h-[70vh] space-y-3 overflow-y-auto p-5 text-sm">
          {t.segments.map((s) => (
            <li key={s.id} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3">
              <span className="font-mono text-xs text-muted">
                {s.id}
                <br />
                {formatTime(s.startSec)}
              </span>
              <p>
                {s.speaker && <span className="font-medium">{s.speaker}: </span>}
                {s.text}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
