/** The bundled fictional transcripts. Shared by the UI and the API. */
export const SAMPLES = [
  {
    file: "google-meet-pm-workflows.docx",
    label: "PM workflows discovery",
    source: "Google Meet export (.docx)",
    description: "Budget tracking, timesheets and change orders with operations, PMs and IT.",
  },
  {
    file: "teams-rfi-submittals-workshop.vtt",
    label: "RFI and submittals workshop",
    source: "Teams captions (.vtt)",
    description: "Construction-phase RFIs, submittal review, file sizes and record retention.",
  },
  {
    file: "zoom-billing-followup.txt",
    label: "Billing and finance follow-up",
    source: "Pasted text",
    description: "Invoicing, budget approvals, accounting data and access to rates.",
  },
] as const;

export type SampleFile = (typeof SAMPLES)[number]["file"];

export function isSampleFile(value: string): value is SampleFile {
  return SAMPLES.some((s) => s.file === value);
}
