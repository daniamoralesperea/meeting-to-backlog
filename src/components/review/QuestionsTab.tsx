"use client";

import type { ReviewedExtraction } from "@/lib/session/types";
import type { Evidence } from "./EvidencePanel";
import { Badge, QuoteBadge } from "./ui";

function StoryLinks({ ids, onOpenStory }: { ids: string[]; onOpenStory: (id: string) => void }) {
  if (ids.length === 0) return null;
  return (
    <p className="mt-2 text-xs text-muted">
      Affects{" "}
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && ", "}
          <button onClick={() => onOpenStory(id)} className="font-mono text-accent hover:underline">
            {id}
          </button>
        </span>
      ))}
    </p>
  );
}

export function QuestionsTab({
  extraction,
  highlightId,
  onEvidence,
  onOpenStory,
  onCopy,
  copied,
}: {
  extraction: ReviewedExtraction;
  highlightId: string | null;
  onEvidence: (e: Evidence) => void;
  onOpenStory: (id: string) => void;
  onCopy: () => void;
  copied: boolean;
}) {
  const card = (id: string) =>
    `block w-full rounded-lg border bg-surface p-4 text-left ${highlightId === id ? "border-accent ring-2 ring-accent/20" : "border-line hover:border-accent"}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 rounded-lg bg-accent-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          {extraction.openQuestions.length} questions and {extraction.contradictions.length} decisions to take back to stakeholders.
        </p>
        <button onClick={onCopy} className="shrink-0 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white">
          {copied ? "Copied" : "Copy follow-up email"}
        </button>
      </div>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Contradictions ({extraction.contradictions.length})</h2>
        <div className="mt-3 space-y-3">
          {extraction.contradictions.map((c) => (
            <div key={c.id} id={c.id} className={card(c.id)}>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted">{c.id}</span>
                <span className="font-medium">{c.topic}</span>
              </div>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {c.statements.map((st, i) => (
                  <button
                    key={i}
                    onClick={() => onEvidence({ label: `${c.id} · ${st.speaker}`, segmentIds: [st.segmentId], quote: st.quote })}
                    className="rounded-md border border-line p-3 text-left text-sm hover:border-accent"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium">{st.speaker}</span>
                      {st.status !== "verified" && <QuoteBadge status={st.status} />}
                    </span>
                    <span className="mt-1 block text-muted">“{st.quote}”</span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm">
                <span className="font-medium">Decision needed:</span> {c.questionToResolve}
              </p>
              <StoryLinks ids={c.relatedStoryIds} onOpenStory={onOpenStory} />
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Open questions ({extraction.openQuestions.length})</h2>
        <div className="mt-3 space-y-3">
          {extraction.openQuestions.map((q) => (
            <div
              key={q.id}
              id={q.id}
              role="button"
              tabIndex={0}
              onClick={() => q.quoteCheck && onEvidence({ label: `${q.id} · ${q.question}`, segmentIds: q.quoteCheck?.segmentIds ?? q.source.segmentIds, quote: q.source.quote })}
              className={card(q.id)}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted">{q.id}</span>
                <Badge>Ask: {q.askWho}</Badge>
                {q.quoteCheck && q.quoteCheck.status !== "verified" && <QuoteBadge status={q.quoteCheck.status} />}
              </div>
              <p className="mt-2 font-medium">{q.question}</p>
              <p className="mt-1 text-sm text-muted">{q.whyItMatters}</p>
              <StoryLinks ids={q.relatedStoryIds} onOpenStory={onOpenStory} />
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Assumptions to validate ({extraction.assumptions.length})</h2>
        <div className="mt-3 space-y-3">
          {extraction.assumptions.map((a) => (
            <div
              key={a.id}
              role="button"
              tabIndex={0}
              onClick={() => a.quoteCheck && onEvidence({ label: `${a.id} · ${a.assumption}`, segmentIds: a.quoteCheck?.segmentIds ?? a.source.segmentIds, quote: a.source.quote })}
              className={card(a.id)}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted">{a.id}</span>
                <Badge>Validate with: {a.validateWith}</Badge>
              </div>
              <p className="mt-2 font-medium">{a.assumption}</p>
              <p className="mt-1 text-sm text-muted">
                <span className="font-medium text-foreground">If wrong:</span> {a.riskIfWrong}
              </p>
              <StoryLinks ids={a.relatedStoryIds} onOpenStory={onOpenStory} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
