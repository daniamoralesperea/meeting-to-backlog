import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { estimateCostUsd, getModelConfig, supportsFallbacks } from "@/lib/config";
import type { ExtractionRun } from "@/lib/session/types";
import type { Transcript } from "@/lib/transcript/types";
import { buildDraftMessage, buildGapsMessage, DRAFT_SYSTEM, GAPS_SYSTEM } from "./prompt";
import { BacklogDraft, combinePasses, type Extraction, GapAnalysis } from "./schema";

export interface ExtractionProgress {
  /** 1 = drafting requirements and stories, 2 = finding open questions, contradictions and assumptions. */
  step: 1 | 2;
  phase: "thinking" | "writing";
  requirements: number;
  stories: number;
  questions: number;
  contradictions: number;
  assumptions: number;
}

export class ExtractionError extends Error {
  constructor(
    message: string,
    readonly code: "no_credentials" | "refusal" | "too_long" | "invalid_output" | "api_error",
  ) {
    super(message);
  }
}

let client: Anthropic | null = null;

/** Created on first use so a missing key shows up as a clear error in the UI, not a crash on import. */
function getClient(): Anthropic {
  if (!client) {
    try {
      // Reads ANTHROPIC_API_KEY (from .env.local) or an `ant auth login` profile.
      client = new Anthropic();
    } catch {
      throw new ExtractionError("No Claude API credentials found. Add ANTHROPIC_API_KEY to .env.local and restart the app.", "no_credentials");
    }
  }
  return client;
}

function toExtractionError(error: unknown): unknown {
  if (error instanceof Anthropic.AuthenticationError) {
    return new ExtractionError("Claude API credentials are missing or invalid. Check ANTHROPIC_API_KEY in .env.local.", "no_credentials");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new ExtractionError("Rate limited by the Claude API. Wait a minute and try again.", "api_error");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new ExtractionError("Could not reach the Claude API. Check your connection.", "api_error");
  }
  if (error instanceof Anthropic.APIError) {
    return new ExtractionError(`Claude API error (${error.status ?? "unknown"}): ${error.message}`, "api_error");
  }
  if (error instanceof Error && /credentials|api key|apiKey/i.test(error.message)) {
    return new ExtractionError("No Claude API credentials found. Add ANTHROPIC_API_KEY to .env.local.", "no_credentials");
  }
  return error;
}

interface PassResult<T> {
  output: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
  servedByFallback: boolean;
}

/** One streamed, schema-constrained call. Streaming keeps long requests from hitting HTTP timeouts. */
async function runPass<S extends z.ZodType>(
  schema: S,
  system: string,
  user: string,
  onThinking: () => void,
  onText: (jsonSoFar: string) => void,
): Promise<PassResult<z.infer<S>>> {
  const { model, effort } = getModelConfig();
  const stream = getClient().beta.messages.stream({
    model,
    max_tokens: 64000,
    thinking: { type: "adaptive" },
    output_config: { effort, format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: user }],
    // Re-runs the request on a fallback model if a safety classifier declines it.
    ...(supportsFallbacks(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
  });

  let json = "";
  stream.on("thinking", () => {
    if (json === "") onThinking();
  });
  stream.on("text", (delta) => {
    json += delta;
    onText(json);
  });

  let message;
  try {
    message = await stream.finalMessage();
  } catch (error) {
    throw toExtractionError(error);
  }

  if (message.stop_reason === "refusal") {
    throw new ExtractionError("Claude declined to process this transcript.", "refusal");
  }
  if (message.stop_reason === "max_tokens") {
    throw new ExtractionError("The transcript produced more output than fits in one response. Split the meeting and try again.", "too_long");
  }
  if (!message.parsed_output) {
    throw new ExtractionError("Claude's response did not match the backlog schema.", "invalid_output");
  }

  return {
    output: message.parsed_output,
    model: message.model,
    inputTokens: message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0),
    outputTokens: message.usage.output_tokens,
    servedByFallback: (message.usage.iterations ?? []).some((entry) => entry.type === "fallback_message"),
  };
}

const count = (text: string, needle: string) => text.split(needle).length - 1;

/**
 * Two passes, the way an analyst works:
 *   1. Draft requirements and user stories from the transcript.
 *   2. Review that draft against the transcript for open questions, contradictions and assumptions,
 *      and mark which stories each one blocks.
 */
export async function extractBacklog(
  transcript: Transcript,
  onProgress?: (progress: ExtractionProgress) => void,
): Promise<{ extraction: Extraction; run: ExtractionRun }> {
  const { effort } = getModelConfig();
  const startedAt = new Date();

  const progress: ExtractionProgress = { step: 1, phase: "thinking", requirements: 0, stories: 0, questions: 0, contradictions: 0, assumptions: 0 };
  let lastReport = 0;
  const report = (update: Partial<ExtractionProgress>, minGapMs: number) => {
    Object.assign(progress, update);
    if (Date.now() - lastReport < minGapMs) return;
    lastReport = Date.now();
    onProgress?.({ ...progress });
  };

  const draft = await runPass(
    BacklogDraft,
    DRAFT_SYSTEM,
    buildDraftMessage(transcript),
    () => report({ phase: "thinking" }, 1000),
    (json) => report({ phase: "writing", requirements: count(json, '"statement"'), stories: count(json, '"asA"') }, 400),
  );
  report({ requirements: draft.output.requirements.length, stories: draft.output.stories.length }, 0);

  lastReport = 0;
  report({ step: 2, phase: "thinking" }, 0);
  const gaps = await runPass(
    GapAnalysis,
    GAPS_SYSTEM,
    buildGapsMessage(transcript, draft.output),
    () => report({ phase: "thinking" }, 1000),
    (json) =>
      report(
        {
          phase: "writing",
          questions: count(json, '"askWho"'),
          contradictions: count(json, '"questionToResolve"'),
          assumptions: count(json, '"riskIfWrong"'),
        },
        400,
      ),
  );

  const completedAt = new Date();
  const passes = [draft, gaps];
  const inputTokens = passes.reduce((sum, p) => sum + p.inputTokens, 0);
  const outputTokens = passes.reduce((sum, p) => sum + p.outputTokens, 0);
  const costs = passes.map((p) => estimateCostUsd(p.model, p.inputTokens, p.outputTokens));

  return {
    extraction: combinePasses(draft.output, gaps.output),
    run: {
      model: draft.model,
      effort,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationMs: completedAt.getTime() - startedAt.getTime(),
      inputTokens,
      outputTokens,
      estimatedCostUsd: costs.every((c) => c !== null) ? costs.reduce((sum, c) => sum + (c ?? 0), 0) : null,
      servedByFallback: passes.some((p) => p.servedByFallback),
    },
  };
}
