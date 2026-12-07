import { z } from "zod";

/*
 * The extraction runs in two passes, each with its own schema:
 *   1. BacklogDraft: requirements and user stories.
 *   2. GapAnalysis: open questions, contradictions and assumptions, checked against the draft.
 * Structured outputs compiles each schema into a grammar with a size limit. One combined schema went over it,
 * so the work is split, every field is required, and "no value" is an empty string or an empty array.
 */

/** Where an item came from. The quote is checked against the transcript after extraction. */
export const SourceRef = z.object({
  segmentIds: z
    .array(z.string())
    .describe("Ids of the transcript segments that support this item, for example [\"S012\"]."),
  quote: z
    .string()
    .describe(
      "Words copied verbatim from those segments. Do not paraphrase or fix grammar. Keep it short (under 40 words). Join non-adjacent parts with ' … '.",
    ),
});

export const Requirement = z.object({
  id: z.string().describe("FR-01, FR-02… for functional; NFR-01, NFR-02… for non-functional."),
  type: z.enum(["functional", "non_functional"]),
  area: z.string().describe("Short label such as 'Budget tracking', 'Security', 'Performance', 'Compliance'."),
  statement: z.string().describe("One testable sentence: 'The system shall…'."),
  source: SourceRef,
});

export const AcceptanceCriterion = z.object({
  given: z.string(),
  when: z.string(),
  then: z.string(),
});

export const InvestConcern = z.enum(["too_large", "not_independent", "not_testable", "unclear_value"]);

export const DraftStory = z.object({
  id: z.string().describe("US-01, US-02…"),
  title: z.string().describe("Short backlog title, 3 to 8 words."),
  asA: z.string().describe("A specific role named or implied in the meeting, never just 'user'."),
  iWant: z.string(),
  soThat: z.string().describe("The business value stated in the meeting."),
  acceptanceCriteria: z.array(AcceptanceCriterion).describe("2 to 5 testable Given/When/Then criteria."),
  priority: z.enum(["must", "should", "could", "wont"]).describe("MoSCoW priority suggested from what stakeholders said."),
  priorityRationale: z.string().describe("One sentence explaining the priority, grounded in the meeting."),
  requirementIds: z.array(z.string()),
  investConcerns: z.array(InvestConcern).describe("Empty if the story is ready to refine."),
  splitSuggestion: z.string().describe("How to split it when investConcerns includes too_large. Empty string otherwise."),
  source: SourceRef,
});

export const BacklogDraft = z.object({
  meetingTitle: z
    .string()
    .describe("A short, plain title for the meeting, 3 to 8 words, for example 'RFI and submittal workflow workshop'. Reuse the given title if there is one."),
  meetingSummary: z.string().describe("Two or three plain sentences: purpose, main needs, main decisions pending."),
  requirements: z.array(Requirement),
  stories: z.array(DraftStory),
});

export const OpenQuestion = z.object({
  id: z.string().describe("Q-01, Q-02…"),
  question: z.string(),
  askWho: z.string().describe("The role or person who can answer it."),
  whyItMatters: z.string(),
  relatedStoryIds: z.array(z.string()).describe("Stories that cannot be finalized until this is answered."),
  source: SourceRef.describe("Where the gap shows up in the transcript. Empty ids and quote only if no turn supports it."),
});

export const Contradiction = z.object({
  id: z.string().describe("C-01, C-02…"),
  topic: z.string(),
  statements: z
    .array(
      z.object({
        speaker: z.string(),
        segmentId: z.string(),
        quote: z.string().describe("Verbatim words from that segment."),
      }),
    )
    .describe("At least two statements that conflict."),
  questionToResolve: z.string().describe("The decision the stakeholders need to make."),
  relatedStoryIds: z.array(z.string()).describe("Stories that cannot be finalized until this is decided."),
});

export const Assumption = z.object({
  id: z.string().describe("A-01, A-02…"),
  assumption: z.string(),
  riskIfWrong: z.string(),
  validateWith: z.string().describe("The role or person who can confirm it."),
  relatedStoryIds: z.array(z.string()).describe("Stories that depend on this assumption."),
  source: SourceRef.describe("Where the assumption shows up in the transcript. Empty ids and quote only if no turn supports it."),
});

export const GapAnalysis = z.object({
  openQuestions: z.array(OpenQuestion),
  contradictions: z.array(Contradiction),
  assumptions: z.array(Assumption),
});

export type SourceRef = z.infer<typeof SourceRef>;
export type Requirement = z.infer<typeof Requirement>;
export type AcceptanceCriterion = z.infer<typeof AcceptanceCriterion>;
export type InvestConcern = z.infer<typeof InvestConcern>;
export type DraftStory = z.infer<typeof DraftStory>;
export type BacklogDraft = z.infer<typeof BacklogDraft>;
export type OpenQuestion = z.infer<typeof OpenQuestion>;
export type Contradiction = z.infer<typeof Contradiction>;
export type Assumption = z.infer<typeof Assumption>;
export type GapAnalysis = z.infer<typeof GapAnalysis>;

/** A story after both passes: the draft plus the questions and contradictions that block it. */
export type Story = DraftStory & { blockedByQuestionIds: string[] };

/** Both passes combined. Built in code, never sent to the API. */
export type Extraction = Omit<BacklogDraft, "stories"> & GapAnalysis & { stories: Story[] };

/** Joins the two passes and derives which open items block each story. */
export function combinePasses(draft: BacklogDraft, gaps: GapAnalysis): Extraction {
  const blockers = [...gaps.openQuestions, ...gaps.contradictions];
  return {
    ...draft,
    ...gaps,
    stories: draft.stories.map((s) => ({
      ...s,
      blockedByQuestionIds: blockers.filter((b) => b.relatedStoryIds.includes(s.id)).map((b) => b.id),
    })),
  };
}
