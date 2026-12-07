import type { ReviewStory, Session } from "@/lib/session/types";

export interface PreviewItem {
  storyId: string;
  title: string;
  /** One line describing where and how the item will be created. */
  summary: string;
  /** The exact request body that will be sent. */
  payload: unknown;
}

export interface CreatedItem {
  key: string;
  url: string;
}

export interface BacklogTarget {
  name: string;
  status(): { configured: boolean; label: string | null };
  preview(session: Session, stories: ReviewStory[]): PreviewItem[];
  create(session: Session, story: ReviewStory): Promise<CreatedItem>;
}
