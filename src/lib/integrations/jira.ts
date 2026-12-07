import "server-only";
import { JIRA_PRIORITY } from "@/lib/export/build";
import { criterionText, meetingTitle, storyStatement } from "@/lib/format";
import type { ReviewStory, Session } from "@/lib/session/types";
import { formatTime } from "@/lib/transcript/parse";
import type { BacklogTarget, CreatedItem, PreviewItem } from "./types";

function config() {
  const baseUrl = process.env.JIRA_BASE_URL?.replace(/\/+$/, "");
  const email = process.env.JIRA_EMAIL;
  const token = process.env.JIRA_API_TOKEN;
  const projectKey = process.env.JIRA_PROJECT_KEY;
  const issueType = process.env.JIRA_ISSUE_TYPE || "Story";
  const setPriority = process.env.JIRA_SET_PRIORITY === "true";
  const ready = Boolean(baseUrl && !baseUrl.includes("your-site") && email && token && projectKey);
  return { baseUrl, email, token, projectKey, issueType, setPriority, ready };
}

// Atlassian Document Format helpers
const text = (value: string, strong = false) => ({ type: "text", text: value, ...(strong ? { marks: [{ type: "strong" }] } : {}) });
const paragraph = (...content: object[]) => ({ type: "paragraph", content });
const heading = (value: string) => ({ type: "heading", attrs: { level: 3 }, content: [text(value)] });

function description(session: Session, story: ReviewStory) {
  const seg = session.transcript.segments.find((s) => s.id === story.quoteCheck.segmentIds[0]);
  const who = [seg?.speaker, formatTime(seg?.startSec ?? null)].filter(Boolean).join(", ");
  return {
    type: "doc",
    version: 1,
    content: [
      paragraph(text(storyStatement(story))),
      heading("Acceptance criteria"),
      {
        type: "bulletList",
        content: story.acceptanceCriteria.map((ac) => ({ type: "listItem", content: [paragraph(text(criterionText(ac)))] })),
      },
      heading("Why this priority"),
      paragraph(text(story.priorityRationale)),
      heading("Source"),
      { type: "blockquote", content: [paragraph(text(`"${story.source.quote}"${who ? ` (${who})` : ""}`))] },
      paragraph(text(`Drafted from "${meetingTitle(session)}" with Claude and reviewed before import.`)),
    ],
  };
}

function payload(session: Session, story: ReviewStory) {
  const c = config();
  return {
    fields: {
      project: { key: c.projectKey },
      issuetype: { name: c.issueType },
      summary: story.title,
      description: description(session, story),
      labels: ["meeting-to-backlog", `moscow-${story.priority}`],
      ...(c.setPriority ? { priority: { name: JIRA_PRIORITY[story.priority] } } : {}),
    },
  };
}

export const jira: BacklogTarget = {
  name: "Jira",
  status() {
    const c = config();
    return { configured: c.ready, label: c.ready ? `${c.projectKey} · ${new URL(c.baseUrl!).host}` : null };
  },
  preview(session, stories): PreviewItem[] {
    const c = config();
    return stories.map((s) => ({
      storyId: s.id,
      title: s.title,
      summary: `${c.issueType} in ${c.projectKey || "(project not set)"} · labels meeting-to-backlog, moscow-${s.priority}${c.setPriority ? ` · priority ${JIRA_PRIORITY[s.priority]}` : ""}`,
      payload: payload(session, s),
    }));
  },
  async create(session, story): Promise<CreatedItem> {
    const c = config();
    if (!c.ready) throw new Error("Jira is not configured.");
    const res = await fetch(`${c.baseUrl}/rest/api/3/issue`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${c.email}:${c.token}`).toString("base64")}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload(session, story)),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = [...(data.errorMessages ?? []), ...Object.values(data.errors ?? {})].join(" ");
      throw new Error(`Jira ${res.status}: ${detail || res.statusText}`);
    }
    return { key: data.key, url: `${c.baseUrl}/browse/${data.key}` };
  },
};
