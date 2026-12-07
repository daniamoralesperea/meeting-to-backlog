"use client";

import type { AcceptanceCriterion, Story } from "@/lib/extraction/schema";
import { editableFields, isEdited } from "@/lib/extraction/review";
import { openValues, PRIORITY_LABEL } from "@/lib/format";
import type { ReviewStory } from "@/lib/session/types";
import { Badge, QuoteBadge } from "./ui";

const INVEST_LABEL = {
  too_large: "May be too large",
  not_independent: "Depends on other stories",
  not_testable: "Hard to test",
  unclear_value: "Value unclear",
};

// 16px text on phones so iOS Safari does not zoom in when a field gets focus.
const field = "w-full rounded-md border border-line bg-surface px-3 py-2 text-base leading-relaxed focus:border-accent sm:text-sm";
// Text areas grow with their content where the browser supports it, so long criteria are never cut off.
const area = `${field} field-sizing-content`;

export function StoryEditor({
  story,
  onChange,
  onDecision,
  onShowBlocker,
}: {
  story: ReviewStory;
  onChange: (patch: Partial<ReviewStory>) => void;
  onDecision: (status: ReviewStory["status"]) => void;
  onShowBlocker: (id: string) => void;
}) {
  const edited = isEdited(story);

  const setCriterion = (index: number, patch: Partial<AcceptanceCriterion>) =>
    onChange({ acceptanceCriteria: story.acceptanceCriteria.map((ac, i) => (i === index ? { ...ac, ...patch } : ac)) });

  return (
    <article aria-label={`Story ${story.id}`} className="rounded-xl border border-line bg-surface">
      <header className="border-b border-line p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted">{story.id}</span>
          <QuoteBadge status={story.quoteCheck.status} />
          {story.investConcerns.map((c) => (
            <Badge key={c} tone="warn">
              {INVEST_LABEL[c]}
            </Badge>
          ))}
          {edited && <Badge tone="accent">Edited</Badge>}
          {story.status === "approved" && <Badge tone="approve">Approved</Badge>}
          {story.status === "discarded" && <Badge tone="discard">Discarded</Badge>}
        </div>
        <input
          aria-label="Story title"
          value={story.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="mt-3 w-full rounded-md border border-transparent px-1 py-0.5 text-lg font-semibold tracking-tight hover:border-line focus:border-accent sm:text-xl"
        />
      </header>

      <div className="space-y-5 p-4 sm:p-5">
        {story.quoteCheck.status === "not_found" && (
          <p className="rounded-md bg-discard-soft px-3 py-2 text-sm text-discard">
            The supporting quote does not appear in the transcript. Check the evidence before approving.
          </p>
        )}
        {story.splitSuggestion && (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
            <span className="font-medium">Split suggestion:</span> {story.splitSuggestion}
          </p>
        )}
        {story.blockedByQuestionIds.length === 0 && openValues(story).length > 0 && (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
            This story has an open value ({openValues(story).join(", ")}) but no linked question. Confirm it with
            stakeholders before sprint planning.
          </p>
        )}
        {story.blockedByQuestionIds.length > 0 && (
          <p className="text-sm text-muted">
            Blocked by{" "}
            {story.blockedByQuestionIds.map((id, i) => (
              <span key={id}>
                {i > 0 && ", "}
                <button onClick={() => onShowBlocker(id)} className="font-mono text-accent underline-offset-2 hover:underline">
                  {id}
                </button>
              </span>
            ))}
            . Resolve before sprint planning.
          </p>
        )}

        <div className="grid gap-3">
          <label className="grid gap-1 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">As a</span>
            <input value={story.asA} onChange={(e) => onChange({ asA: e.target.value })} className={field} />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">I want</span>
            <textarea rows={2} value={story.iWant} onChange={(e) => onChange({ iWant: e.target.value })} className={area} />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">So that</span>
            <textarea rows={2} value={story.soThat} onChange={(e) => onChange({ soThat: e.target.value })} className={area} />
          </label>
        </div>

        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted">Acceptance criteria</legend>
          <ol className="mt-2 space-y-2">
            {story.acceptanceCriteria.map((ac, i) => (
              <li key={i} className="rounded-lg border border-line p-3">
                <div className="grid gap-2 text-sm">
                  {(["given", "when", "then"] as const).map((part) => (
                    <label key={part} className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-2 sm:grid-cols-[52px_minmax(0,1fr)]">
                      <span className="pt-2 text-xs font-semibold capitalize text-accent">{part}</span>
                      <textarea
                        rows={1}
                        value={ac[part]}
                        onChange={(e) => setCriterion(i, { [part]: e.target.value })}
                        className={`${area} resize-y py-1.5`}
                      />
                    </label>
                  ))}
                </div>
                <button
                  onClick={() => onChange({ acceptanceCriteria: story.acceptanceCriteria.filter((_, j) => j !== i) })}
                  className="mt-2 text-xs text-muted hover:text-discard"
                >
                  Remove criterion
                </button>
              </li>
            ))}
          </ol>
          <button
            onClick={() => onChange({ acceptanceCriteria: [...story.acceptanceCriteria, { given: "", when: "", then: "" }] })}
            className="mt-2 text-sm font-medium text-accent"
          >
            + Add criterion
          </button>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
          <label className="grid gap-1 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">Priority</span>
            <select
              value={story.priority}
              onChange={(e) => onChange({ priority: e.target.value as Story["priority"] })}
              className={field}
            >
              {Object.entries(PRIORITY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">Why Claude suggested it</span>
            <p className="mt-1.5 text-muted">{story.priorityRationale}</p>
          </div>
        </div>

        {story.requirementIds.length > 0 && (
          <p className="text-sm text-muted">
            Implements <span className="font-mono">{story.requirementIds.join(", ")}</span>
          </p>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
        <div className="text-xs text-muted">
          {edited ? (
            <button onClick={() => onChange(editableFields(story.original))} className="hover:text-foreground">
              Reset to Claude’s draft
            </button>
          ) : (
            <span className="hidden lg:inline">
              Shortcuts: <kbd className="font-mono">A</kbd> approve · <kbd className="font-mono">D</kbd> discard ·{" "}
              <kbd className="font-mono">J</kbd>/<kbd className="font-mono">K</kbd> next/previous
            </span>
          )}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            onClick={() => onDecision(story.status === "discarded" ? "pending" : "discarded")}
            className="flex-1 rounded-md border border-line px-4 py-2.5 text-sm font-medium hover:border-discard hover:text-discard sm:flex-none sm:py-2"
          >
            {story.status === "discarded" ? "Restore" : "Discard"}
          </button>
          <button
            onClick={() => onDecision(story.status === "approved" ? "pending" : "approved")}
            className={`flex-1 rounded-md px-4 py-2.5 text-sm font-medium text-white sm:flex-none sm:py-2 ${story.status === "approved" ? "bg-muted" : "bg-approve"}`}
          >
            {story.status === "approved" ? "Undo approval" : edited ? "Approve with edits" : "Approve"}
          </button>
        </div>
      </footer>
    </article>
  );
}
