import type { EditableStory, ReviewStory, ReviewedExtraction } from "@/lib/session/types";
import type { Transcript } from "@/lib/transcript/types";
import { type Extraction, InvestConcern, type Story } from "./schema";
import { verifyQuote } from "./verify";

export function editableFields(story: Pick<Story, keyof EditableStory>): EditableStory {
  return {
    title: story.title,
    asA: story.asA,
    iWant: story.iWant,
    soThat: story.soThat,
    acceptanceCriteria: story.acceptanceCriteria.map((ac) => ({ given: ac.given, when: ac.when, then: ac.then })),
    priority: story.priority,
  };
}

export function isEdited(story: ReviewStory): boolean {
  return JSON.stringify(editableFields(story)) !== JSON.stringify(story.original);
}

/**
 * Adds quote checks, review state and clean cross-references to the model output.
 * Pure function: easy to test and safe to re-run.
 */
export function prepareForReview(extraction: Extraction, transcript: Transcript): ReviewedExtraction {
  const storyIds = new Set(extraction.stories.map((s) => s.id));
  const requirementIds = new Set(extraction.requirements.map((r) => r.id));
  const blockerIds = new Set([
    ...extraction.openQuestions.map((q) => q.id),
    ...extraction.contradictions.map((c) => c.id),
  ]);
  const keepStories = (ids: string[]) => ids.filter((id) => storyIds.has(id));

  return {
    meetingTitle: extraction.meetingTitle,
    meetingSummary: extraction.meetingSummary,
    requirements: extraction.requirements.map((r) => ({
      ...r,
      quoteCheck: verifyQuote(r.source.quote, r.source.segmentIds, transcript),
    })),
    stories: extraction.stories.map((s) => ({
      ...s,
      requirementIds: s.requirementIds.filter((id) => requirementIds.has(id)),
      investConcerns: s.investConcerns.filter((c): c is InvestConcern => InvestConcern.safeParse(c).success),
      blockedByQuestionIds: s.blockedByQuestionIds.filter((id) => blockerIds.has(id)),
      quoteCheck: verifyQuote(s.source.quote, s.source.segmentIds, transcript),
      status: "pending",
      original: editableFields(s),
    })),
    openQuestions: extraction.openQuestions.map((q) => ({
      ...q,
      relatedStoryIds: keepStories(q.relatedStoryIds),
      quoteCheck: q.source.quote.trim() ? verifyQuote(q.source.quote, q.source.segmentIds, transcript) : null,
    })),
    contradictions: extraction.contradictions.map((c) => ({
      ...c,
      relatedStoryIds: keepStories(c.relatedStoryIds),
      statements: c.statements.map((st) => ({
        ...st,
        status: verifyQuote(st.quote, [st.segmentId], transcript).status,
      })),
    })),
    assumptions: extraction.assumptions.map((a) => ({
      ...a,
      relatedStoryIds: keepStories(a.relatedStoryIds),
      quoteCheck: a.source.quote.trim() ? verifyQuote(a.source.quote, a.source.segmentIds, transcript) : null,
    })),
  };
}
