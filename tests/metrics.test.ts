import { describe, expect, it } from "vitest";
import type { MetricEvent } from "@/lib/metrics/log";
import { median, summarizeMetrics } from "@/lib/metrics/summary";

const created = (sessionId: string, isSample = false): MetricEvent => ({
  type: "session_created",
  sessionId,
  at: "2026-12-01T10:00:00.000Z",
  isSample,
  format: "google-meet",
  wordCount: 1000,
  durationSec: 1800,
});

const drafted = (sessionId: string, stories: number, at = "2026-12-01T10:03:00.000Z", isSample = false): MetricEvent => ({
  type: "extraction_completed",
  sessionId,
  at,
  isSample,
  model: "claude-opus-5-5",
  effort: "high",
  durationMs: 150_000,
  inputTokens: 12_000,
  outputTokens: 16_000,
  estimatedCostUsd: 0.4,
  stories,
  requirements: 10,
  openQuestions: 5,
  contradictions: 2,
  assumptions: 3,
  quotesVerified: 18,
  quotesClose: 1,
  quotesNotFound: 1,
});

const delivered = (sessionId: string, target: string, minutes: number, outcome: Partial<MetricEvent & { type: "delivered" }> = {}): MetricEvent => ({
  type: "delivered",
  sessionId,
  at: "2026-12-01T10:20:00.000Z",
  isSample: false,
  target,
  minutesFromTranscript: minutes,
  storiesDrafted: 10,
  approvedUnedited: 6,
  approvedEdited: 2,
  discarded: 2,
  pending: 0,
  delivered: 8,
  failed: 0,
  ...outcome,
});

describe("summarizeMetrics", () => {
  const events: MetricEvent[] = [
    created("a"),
    drafted("a", 12, "2026-12-01T10:01:00.000Z"),
    drafted("a", 10), // re-run: latest draft wins
    delivered("a", "markdown", 12),
    delivered("a", "jira", 20),
    delivered("a", "azure-devops", 25),
    created("b"),
    drafted("b", 6),
    created("s", true),
    drafted("s", 9, undefined, true),
  ];

  it("keeps sample meetings out of real metrics", () => {
    expect(summarizeMetrics(events, "real").meetings).toBe(2);
    expect(summarizeMetrics(events, "samples").meetings).toBe(1);
  });

  it("measures time to backlog from the first backlog delivery, not a Markdown export", () => {
    const s = summarizeMetrics(events, "real");
    expect(s.rows.find((r) => r.sessionId === "a")?.minutesToBacklog).toBe(20);
    expect(s.medianMinutesToBacklog).toBe(20);
  });

  it("computes stories per meeting and the approved-as-drafted share", () => {
    const s = summarizeMetrics(events, "real");
    expect(s.storiesPerMeeting).toBe(8);
    expect(s.meetingsDelivered).toBe(1);
    expect(s.approvedUneditedPct).toBe(60);
    expect(s.quoteVerifiedPct).toBe(90);
  });

  it("returns empty values instead of zeros when there is no data", () => {
    const s = summarizeMetrics([], "real");
    expect(s.meetings).toBe(0);
    expect(s.medianMinutesToBacklog).toBeNull();
    expect(s.approvedUneditedPct).toBeNull();
  });
});

describe("median", () => {
  it("handles odd and even counts", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
