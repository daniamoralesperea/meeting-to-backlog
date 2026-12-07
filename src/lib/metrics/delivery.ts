import "server-only";
import { isEdited } from "@/lib/extraction/review";
import type { DeliveryTarget, Session } from "@/lib/session/types";
import { logMetric } from "./log";

/** Logs review outcomes at the moment stories leave the tool (sent or exported). */
export async function logDelivery(session: Session, target: DeliveryTarget, delivered: number, failed: number) {
  const stories = session.extraction?.stories ?? [];
  const approved = stories.filter((s) => s.status === "approved");
  const at = new Date();
  await logMetric({
    type: "delivered",
    sessionId: session.id,
    at: at.toISOString(),
    isSample: session.isSample,
    target,
    minutesFromTranscript: Math.round(((at.getTime() - new Date(session.createdAt).getTime()) / 60000) * 10) / 10,
    storiesDrafted: stories.length,
    approvedUnedited: approved.filter((s) => !isEdited(s)).length,
    approvedEdited: approved.filter((s) => isEdited(s)).length,
    discarded: stories.filter((s) => s.status === "discarded").length,
    pending: stories.filter((s) => s.status === "pending").length,
    delivered,
    failed,
  });
}
