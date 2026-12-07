import "server-only";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { DEMO_MODE } from "@/lib/demo";

/**
 * Usage metrics for the case study. Counts and timings only: no transcript text, names or story content,
 * so this file can be kept after the sessions themselves are deleted.
 */
const METRICS_FILE = path.join(process.cwd(), "data", "metrics.jsonl");

export type MetricEvent =
  | {
      type: "session_created";
      sessionId: string;
      at: string;
      isSample: boolean;
      format: string;
      wordCount: number;
      durationSec: number | null;
    }
  | {
      type: "extraction_completed";
      sessionId: string;
      at: string;
      isSample: boolean;
      model: string;
      effort: string;
      durationMs: number;
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number | null;
      stories: number;
      requirements: number;
      openQuestions: number;
      contradictions: number;
      assumptions: number;
      quotesVerified: number;
      quotesClose: number;
      quotesNotFound: number;
    }
  | { type: "extraction_failed"; sessionId: string; at: string; isSample: boolean; code: string }
  | {
      type: "delivered";
      sessionId: string;
      at: string;
      isSample: boolean;
      target: string;
      /** Minutes from loading the transcript to this delivery. */
      minutesFromTranscript: number;
      storiesDrafted: number;
      approvedUnedited: number;
      approvedEdited: number;
      discarded: number;
      pending: number;
      delivered: number;
      failed: number;
    };

export async function logMetric(event: MetricEvent): Promise<void> {
  if (DEMO_MODE) return; // the public demo records nothing
  await mkdir(path.dirname(METRICS_FILE), { recursive: true });
  await appendFile(METRICS_FILE, `${JSON.stringify(event)}\n`, "utf8");
}

export async function readMetrics(): Promise<MetricEvent[]> {
  if (DEMO_MODE) return [];
  try {
    const text = await readFile(METRICS_FILE, "utf8");
    return text
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as MetricEvent);
  } catch {
    return [];
  }
}
