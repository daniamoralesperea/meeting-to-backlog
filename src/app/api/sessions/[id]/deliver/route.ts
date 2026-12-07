import { randomUUID } from "node:crypto";
import { z } from "zod";
import { DEMO_MODE, demoBlocked } from "@/lib/demo";
import { approvedStories } from "@/lib/export/build";
import { azureDevOps } from "@/lib/integrations/azure-devops";
import { jira } from "@/lib/integrations/jira";
import { logDelivery } from "@/lib/metrics/delivery";
import { getSession, saveSession } from "@/lib/session/store";
import type { DeliveryItem } from "@/lib/session/types";
import { StoryUpdate, applyStoryUpdates } from "@/lib/session/updates";

const targets = { jira, "azure-devops": azureDevOps } as const;
const Body = z.object({
  target: z.enum(["jira", "azure-devops"]),
  dryRun: z.boolean(),
  /** Demo only: the reviewer's decisions, which live in the visitor's browser. */
  stories: z.array(StoryUpdate).optional(),
});

/**
 * Creates approved stories in Jira or Azure DevOps.
 * dryRun returns the exact payloads without sending anything, so the reviewer sees what will be created.
 * Stories already created in the same target are skipped, so a retry never makes duplicates.
 * The public demo only allows the dry run.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/sessions/[id]/deliver">) {
  const { id } = await ctx.params;
  const stored = await getSession(id);
  if (!stored?.extraction) return Response.json({ error: "Session not found." }, { status: 404 });

  const body = Body.safeParse(await request.json());
  if (!body.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const { target: targetName, dryRun, stories } = body.data;
  if (DEMO_MODE && !dryRun) return demoBlocked();
  const session = DEMO_MODE && stories ? applyStoryUpdates(stored, stories) : stored;
  const target = targets[targetName];

  const alreadySent = new Map(
    session.deliveries
      .filter((d) => d.target === targetName)
      .flatMap((d) => d.items)
      .filter((item) => item.key)
      .map((item) => [item.storyId, item]),
  );
  const approved = approvedStories(session);
  const toSend = approved.filter((s) => !alreadySent.has(s.id));

  if (dryRun) {
    return Response.json({
      status: target.status(),
      items: target.preview(session, toSend),
      alreadySent: [...alreadySent.values()],
    });
  }

  if (!target.status().configured) {
    return Response.json({ error: `${target.name} is not configured. Add its values to .env.local.` }, { status: 400 });
  }

  const items: DeliveryItem[] = [];
  for (const story of toSend) {
    try {
      const created = await target.create(session, story);
      items.push({ storyId: story.id, ...created });
    } catch (error) {
      items.push({ storyId: story.id, error: error instanceof Error ? error.message : "Failed." });
    }
  }

  session.deliveries.push({ id: randomUUID(), target: targetName, at: new Date().toISOString(), items });
  await saveSession(session);

  const delivered = items.filter((i) => i.key).length;
  if (delivered > 0) await logDelivery(session, targetName, delivered, items.length - delivered);

  return Response.json({ items, alreadySent: [...alreadySent.values()] });
}
