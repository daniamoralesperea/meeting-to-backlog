import type { ReviewStory, Session } from "@/lib/session/types";
import { StoryUpdate, applyStoryUpdates, toStoryUpdates } from "@/lib/session/updates";

/**
 * Public demo mode (on by default for Vercel builds, see next.config.ts).
 * Visitors review three fictional meetings that Claude already drafted. Nothing calls Claude,
 * nothing is saved on the server and nothing is sent to Jira or Azure DevOps.
 * Reviewer edits stay in the visitor's browser (localStorage).
 */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const REPO_URL = "https://github.com/daniamoralesperea/meeting-to-backlog";

export const DEMO_BLOCKED_MESSAGE =
  "The public demo only reviews the pre-drafted fictional meetings. Download the app from GitHub to use your own transcripts.";

export function demoBlocked(): Response {
  return Response.json({ error: DEMO_BLOCKED_MESSAGE }, { status: 403 });
}

const storageKey = (id: string) => `m2b-demo:${id}`;

export function saveDemoEdits(id: string, stories: ReviewStory[]): void {
  try {
    localStorage.setItem(storageKey(id), JSON.stringify(toStoryUpdates(stories)));
  } catch {
    // Storage can be full or blocked. The review still works for this visit.
  }
}

/** Applies the visitor's saved edits. Anything that does not parse is ignored. */
export function withDemoEdits(session: Session): Session {
  try {
    const raw = localStorage.getItem(storageKey(session.id));
    if (!raw) return session;
    const parsed = StoryUpdate.array().safeParse(JSON.parse(raw));
    return parsed.success ? applyStoryUpdates(session, parsed.data) : session;
  } catch {
    return session;
  }
}

export function clearDemoEdits(id: string): void {
  try {
    localStorage.removeItem(storageKey(id));
  } catch {}
}
