import { DEMO_MODE, demoBlocked } from "@/lib/demo";
import { prepareForReview } from "@/lib/extraction/review";
import { ExtractionError, extractBacklog } from "@/lib/extraction/run";
import { logMetric } from "@/lib/metrics/log";
import { getSession, saveSession } from "@/lib/session/store";

/**
 * Runs the Claude extraction and streams progress as newline-delimited JSON:
 * {"type":"progress",...} lines, then one {"type":"done"} or {"type":"error"} line.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/sessions/[id]/extract">) {
  if (DEMO_MODE) return demoBlocked(); // the public demo never calls Claude
  const { id } = await ctx.params;
  const session = await getSession(id);
  if (!session) return Response.json({ error: "Session not found." }, { status: 404 });

  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (payload: object) => controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      try {
        const { extraction, run } = await extractBacklog(session.transcript, (progress) =>
          send({ type: "progress", ...progress }),
        );
        const reviewed = prepareForReview(extraction, session.transcript);
        session.extraction = reviewed;
        session.run = run;
        await saveSession(session);

        const checks = [
          ...reviewed.stories.map((s) => s.quoteCheck.status),
          ...reviewed.requirements.map((r) => r.quoteCheck.status),
        ];
        await logMetric({
          type: "extraction_completed",
          sessionId: session.id,
          at: run.completedAt,
          isSample: session.isSample,
          model: run.model,
          effort: run.effort,
          durationMs: run.durationMs,
          inputTokens: run.inputTokens,
          outputTokens: run.outputTokens,
          estimatedCostUsd: run.estimatedCostUsd,
          stories: reviewed.stories.length,
          requirements: reviewed.requirements.length,
          openQuestions: reviewed.openQuestions.length,
          contradictions: reviewed.contradictions.length,
          assumptions: reviewed.assumptions.length,
          quotesVerified: checks.filter((c) => c === "verified").length,
          quotesClose: checks.filter((c) => c === "close").length,
          quotesNotFound: checks.filter((c) => c === "not_found").length,
        });
        send({ type: "done" });
      } catch (error) {
        const code = error instanceof ExtractionError ? error.code : "unexpected";
        const message = error instanceof Error ? error.message : "Extraction failed.";
        console.error("[extract]", code, message);
        await logMetric({
          type: "extraction_failed",
          sessionId: session.id,
          at: new Date().toISOString(),
          isSample: session.isSample,
          code,
        });
        send({ type: "error", code, message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
