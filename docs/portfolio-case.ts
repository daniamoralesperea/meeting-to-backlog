/*
 * Draft case study for daniamoralespe.com (Automation & integrations).
 * Replaces the "Claude Code project — coming soon" card.
 *
 * - Names in screenshots are fictional (the "Waypoint" sample meetings).
 * - `results` lists the metrics to report, with no values yet. Fill each value from the app's
 *   Metrics page, "Your meetings" tab, after real use. Sample runs never count.
 * - Shots without `image` are still to capture (Jira and Azure DevOps need the demo accounts).
 * - `demo` is left out until the video is recorded (script: docs/demo-script.md).
 * - Live demo (fictional meetings, no Claude calls): https://meeting-to-backlog.vercel.app/
 *   Code: https://github.com/daniamoralesperea/meeting-to-backlog
 */
export const meetingToBacklog = {
  slug: "meeting-to-backlog",
  title: "Meeting to Backlog",
  tools: ["Claude Code", "Claude API (Opus 5.5)", "Next.js", "TypeScript", "Jira REST API", "Azure DevOps REST API", "Google Drive"],
  tint: "#1f6f78",
  problem:
    "Turning a stakeholder meeting into a backlog means rereading the whole transcript, and open disagreements can reach the backlog as if they were decided.",
  solution:
    "I built a tool with Claude Code that reads a Teams, Zoom or Google Meet transcript and drafts requirements, user stories with Given/When/Then criteria, open questions, contradictions and assumptions. Every item cites the words it came from, and the app checks each quote against the transcript. When stakeholders disagree, the value stays open and the story is marked as blocked. I review, edit and approve each story next to its evidence before it goes to Jira or Azure DevOps.",
  flows: [
    {
      label: "Draft",
      trigger: "A meeting ends and the transcript is saved to Google Drive, or exported from Teams or Zoom.",
      steps: [
        "Import the transcript from Drive, or upload a .vtt, .docx or .txt file.",
        "Claude drafts requirements and user stories with acceptance criteria and a MoSCoW priority.",
        "A second pass checks the draft against the transcript for open questions, contradictions and assumptions.",
        "The app checks every quote word for word against the transcript.",
      ],
      outcome: "A backlog draft where every item points to the words it came from.",
    },
    {
      label: "Review",
      trigger: "The draft is ready.",
      steps: [
        "Read each story next to the highlighted transcript turns.",
        "Edit the wording, criteria or priority, or discard the story.",
        "Disputed values stay marked TBD and link to the contradiction that blocks them.",
        "Copy a follow-up email with the open questions grouped by who can answer them.",
      ],
      outcome: "Only stories a person approved move forward.",
    },
    {
      label: "Deliver",
      trigger: "Stories are approved.",
      steps: [
        "Preview the exact request before anything is created.",
        "Create the work items in Jira or Azure DevOps, or export CSV and Markdown.",
        "Log the time from transcript to backlog and how many stories were approved without edits.",
      ],
      outcome: "Approved stories in the backlog, each with its acceptance criteria and source quote.",
    },
  ],
  shots: [
    {
      caption: "Each story sits next to the transcript turns it came from.",
      alt: "Review screen with a list of user stories, an editable story with Given/When/Then criteria, and the meeting transcript with the supporting quote highlighted.",
      image: "/work/meeting-to-backlog/review-screen.png",
      width: 2880,
      height: 1800,
    },
    {
      caption: "Contradictions are quoted from both sides and linked to the stories they block.",
      alt: "Questions and risks tab showing a contradiction about an alert threshold, with one stakeholder asking for 75 percent and another for 90 percent.",
      image: "/work/meeting-to-backlog/contradictions.png",
      width: 2880,
      height: 1800,
    },
    {
      caption: "Nothing is created until I see the exact request.",
      alt: "Send dialog with a preview of the Jira issues to be created and the request body for one of them.",
      image: "/work/meeting-to-backlog/send-preview.png",
      width: 2880,
      height: 1800,
    },
    {
      caption: "Approved stories in Jira, with the acceptance criteria and source quote.",
      alt: "Jira board in a fictional demo project showing the created user stories.",
    },
    {
      caption: "The same stories as Azure DevOps work items.",
      alt: "Azure DevOps backlog in a fictional demo project showing the created user stories.",
    },
  ],
  results: [
    { label: "Median time from transcript to backlog" },
    { label: "User stories per meeting" },
    { label: "Stories approved without edits" },
    { label: "Meetings processed" },
  ],
};
