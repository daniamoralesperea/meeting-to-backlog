import { describe, expect, it } from "vitest";
import { approvedStories, toAzureDevOpsCsv, toFollowUpQuestions, toJiraCsv } from "@/lib/export/build";
import type { ReviewStory, Session } from "@/lib/session/types";

const source = { segmentIds: ["S002"], quote: "we log them in a shared spreadsheet" };
const story = (id: string, status: ReviewStory["status"], title: string): ReviewStory => ({
  id,
  title,
  asA: "project engineer",
  iWant: "one RFI log",
  soThat: "deadlines are not missed",
  acceptanceCriteria: [{ given: "an RFI", when: "it is logged", then: "it has an owner" }],
  priority: "must",
  priorityRationale: "Core pain.",
  requirementIds: [],
  investConcerns: [],
  splitSuggestion: "",
  blockedByQuestionIds: [],
  source,
  quoteCheck: { status: "verified", segmentIds: ["S002"] },
  status,
  original: { title, asA: "project engineer", iWant: "one RFI log", soThat: "deadlines are not missed", acceptanceCriteria: [], priority: "must" },
});

const session: Session = {
  id: "s1",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  isSample: true,
  transcript: {
    title: null,
    sourceName: "workshop.vtt",
    format: "vtt",
    attendees: ["Grace Liu"],
    segments: [{ id: "S002", speaker: "Grace Liu", startSec: 15, text: "we log them in a shared spreadsheet" }],
    durationSec: 60,
    wordCount: 7,
  },
  run: null,
  extraction: {
    meetingTitle: "RFI workshop",
    meetingSummary: "",
    requirements: [],
    stories: [story("US-01", "approved", 'Log RFIs, "fast"'), story("US-02", "discarded", "Portal")],
    openQuestions: [
      { id: "Q-01", question: "Who sets the due date?", askWho: "Ben", whyItMatters: "", relatedStoryIds: [], source, quoteCheck: null },
      { id: "Q-02", question: "Who routes submittals?", askWho: "Sofia", whyItMatters: "", relatedStoryIds: [], source, quoteCheck: null },
      { id: "Q-03", question: "Is 200 MB enough?", askWho: "Ben", whyItMatters: "", relatedStoryIds: [], source, quoteCheck: null },
    ],
    contradictions: [{ id: "C-01", topic: "Retention", statements: [], questionToResolve: "Seven or ten years?", relatedStoryIds: [] }],
    assumptions: [],
  },
  deliveries: [],
};

describe("exports", () => {
  it("only includes approved stories", () => {
    expect(approvedStories(session).map((s) => s.id)).toEqual(["US-01"]);
    expect(toJiraCsv(session)).not.toContain("Portal");
  });

  it("escapes quotes and commas in CSV fields", () => {
    expect(toJiraCsv(session).split("\n")[1]).toMatch(/^"Log RFIs, ""fast""",Story,/);
    expect(toAzureDevOpsCsv(session).split("\n")[1]).toMatch(/^User Story,"Log RFIs, ""fast""",/);
  });

  it("groups follow-up questions by who can answer them", () => {
    expect(toFollowUpQuestions(session)).toBe(
      [
        'Follow-up questions from "RFI workshop"',
        "",
        "For Ben:",
        "1. Who sets the due date?",
        "2. Is 200 MB enough?",
        "",
        "For Sofia:",
        "1. Who routes submittals?",
        "",
        "Decisions we need to align on:",
        "1. Seven or ten years?",
      ].join("\n"),
    );
  });
});
