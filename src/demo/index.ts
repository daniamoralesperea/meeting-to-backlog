import "server-only";
import type { Session } from "@/lib/session/types";
import billing from "./sessions/demo-billing-followup.json";
import pm from "./sessions/demo-pm-workflows.json";
import rfi from "./sessions/demo-rfi-workshop.json";

/**
 * The fictional sample meetings, already drafted by Claude, that the public demo serves.
 * Regenerate with scripts/make-demo-data.mjs. Never put real transcripts here.
 */
export const DEMO_SESSIONS = [pm, rfi, billing] as unknown as Session[];

export function getDemoSession(id: string): Session | null {
  const session = DEMO_SESSIONS.find((s) => s.id === id);
  return session ? structuredClone(session) : null;
}
