"use client";

import { isEdited } from "@/lib/extraction/review";
import { openValues } from "@/lib/format";
import type { ReviewStory } from "@/lib/session/types";
import { PriorityBadge, StatusIcon } from "./ui";

export function StoryList({
  stories,
  selectedId,
  onSelect,
}: {
  stories: ReviewStory[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ul aria-label="User stories" className="space-y-1.5">
      {stories.map((s) => {
        const flags = [
          s.quoteCheck.status !== "verified" && "Check quote",
          s.investConcerns.includes("too_large") && "Too large",
          s.blockedByQuestionIds.length > 0 && "Blocked",
          s.blockedByQuestionIds.length === 0 && openValues(s).length > 0 && "Open value",
        ].filter(Boolean) as string[];
        return (
          <li key={s.id}>
            <button
              onClick={() => onSelect(s.id)}
              aria-current={selectedId === s.id}
              className={`flex w-full gap-2.5 rounded-lg border px-3 py-2.5 text-left ${
                selectedId === s.id ? "border-accent bg-surface shadow-sm" : "border-transparent hover:border-line hover:bg-surface"
              }`}
            >
              <StatusIcon status={s.status} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-muted">{s.id}</span>
                  <PriorityBadge priority={s.priority} />
                  {isEdited(s) && <span className="text-[11px] text-accent">Edited</span>}
                </span>
                <span className={`mt-1 block text-sm leading-snug ${s.status === "discarded" ? "text-muted line-through" : "font-medium"}`}>
                  {s.title}
                </span>
                {flags.length > 0 && <span className="mt-1 block text-[11px] text-warn">{flags.join(" · ")}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
