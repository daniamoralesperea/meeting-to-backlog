import "server-only";
import { ADO_PRIORITY } from "@/lib/export/build";
import { criterionText, meetingTitle, storyStatement } from "@/lib/format";
import type { ReviewStory, Session } from "@/lib/session/types";
import { formatTime } from "@/lib/transcript/parse";
import type { BacklogTarget, CreatedItem, PreviewItem } from "./types";

function config() {
  const org = process.env.AZURE_DEVOPS_ORG?.trim();
  const project = process.env.AZURE_DEVOPS_PROJECT?.trim();
  const pat = process.env.AZURE_DEVOPS_PAT?.trim();
  const workItemType = process.env.AZURE_DEVOPS_WORK_ITEM_TYPE?.trim() || "User Story";
  // Agile ("User Story") and Scrum ("Product Backlog Item") have a dedicated Acceptance Criteria field. Basic does not.
  const hasCriteriaField = ["user story", "product backlog item"].includes(workItemType.toLowerCase());
  return { org, project, pat, workItemType, hasCriteriaField, ready: Boolean(org && project && pat) };
}

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function criteriaHtml(story: ReviewStory) {
  return `<ul>${story.acceptanceCriteria.map((ac) => `<li>${escape(criterionText(ac))}</li>`).join("")}</ul>`;
}

function descriptionHtml(session: Session, story: ReviewStory, includeCriteria: boolean) {
  const seg = session.transcript.segments.find((s) => s.id === story.quoteCheck.segmentIds[0]);
  const who = [seg?.speaker, formatTime(seg?.startSec ?? null)].filter(Boolean).join(", ");
  return [
    `<p>${escape(storyStatement(story))}</p>`,
    includeCriteria ? `<h3>Acceptance criteria</h3>${criteriaHtml(story)}` : "",
    `<h3>Why this priority</h3><p>${escape(story.priorityRationale)}</p>`,
    `<h3>Source</h3><blockquote>"${escape(story.source.quote)}"${who ? ` (${escape(who)})` : ""}</blockquote>`,
    `<p><em>Drafted from "${escape(meetingTitle(session))}" with Claude and reviewed before import.</em></p>`,
  ].join("");
}

function patch(session: Session, story: ReviewStory) {
  const c = config();
  const ops = [
    { op: "add", path: "/fields/System.Title", value: story.title },
    { op: "add", path: "/fields/System.Description", value: descriptionHtml(session, story, !c.hasCriteriaField) },
    { op: "add", path: "/fields/Microsoft.VSTS.Common.Priority", value: ADO_PRIORITY[story.priority] },
    { op: "add", path: "/fields/System.Tags", value: `meeting-to-backlog; moscow-${story.priority}` },
  ];
  if (c.hasCriteriaField) {
    ops.push({ op: "add", path: "/fields/Microsoft.VSTS.Common.AcceptanceCriteria", value: criteriaHtml(story) });
  }
  return ops;
}

export const azureDevOps: BacklogTarget = {
  name: "Azure DevOps",
  status() {
    const c = config();
    return { configured: c.ready, label: c.ready ? `${c.org} / ${c.project}` : null };
  },
  preview(session, stories): PreviewItem[] {
    const c = config();
    return stories.map((s) => ({
      storyId: s.id,
      title: s.title,
      summary: `${c.workItemType} in ${c.project || "(project not set)"} · priority ${ADO_PRIORITY[s.priority]} · tags meeting-to-backlog, moscow-${s.priority}`,
      payload: patch(session, s),
    }));
  },
  async create(session, story): Promise<CreatedItem> {
    const c = config();
    if (!c.ready) throw new Error("Azure DevOps is not configured.");
    const url = `https://dev.azure.com/${encodeURIComponent(c.org!)}/${encodeURIComponent(c.project!)}/_apis/wit/workitems/$${encodeURIComponent(c.workItemType)}?api-version=7.1`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`:${c.pat}`).toString("base64")}`,
        "Content-Type": "application/json-patch+json",
        Accept: "application/json",
      },
      body: JSON.stringify(patch(session, story)),
    });
    const raw = await res.text();
    let data: { id?: number; message?: string; _links?: { html?: { href?: string } } } = {};
    try {
      data = JSON.parse(raw);
    } catch {
      // Azure DevOps returns an HTML sign-in page when the token is wrong.
    }
    if (!res.ok || !data.id) {
      throw new Error(`Azure DevOps ${res.status}: ${data.message ?? (res.status === 203 ? "check the personal access token" : res.statusText)}`);
    }
    return { key: `#${data.id}`, url: data._links?.html?.href ?? `https://dev.azure.com/${c.org}/${c.project}/_workitems/edit/${data.id}` };
  },
};
