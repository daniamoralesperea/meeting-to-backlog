import { describe, expect, it } from "vitest";
import { criterionText, openValues, storyStatement } from "@/lib/format";

describe("storyStatement", () => {
  it("keeps the pronoun I, acronyms and names as written", () => {
    expect(storyStatement({ asA: "engineer assigned to an RFI", iWant: "a reminder", soThat: "RFIs no longer land in whatever inbox" })).toBe(
      "As an engineer assigned to an RFI, I want a reminder, so that RFIs no longer land in whatever inbox.",
    );
    expect(storyStatement({ asA: "PM", iWant: "to see status", soThat: "I respond on time." })).toBe(
      "As a PM, I want to see status, so that I respond on time.",
    );
  });

  it("strips repeated prefixes and lowercases common openers", () => {
    expect(storyStatement({ asA: "As a controller", iWant: "I want to export WIP", soThat: "So that The team can bill" })).toBe(
      "As a controller, I want to export WIP, so that the team can bill.",
    );
  });
});

describe("criterionText", () => {
  it("joins Given/When/Then without breaking capitals", () => {
    expect(criterionText({ given: "An RFI received", when: "I create the record", then: "Waypoint numbers it" })).toBe(
      "Given an RFI received, when I create the record, then Waypoint numbers it.",
    );
  });
});

describe("openValues", () => {
  it("finds values the draft left open", () => {
    const story = {
      iWant: "an alert",
      soThat: "I can act early",
      acceptanceCriteria: [
        { given: "a phase", when: "spend reaches [threshold TBD: stakeholders disagree]", then: "I get an email" },
        { given: "records", when: "[retention period tbd]", then: "they are kept" },
      ],
    };
    expect(openValues(story)).toEqual(["[threshold TBD: stakeholders disagree]", "[retention period tbd]"]);
    expect(openValues({ ...story, acceptanceCriteria: [] })).toEqual([]);
  });
});
