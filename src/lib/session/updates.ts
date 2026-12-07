import { z } from "zod";
import { AcceptanceCriterion } from "@/lib/extraction/schema";
import type { ReviewStory, Session } from "./types";

/** The reviewer's decision and edits for one story. The only story fields a client can change. */
export const StoryUpdate = z.object({
  id: z.string(),
  status: z.enum(["pending", "approved", "discarded"]),
  title: z.string(),
  asA: z.string(),
  iWant: z.string(),
  soThat: z.string(),
  acceptanceCriteria: z.array(AcceptanceCriterion),
  priority: z.enum(["must", "should", "could", "wont"]),
});
export type StoryUpdate = z.infer<typeof StoryUpdate>;

export function toStoryUpdates(stories: ReviewStory[]): StoryUpdate[] {
  return stories.map(({ id, status, title, asA, iWant, soThat, acceptanceCriteria, priority }) => ({
    id,
    status,
    title,
    asA,
    iWant,
    soThat,
    acceptanceCriteria,
    priority,
  }));
}

/** Returns a copy of the session with the updates applied. Unknown story ids are ignored. */
export function applyStoryUpdates(session: Session, updates: StoryUpdate[]): Session {
  if (!session.extraction) return session;
  const byId = new Map(updates.map((u) => [u.id, u]));
  return {
    ...session,
    extraction: {
      ...session.extraction,
      stories: session.extraction.stories.map((story) => {
        const update = byId.get(story.id);
        return update ? { ...story, ...update } : story;
      }),
    },
  };
}
