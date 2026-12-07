import { connection } from "next/server";
import { z } from "zod";
import { DEMO_MODE, demoBlocked } from "@/lib/demo";
import { deleteSession, getSession, saveSession } from "@/lib/session/store";
import { StoryUpdate, applyStoryUpdates } from "@/lib/session/updates";

export async function GET(_request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const session = await getSession(id);
  if (!session) return Response.json({ error: "Session not found." }, { status: 404 });
  return Response.json(session);
}

const UpdateBody = z.object({ stories: z.array(StoryUpdate) });

/** Saves reviewer decisions and edits. Only the editable story fields can change. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  if (DEMO_MODE) return demoBlocked();
  const { id } = await ctx.params;
  const session = await getSession(id);
  if (!session?.extraction) return Response.json({ error: "Session not found." }, { status: 404 });

  const parsed = UpdateBody.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Invalid update." }, { status: 400 });

  const updated = applyStoryUpdates(session, parsed.data.stories);
  await saveSession(updated);
  return Response.json({ ok: true, updatedAt: updated.updatedAt });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  if (DEMO_MODE) return demoBlocked();
  const { id } = await ctx.params;
  await deleteSession(id);
  return Response.json({ ok: true });
}
