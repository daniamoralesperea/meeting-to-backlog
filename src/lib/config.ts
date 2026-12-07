const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

/** USD per million tokens, from Anthropic's published API pricing (cached 2026-11). */
const PRICING: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-fable-5-2": { input: 8, output: 40 },
};

/** Models that accept the server-side refusal fallback parameter. */
const FALLBACK_MODELS = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
]);

export function getModelConfig(): { model: string; effort: Effort } {
  const model = process.env.CLAUDE_MODEL?.trim() || "claude-opus-5-5";
  const requested = process.env.CLAUDE_EFFORT?.trim() as Effort | undefined;
  const effort = requested && EFFORTS.includes(requested) ? requested : "high";
  return { model, effort };
}

export function supportsFallbacks(model: string): boolean {
  return FALLBACK_MODELS.has(model);
}

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const price = PRICING[model];
  if (!price) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
