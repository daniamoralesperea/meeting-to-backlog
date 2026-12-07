import { PRIORITY_LABEL, criterionText, meetingTitle, storyStatement } from "@/lib/format";
import type { ReviewStory, Session } from "@/lib/session/types";
import { formatTime } from "@/lib/transcript/parse";

export function approvedStories(session: Session): ReviewStory[] {
  return session.extraction?.stories.filter((s) => s.status === "approved") ?? [];
}

function sourceLine(session: Session, story: ReviewStory): string {
  const seg = session.transcript.segments.find((s) => s.id === story.quoteCheck.segmentIds[0]);
  const who = [seg?.speaker, formatTime(seg?.startSec ?? null)].filter(Boolean).join(", ");
  return `"${story.source.quote}"${who ? ` (${who})` : ""}`;
}

/** Plain-text body used in CSV descriptions. */
export function storyDescription(session: Session, story: ReviewStory, includeCriteria = true): string {
  const parts = [storyStatement(story)];
  if (includeCriteria) {
    parts.push(`Acceptance criteria:\n${story.acceptanceCriteria.map((ac) => `- ${criterionText(ac)}`).join("\n")}`);
  }
  parts.push(`Priority rationale: ${story.priorityRationale}`);
  parts.push(`Source: ${sourceLine(session, story)}`);
  parts.push(`Drafted from "${meetingTitle(session)}" with Claude and reviewed before import.`);
  return parts.join("\n\n");
}

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const csvRow = (cells: (string | number)[]) => cells.map(csvCell).join(",");

export const JIRA_PRIORITY = { must: "High", should: "Medium", could: "Low", wont: "Lowest" } as const;
export const ADO_PRIORITY = { must: 1, should: 2, could: 3, wont: 4 } as const;

/** Columns map directly in Jira's CSV importer (System > External system import > CSV). */
export function toJiraCsv(session: Session): string {
  const rows = approvedStories(session).map((s) =>
    csvRow([s.title, "Story", storyDescription(session, s), JIRA_PRIORITY[s.priority], "meeting-to-backlog", `moscow-${s.priority}`]),
  );
  return [csvRow(["Summary", "Issue Type", "Description", "Priority", "Labels", "Labels"]), ...rows].join("\r\n");
}

/** Columns match Azure Boards' CSV import (Boards > Work items > Import from CSV). */
export function toAzureDevOpsCsv(session: Session): string {
  const rows = approvedStories(session).map((s) =>
    csvRow([
      "User Story",
      s.title,
      storyDescription(session, s, false),
      s.acceptanceCriteria.map((ac) => `- ${criterionText(ac)}`).join("\n"),
      ADO_PRIORITY[s.priority],
      `meeting-to-backlog; moscow-${s.priority}`,
    ]),
  );
  return [csvRow(["Work Item Type", "Title", "Description", "Acceptance Criteria", "Priority", "Tags"]), ...rows].join(
    "\r\n",
  );
}

export function toMarkdown(session: Session): string {
  const x = session.extraction;
  if (!x) return "";
  const t = session.transcript;
  const approved = approvedStories(session);
  const notIncluded = x.stories.filter((s) => s.status !== "approved");
  const lines: string[] = [];

  lines.push(`# ${meetingTitle(session)}: backlog draft`, "");
  lines.push(
    `Source: ${t.sourceName} · ${t.attendees.length} participants · drafted with ${session.run?.model ?? "Claude"} · reviewed by a person before export.`,
    "",
  );
  lines.push("## Summary", "", x.meetingSummary, "");

  lines.push(`## Approved user stories (${approved.length})`, "");
  for (const s of approved) {
    lines.push(`### ${s.id} · ${s.title} (${PRIORITY_LABEL[s.priority]})`, "");
    lines.push(storyStatement(s), "");
    lines.push("**Acceptance criteria**", "");
    for (const ac of s.acceptanceCriteria) lines.push(`- ${criterionText(ac)}`);
    lines.push("");
    lines.push(`> ${sourceLine(session, s)}`, "");
    const links = [
      s.requirementIds.length ? `Requirements: ${s.requirementIds.join(", ")}` : "",
      s.blockedByQuestionIds.length ? `Blocked by: ${s.blockedByQuestionIds.join(", ")}` : "",
    ].filter(Boolean);
    if (links.length) lines.push(links.join(" · "), "");
  }

  lines.push(`## Requirements (${x.requirements.length})`, "", "| ID | Type | Area | Statement |", "| --- | --- | --- | --- |");
  for (const r of x.requirements) {
    lines.push(`| ${r.id} | ${r.type === "functional" ? "Functional" : "Non-functional"} | ${r.area} | ${r.statement.replace(/\|/g, "/")} |`);
  }
  lines.push("");

  lines.push(`## Open questions (${x.openQuestions.length})`, "");
  for (const q of x.openQuestions) lines.push(`- **${q.id}** ${q.question} *Ask: ${q.askWho}.* ${q.whyItMatters}`);
  lines.push("");

  lines.push(`## Contradictions (${x.contradictions.length})`, "");
  for (const c of x.contradictions) {
    lines.push(`### ${c.id} · ${c.topic}`, "");
    for (const st of c.statements) lines.push(`- ${st.speaker}: "${st.quote}"`);
    lines.push("", `Decision needed: ${c.questionToResolve}`, "");
  }

  lines.push(`## Assumptions to validate (${x.assumptions.length})`, "");
  for (const a of x.assumptions) lines.push(`- **${a.id}** ${a.assumption} *Risk if wrong:* ${a.riskIfWrong} *Validate with:* ${a.validateWith}.`);
  lines.push("");

  if (notIncluded.length) {
    lines.push("## Not included", "");
    for (const s of notIncluded) lines.push(`- ${s.id} · ${s.title} (${s.status === "discarded" ? "discarded" : "not reviewed"})`);
    lines.push("");
  }
  return lines.join("\n");
}

/** Open questions and contradictions grouped by who can answer them, ready to paste into an email. */
export function toFollowUpQuestions(session: Session): string {
  const x = session.extraction;
  if (!x) return "";
  const groups = new Map<string, string[]>();
  for (const q of x.openQuestions) {
    const list = groups.get(q.askWho) ?? [];
    list.push(q.question);
    groups.set(q.askWho, list);
  }
  const lines = [`Follow-up questions from "${meetingTitle(session)}"`, ""];
  for (const [who, questions] of groups) {
    lines.push(`For ${who}:`);
    questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
    lines.push("");
  }
  if (x.contradictions.length) {
    lines.push("Decisions we need to align on:");
    x.contradictions.forEach((c, i) => lines.push(`${i + 1}. ${c.questionToResolve}`));
  }
  return lines.join("\n").trim();
}

export type ExportFormat = "csv-jira" | "csv-azure-devops" | "markdown";

const fileSlug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "meeting";

/** The export file for a format. Used by the export API and, in the public demo, by the browser. */
export function buildExportFile(session: Session, format: ExportFormat): { name: string; type: string; content: string } {
  const base = fileSlug(meetingTitle(session));
  if (format === "csv-jira") return { name: `${base}-jira.csv`, type: "text/csv", content: toJiraCsv(session) };
  if (format === "csv-azure-devops") return { name: `${base}-azure-devops.csv`, type: "text/csv", content: toAzureDevOpsCsv(session) };
  return { name: `${base}-backlog.md`, type: "text/markdown", content: toMarkdown(session) };
}
