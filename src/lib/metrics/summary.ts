import type { MetricEvent } from "./log";

/** Targets that put stories into a backlog. A Markdown export is a document, not a backlog. */
const BACKLOG_TARGETS = new Set(["jira", "azure-devops", "csv-jira", "csv-azure-devops"]);

export interface ReviewOutcome {
  drafted: number;
  approvedUnedited: number;
  approvedEdited: number;
  discarded: number;
  pending: number;
}

export interface MeetingRow {
  sessionId: string;
  createdAt: string | null;
  format: string | null;
  wordCount: number | null;
  draftSeconds: number | null;
  costUsd: number | null;
  stories: number | null;
  questions: number | null;
  contradictions: number | null;
  quotesVerified: number;
  quotesTotal: number;
  /** Review state at the latest delivery. Null until the meeting is sent or exported. */
  review: ReviewOutcome | null;
  /** Minutes from loading the transcript to the first backlog delivery. */
  minutesToBacklog: number | null;
  targets: string[];
}

export interface MetricsSummary {
  meetings: number;
  meetingsDelivered: number;
  medianMinutesToBacklog: number | null;
  storiesPerMeeting: number | null;
  review: ReviewOutcome;
  /** Share of drafted stories approved exactly as Claude wrote them, across delivered meetings. */
  approvedUneditedPct: number | null;
  quoteVerifiedPct: number | null;
  medianDraftSeconds: number | null;
  avgCostUsd: number | null;
  failedDrafts: number;
  rows: MeetingRow[];
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

/** Turns the raw event log into case-study numbers. Real and sample meetings are never mixed. */
export function summarizeMetrics(events: MetricEvent[], scope: "real" | "samples"): MetricsSummary {
  const inScope = events.filter((e) => e.isSample === (scope === "samples")).sort((a, b) => a.at.localeCompare(b.at));
  const rows = new Map<string, MeetingRow>();
  const row = (sessionId: string) => {
    let r = rows.get(sessionId);
    if (!r) {
      r = {
        sessionId,
        createdAt: null,
        format: null,
        wordCount: null,
        draftSeconds: null,
        costUsd: null,
        stories: null,
        questions: null,
        contradictions: null,
        quotesVerified: 0,
        quotesTotal: 0,
        review: null,
        minutesToBacklog: null,
        targets: [],
      };
      rows.set(sessionId, r);
    }
    return r;
  };

  let failedDrafts = 0;
  for (const e of inScope) {
    const r = row(e.sessionId);
    switch (e.type) {
      case "session_created":
        r.createdAt = e.at;
        r.format = e.format;
        r.wordCount = e.wordCount;
        break;
      case "extraction_completed":
        // A re-run replaces the earlier draft, so the latest one wins.
        r.draftSeconds = Math.round(e.durationMs / 1000);
        r.costUsd = e.estimatedCostUsd;
        r.stories = e.stories;
        r.questions = e.openQuestions;
        r.contradictions = e.contradictions;
        r.quotesVerified = e.quotesVerified;
        r.quotesTotal = e.quotesVerified + e.quotesClose + e.quotesNotFound;
        break;
      case "extraction_failed":
        failedDrafts++;
        break;
      case "delivered":
        if (e.delivered === 0) break;
        r.review = {
          drafted: e.storiesDrafted,
          approvedUnedited: e.approvedUnedited,
          approvedEdited: e.approvedEdited,
          discarded: e.discarded,
          pending: e.pending,
        };
        if (!r.targets.includes(e.target)) r.targets.push(e.target);
        if (r.minutesToBacklog === null && BACKLOG_TARGETS.has(e.target)) r.minutesToBacklog = e.minutesFromTranscript;
        break;
    }
  }

  const drafted = [...rows.values()].filter((r) => r.stories !== null);
  const reviewed = drafted.filter((r) => r.review !== null);
  const review = reviewed.reduce<ReviewOutcome>(
    (sum, r) => ({
      drafted: sum.drafted + r.review!.drafted,
      approvedUnedited: sum.approvedUnedited + r.review!.approvedUnedited,
      approvedEdited: sum.approvedEdited + r.review!.approvedEdited,
      discarded: sum.discarded + r.review!.discarded,
      pending: sum.pending + r.review!.pending,
    }),
    { drafted: 0, approvedUnedited: 0, approvedEdited: 0, discarded: 0, pending: 0 },
  );
  const costs = drafted.map((r) => r.costUsd).filter((c): c is number => c !== null);

  return {
    meetings: drafted.length,
    meetingsDelivered: reviewed.length,
    medianMinutesToBacklog: median(reviewed.map((r) => r.minutesToBacklog).filter((m): m is number => m !== null)),
    storiesPerMeeting: mean(drafted.map((r) => r.stories!)),
    review,
    approvedUneditedPct: pct(review.approvedUnedited, review.drafted),
    quoteVerifiedPct: pct(
      drafted.reduce((s, r) => s + r.quotesVerified, 0),
      drafted.reduce((s, r) => s + r.quotesTotal, 0),
    ),
    medianDraftSeconds: median(drafted.map((r) => r.draftSeconds!)),
    avgCostUsd: mean(costs),
    failedDrafts,
    rows: drafted.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")),
  };
}
