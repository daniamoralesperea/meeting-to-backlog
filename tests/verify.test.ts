import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { prepareForReview, isEdited } from "@/lib/extraction/review";
import { combinePasses, type Extraction } from "@/lib/extraction/schema";
import { normalize, verifyQuote } from "@/lib/extraction/verify";
import { parseTranscript } from "@/lib/transcript/parse";

const vtt = await readFile(path.resolve(__dirname, "..", "samples", "teams-rfi-submittals-workshop.vtt"), "utf8");
const t = parseTranscript(vtt, "teams-rfi-submittals-workshop.vtt");
const idOf = (snippet: string) => t.segments.find((s) => s.text.includes(snippet))!.id;

describe("verifyQuote", () => {
  const retention = idOf("seven years after project closeout");
  const dot = idOf("state DOT contracts require ten years");

  it("normalizes case, curly quotes and punctuation", () => {
    expect(normalize("It’s “Approved as Noted”!")).toBe("it's approved as noted");
  });

  it("verifies a literal quote in the cited segment", () => {
    const check = verifyQuote("Company policy is to keep project records for seven years", [retention], t);
    expect(check).toEqual({ status: "verified", segmentIds: [retention] });
  });

  it("relocates a literal quote cited against the wrong segment", () => {
    const check = verifyQuote("our state DOT contracts require ten years", [retention], t);
    expect(check).toEqual({ status: "verified", segmentIds: [dot] });
  });

  it("checks ellipsis-joined fragments one by one", () => {
    const check = verifyQuote("Every status change … needs to be logged", [retention], t);
    expect(check.status).toBe("verified");
  });

  it("marks a light paraphrase as close", () => {
    const check = verifyQuote("Company policy is to keep all project records for seven years", [retention], t);
    expect(check.status).toBe("close");
  });

  it("rejects an invented quote", () => {
    const check = verifyQuote("We need integration with SAP by January", [retention], t);
    expect(check.status).toBe("not_found");
  });
});

describe("prepareForReview", () => {
  const source = { segmentIds: [idOf("seven years after project closeout")], quote: "keep project records for seven years" };
  const extraction: Extraction = {
    meetingTitle: "RFI workshop",
    meetingSummary: "Test",
    requirements: [{ id: "NFR-01", type: "non_functional", area: "Compliance", statement: "Keep records.", source }],
    stories: [
      {
        id: "US-01",
        title: "Keep audit history",
        asA: "QA/QC manager",
        iWant: "an uneditable history",
        soThat: "we can answer claims",
        acceptanceCriteria: [{ given: "a status change", when: "it is saved", then: "it is logged" }],
        priority: "must",
        priorityRationale: "Claims risk.",
        requirementIds: ["NFR-01", "NFR-99"],
        investConcerns: [],
        splitSuggestion: "",
        blockedByQuestionIds: ["C-01", "Q-42"],
        source,
      },
    ],
    openQuestions: [],
    contradictions: [
      {
        id: "C-01",
        topic: "Retention",
        statements: [{ speaker: "Grace Liu", segmentId: source.segmentIds[0], quote: "seven years after project closeout" }],
        questionToResolve: "Seven or ten years?",
        relatedStoryIds: ["US-01", "US-77"],
      },
    ],
    assumptions: [],
  };

  const reviewed = prepareForReview(extraction, t);

  it("adds review state and quote checks", () => {
    expect(reviewed.stories[0].status).toBe("pending");
    expect(reviewed.stories[0].quoteCheck.status).toBe("verified");
    expect(reviewed.contradictions[0].statements[0].status).toBe("verified");
  });

  it("drops dangling cross-references", () => {
    expect(reviewed.stories[0].requirementIds).toEqual(["NFR-01"]);
    expect(reviewed.stories[0].blockedByQuestionIds).toEqual(["C-01"]);
    expect(reviewed.contradictions[0].relatedStoryIds).toEqual(["US-01"]);
  });

  it("detects reviewer edits", () => {
    const story = reviewed.stories[0];
    expect(isEdited(story)).toBe(false);
    expect(isEdited({ ...story, priority: "should" })).toBe(true);
  });
});

describe("combinePasses", () => {
  it("derives each story's blockers from the gap analysis", () => {
    const source = { segmentIds: [], quote: "" };
    const story = {
      id: "US-01", title: "T", asA: "PM", iWant: "x", soThat: "y", acceptanceCriteria: [], priority: "must" as const,
      priorityRationale: "", requirementIds: [], investConcerns: [], splitSuggestion: "", source,
    };
    const combined = combinePasses(
      { meetingTitle: "", meetingSummary: "", requirements: [], stories: [story, { ...story, id: "US-02" }] },
      {
        openQuestions: [{ id: "Q-01", question: "?", askWho: "CFO", whyItMatters: "", relatedStoryIds: ["US-02"], source }],
        contradictions: [{ id: "C-01", topic: "t", statements: [], questionToResolve: "?", relatedStoryIds: ["US-01", "US-02"] }],
        assumptions: [{ id: "A-01", assumption: "a", riskIfWrong: "r", validateWith: "IT", relatedStoryIds: ["US-01"], source }],
      },
    );
    expect(combined.stories.map((s) => s.blockedByQuestionIds)).toEqual([["C-01"], ["Q-01", "C-01"]]);
    expect(combined.assumptions).toHaveLength(1);
  });
});
