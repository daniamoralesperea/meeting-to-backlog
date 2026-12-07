"use client";

import type { ReviewedExtraction } from "@/lib/session/types";
import type { Evidence } from "./EvidencePanel";
import { Badge, QuoteBadge } from "./ui";

export function RequirementsTab({
  extraction,
  onEvidence,
}: {
  extraction: ReviewedExtraction;
  onEvidence: (e: Evidence) => void;
}) {
  const groups = [
    { title: "Functional", items: extraction.requirements.filter((r) => r.type === "functional") },
    { title: "Non-functional", items: extraction.requirements.filter((r) => r.type === "non_functional") },
  ];
  const storiesFor = (id: string) => extraction.stories.filter((s) => s.requirementIds.includes(id)).map((s) => s.id);

  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            {group.title} ({group.items.length})
          </h2>
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface">
            {group.items.map((r) => {
              const stories = storiesFor(r.id);
              return (
                <li key={r.id}>
                  <button
                    onClick={() => onEvidence({ label: `${r.id} · ${r.area}`, segmentIds: r.quoteCheck.segmentIds, quote: r.source.quote })}
                    className="grid w-full grid-cols-[64px_minmax(0,1fr)] gap-3 p-4 text-left hover:bg-background"
                  >
                    <span className="font-mono text-xs text-muted">{r.id}</span>
                    <span>
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge>{r.area}</Badge>
                        {r.quoteCheck.status !== "verified" && <QuoteBadge status={r.quoteCheck.status} />}
                        {stories.length === 0 && <Badge tone="warn">No story yet</Badge>}
                      </span>
                      <span className="mt-1.5 block text-sm">{r.statement}</span>
                      {stories.length > 0 && <span className="mt-1 block text-xs text-muted">Covered by {stories.join(", ")}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
