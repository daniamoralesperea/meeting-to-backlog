import type {
  AcceptanceCriterion,
  Assumption,
  Contradiction,
  InvestConcern,
  OpenQuestion,
  Requirement,
  Story,
} from "@/lib/extraction/schema";
import type { QuoteCheck, QuoteStatus } from "@/lib/extraction/verify";
import type { Transcript } from "@/lib/transcript/types";

export type StoryStatus = "pending" | "approved" | "discarded";

/** The fields a reviewer can change. Used to tell "approved as drafted" from "approved after edits". */
export interface EditableStory {
  title: string;
  asA: string;
  iWant: string;
  soThat: string;
  acceptanceCriteria: AcceptanceCriterion[];
  priority: Story["priority"];
}

export interface ReviewStory extends Omit<Story, "investConcerns"> {
  investConcerns: InvestConcern[];
  quoteCheck: QuoteCheck;
  status: StoryStatus;
  original: EditableStory;
}

export interface ReviewedExtraction {
  /** Suggested by Claude. Optional because sessions drafted before this field existed do not have it. */
  meetingTitle?: string;
  meetingSummary: string;
  requirements: (Requirement & { quoteCheck: QuoteCheck })[];
  stories: ReviewStory[];
  openQuestions: (OpenQuestion & { quoteCheck: QuoteCheck | null })[];
  contradictions: (Omit<Contradiction, "statements"> & {
    statements: (Contradiction["statements"][number] & { status: QuoteStatus })[];
  })[];
  assumptions: (Assumption & { quoteCheck: QuoteCheck | null })[];
}

export interface ExtractionRun {
  model: string;
  effort: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
  servedByFallback: boolean;
}

export type DeliveryTarget = "jira" | "azure-devops" | "csv-jira" | "csv-azure-devops" | "markdown";

export interface DeliveryItem {
  storyId: string;
  key?: string;
  url?: string;
  error?: string;
}

export interface Delivery {
  id: string;
  target: DeliveryTarget;
  at: string;
  items: DeliveryItem[];
}

export interface Session {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** True for the bundled fictional transcripts. Sample sessions never count toward case-study metrics. */
  isSample: boolean;
  transcript: Transcript;
  run: ExtractionRun | null;
  extraction: ReviewedExtraction | null;
  deliveries: Delivery[];
}

export interface SessionSummary {
  id: string;
  createdAt: string;
  isSample: boolean;
  title: string;
  sourceName: string;
  storyCount: number | null;
  approvedCount: number | null;
  delivered: boolean;
}
