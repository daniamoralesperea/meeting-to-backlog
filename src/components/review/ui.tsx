import type { Story } from "@/lib/extraction/schema";
import type { QuoteStatus } from "@/lib/extraction/verify";
import { PRIORITY_LABEL } from "@/lib/format";
import type { StoryStatus } from "@/lib/session/types";

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "accent" | "approve" | "discard" | "warn" }) {
  const tones = {
    neutral: "bg-background text-muted border-line",
    accent: "bg-accent-soft text-accent border-transparent",
    approve: "bg-approve-soft text-approve border-transparent",
    discard: "bg-discard-soft text-discard border-transparent",
    warn: "bg-warn-soft text-warn border-transparent",
  };
  return <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function PriorityBadge({ priority }: { priority: Story["priority"] }) {
  const tone = priority === "must" ? "accent" : priority === "wont" ? "neutral" : "neutral";
  return <Badge tone={tone}>{PRIORITY_LABEL[priority]}</Badge>;
}

export function QuoteBadge({ status }: { status: QuoteStatus }) {
  if (status === "verified") return <Badge tone="approve">Quote verified</Badge>;
  if (status === "close") return <Badge tone="warn">Quote paraphrased</Badge>;
  return <Badge tone="discard">Quote not found</Badge>;
}

export function StatusIcon({ status }: { status: StoryStatus }) {
  if (status === "approved") {
    return (
      <span aria-label="Approved" className="grid size-5 shrink-0 place-items-center rounded-full bg-approve text-[11px] text-white">
        ✓
      </span>
    );
  }
  if (status === "discarded") {
    return (
      <span aria-label="Discarded" className="grid size-5 shrink-0 place-items-center rounded-full bg-discard text-[11px] text-white">
        ✕
      </span>
    );
  }
  return <span aria-label="Pending review" className="size-5 shrink-0 rounded-full border-2 border-line" />;
}
