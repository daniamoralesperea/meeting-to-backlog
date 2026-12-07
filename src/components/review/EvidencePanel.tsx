"use client";

import { Fragment, useEffect, useRef } from "react";
import { formatTime } from "@/lib/transcript/parse";
import type { Transcript } from "@/lib/transcript/types";

export interface Evidence {
  label: string;
  segmentIds: string[];
  quote: string;
}

/** Wraps literal occurrences of the quote's fragments in <mark>. Falls back to highlighting the whole turn. */
function highlight(text: string, quote: string) {
  const fragments = quote
    .split(/\s*(?:…|\.\.\.)\s*/)
    .map((f) => f.trim().replace(/^["'“]|["'”.,]$/g, ""))
    .filter((f) => f.length > 3);
  const ranges: [number, number][] = [];
  const lower = text.toLowerCase().replace(/[’‘]/g, "'");
  for (const fragment of fragments) {
    const start = lower.indexOf(fragment.toLowerCase().replace(/[’‘]/g, "'"));
    if (start >= 0) ranges.push([start, start + fragment.length]);
  }
  if (ranges.length === 0) return text;
  ranges.sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([start, end], i) => {
    if (start < cursor) return;
    out.push(<Fragment key={`t${i}`}>{text.slice(cursor, start)}</Fragment>);
    out.push(
      <mark key={`m${i}`} className="rounded bg-warn-soft px-0.5 text-foreground">
        {text.slice(start, end)}
      </mark>,
    );
    cursor = end;
  });
  out.push(<Fragment key="rest">{text.slice(cursor)}</Fragment>);
  return out;
}

export function EvidencePanel({
  transcript,
  evidence,
  className = "",
  onClose,
}: {
  transcript: Transcript;
  evidence: Evidence | null;
  className?: string;
  /** Shows a close button, for the mobile bottom sheet. */
  onClose?: () => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const first = evidence?.segmentIds[0];

  useEffect(() => {
    if (!first || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-segment="${first}"]`);
    if (!el) return;
    const top = el.offsetTop - listRef.current.offsetTop - 80;
    listRef.current.scrollTo({ top, behavior: "smooth" });
  }, [first, evidence?.quote]);

  return (
    <section aria-label="Transcript evidence" className={`flex min-h-0 flex-col rounded-xl border border-line bg-surface ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Evidence</h2>
          <p className="mt-0.5 truncate text-xs text-muted">{evidence ? evidence.label : "Select an item to see where it came from."}</p>
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="Close evidence" className="-m-2 p-2 text-muted hover:text-foreground">
            ✕
          </button>
        )}
      </div>
      <ol ref={listRef} className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3 text-sm">
        {transcript.segments.map((s) => {
          const cited = evidence?.segmentIds.includes(s.id) ?? false;
          return (
            <li
              key={s.id}
              data-segment={s.id}
              className={`rounded-md px-3 py-2 ${cited ? "bg-accent-soft ring-1 ring-accent/30" : evidence ? "opacity-55" : ""}`}
            >
              <span className="font-mono text-[11px] text-muted">
                {s.id} {formatTime(s.startSec)}
              </span>
              <p className="mt-0.5 leading-relaxed">
                {s.speaker && <span className="font-medium">{s.speaker}: </span>}
                {cited && evidence ? highlight(s.text, evidence.quote) : s.text}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
