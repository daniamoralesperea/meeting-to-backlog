import { randomUUID } from "node:crypto";
import { z } from "zod";
import { DEMO_MODE, demoBlocked } from "@/lib/demo";
import { approvedStories, buildExportFile } from "@/lib/export/build";
import { logDelivery } from "@/lib/metrics/delivery";
import { getSession, saveSession } from "@/lib/session/store";

const Body = z.object({ format: z.enum(["csv-jira", "csv-azure-devops", "markdown"]) });

/** Returns an export file. POST because it records a delivery for the usage metrics. */
export async function POST(request: Request, ctx: RouteContext<"/api/sessions/[id]/export">) {
  if (DEMO_MODE) return demoBlocked(); // the demo builds export files in the browser
  const { id } = await ctx.params;
  const session = await getSession(id);
  if (!session?.extraction) return Response.json({ error: "Session not found." }, { status: 404 });

  const body = Body.safeParse(await request.json());
  if (!body.success) return Response.json({ error: "Invalid format." }, { status: 400 });
  const { format } = body.data;

  const approved = approvedStories(session);
  if (format !== "markdown" && approved.length === 0) {
    return Response.json({ error: "Approve at least one story first." }, { status: 400 });
  }

  const file = buildExportFile(session, format);

  session.deliveries.push({
    id: randomUUID(),
    target: format,
    at: new Date().toISOString(),
    items: approved.map((s) => ({ storyId: s.id })),
  });
  await saveSession(session);
  await logDelivery(session, format, approved.length, 0);

  return new Response(file.content, {
    headers: {
      "Content-Type": `${file.type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${file.name}"`,
    },
  });
}
