import type { AcceptanceCriterion, Story } from "@/lib/extraction/schema";
import type { Session } from "@/lib/session/types";
import type { TranscriptFormat } from "@/lib/transcript/types";

export const FORMAT_LABEL: Record<TranscriptFormat, string> = {
  "google-meet": "Google Meet",
  "teams-docx": "Teams (.docx)",
  vtt: "Captions (.vtt)",
  "timestamped-lines": "Timestamped text",
  "speaker-lines": "Speaker text",
  plain: "Plain text",
};

/** The transcript's own title, then the one Claude suggested, then the file name. */
export function meetingTitle(session: Pick<Session, "transcript" | "extraction">): string {
  return session.transcript.title ?? (session.extraction?.meetingTitle || session.transcript.sourceName);
}

export const PRIORITY_LABEL: Record<Story["priority"], string> = {
  must: "Must",
  should: "Should",
  could: "Could",
  wont: "Won't (this phase)",
};

const trimEnd = (text: string) => text.trim().replace(/[.\s]+$/, "");
// Only common opening words get lowercased, so "I", acronyms (RFIs) and names (Waypoint, Grace) stay as written.
const COMMON_OPENERS = new Set(
  "a an the this that these those my our their his her its it they we you he she each every any all no some both there when after before if once only".split(" "),
);
const lowerFirst = (text: string) => {
  const first = text.match(/^[A-Za-z]+/)?.[0] ?? "";
  return COMMON_OPENERS.has(first.toLowerCase()) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
};

export function storyStatement(story: Pick<Story, "asA" | "iWant" | "soThat">): string {
  const role = trimEnd(story.asA).replace(/^as an? /i, "");
  const article = /^[aeiou]/i.test(role) ? "an" : "a";
  const want = lowerFirst(trimEnd(story.iWant).replace(/^i want( to)? /i, (m) => (m.toLowerCase().endsWith("to ") ? "to " : "")));
  const value = lowerFirst(trimEnd(story.soThat).replace(/^so that /i, ""));
  return `As ${article} ${role}, I want ${want}, so that ${value}.`;
}

/** Values the draft left open on purpose, written like "[threshold TBD: stakeholders disagree]". */
export function openValues(story: Pick<Story, "iWant" | "soThat" | "acceptanceCriteria">): string[] {
  const text = [story.iWant, story.soThat, ...story.acceptanceCriteria.flatMap((ac) => [ac.given, ac.when, ac.then])].join(" ");
  return [...new Set(text.match(/\[[^\]]*\bTBD\b[^\]]*\]/gi) ?? [])];
}

export function criterionText(ac: AcceptanceCriterion): string {
  const clean = (text: string, word: string) => lowerFirst(trimEnd(text).replace(new RegExp(`^${word} `, "i"), ""));
  return `Given ${clean(ac.given, "given")}, when ${clean(ac.when, "when")}, then ${clean(ac.then, "then")}.`;
}
