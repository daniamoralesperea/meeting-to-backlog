import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DEMO_MODE } from "@/lib/demo";
import { FORMAT_LABEL } from "@/lib/format";
import { readMetrics } from "@/lib/metrics/log";
import { type MetricsSummary, type ReviewOutcome, summarizeMetrics } from "@/lib/metrics/summary";
import { listSessions } from "@/lib/session/store";

export const metadata = { title: "Usage metrics · Meeting to Backlog" };

/* Review outcome parts, in a fixed order. Colors are validated categorical slots (see globals.css). */
const PARTS: { key: keyof Omit<ReviewOutcome, "drafted">; label: string; color: string; ink: string }[] = [
  { key: "approvedUnedited", label: "Approved as drafted", color: "var(--series-1)", ink: "#ffffff" },
  { key: "approvedEdited", label: "Approved after edits", color: "var(--series-2)", ink: "var(--foreground)" },
  { key: "discarded", label: "Discarded", color: "var(--series-3)", ink: "var(--foreground)" },
  { key: "pending", label: "Not reviewed", color: "var(--series-muted)", ink: "var(--foreground)" },
];

const TARGET_LABEL: Record<string, string> = {
  jira: "Jira",
  "azure-devops": "Azure DevOps",
  "csv-jira": "Jira CSV",
  "csv-azure-devops": "ADO CSV",
  markdown: "Markdown",
};

const dash = "—";
const fmtPct = (v: number | null) => (v === null ? dash : `${Math.round(v)}%`);
const fmtNum = (v: number | null, digits = 1) => (v === null ? dash : Number(v.toFixed(digits)).toLocaleString());
const fmtMin = (v: number | null) => (v === null ? dash : `${fmtNum(v)} min`);
const fmtSec = (v: number | null) => (v === null ? dash : v >= 90 ? `${fmtNum(v / 60)} min` : `${Math.round(v)} s`);
const fmtUsd = (v: number | null) => (v === null ? dash : `$${v.toFixed(2)}`);
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function Tile({ label, value, note, hero = false }: { label: string; value: string; note: string; hero?: boolean }) {
  return (
    <div className={`rounded-xl border border-line bg-surface p-5 ${hero ? "sm:col-span-2 lg:row-span-2" : ""}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 font-semibold tracking-tight ${hero ? "text-6xl" : "text-3xl"}`}>{value}</p>
      <p className="mt-2 text-xs text-muted">{note}</p>
    </div>
  );
}

function Legend({ outcome }: { outcome?: ReviewOutcome }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {PARTS.map((p) => (
        <li key={p.key} className="flex items-center gap-2">
          <span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: p.color }} />
          <span>{p.label}</span>
          {outcome && <span className="text-muted">{outcome[p.key]}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Tall segmented bar: one whole (all drafted stories) split into review outcomes. */
function OutcomeBar({ outcome }: { outcome: ReviewOutcome }) {
  const parts = PARTS.filter((p) => outcome[p.key] > 0);
  return (
    <div
      role="img"
      aria-label={PARTS.map((p) => `${p.label}: ${outcome[p.key]} (${share(outcome[p.key], outcome.drafted)}%)`).join(", ")}
      className="flex h-7 gap-[2px]"
    >
      {parts.map((p) => {
        const pctValue = share(outcome[p.key], outcome.drafted);
        return (
          <div
            key={p.key}
            tabIndex={0}
            className="group relative flex items-center rounded px-2 text-xs font-semibold outline-offset-2"
            style={{ flexGrow: outcome[p.key], flexBasis: 0, background: p.color, color: p.ink }}
          >
            {pctValue >= 8 && <span>{pctValue}%</span>}
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-0 z-10 mb-2 hidden whitespace-nowrap rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-normal text-foreground shadow-sm group-hover:block group-focus:block"
            >
              <span className="font-medium">{p.label}</span> · {outcome[p.key]} of {outcome.drafted} stories · {pctValue}%
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Thin segmented bar for table rows: no text, the row's figures sit beside it. */
function ThinBar({ outcome }: { outcome: ReviewOutcome }) {
  return (
    <div
      role="img"
      aria-label={PARTS.map((p) => `${p.label}: ${outcome[p.key]}`).join(", ")}
      className="flex h-2 w-28 gap-[2px] overflow-hidden rounded-full"
    >
      {PARTS.filter((p) => outcome[p.key] > 0).map((p) => (
        <span key={p.key} style={{ flexGrow: outcome[p.key], flexBasis: 0, background: p.color }} title={`${p.label}: ${outcome[p.key]}`} />
      ))}
    </div>
  );
}

function Dashboard({ summary, openIds, scope }: { summary: MetricsSummary; openIds: Set<string>; scope: "real" | "samples" }) {
  if (summary.meetings === 0) {
    return (
      <div className="mt-8 rounded-xl border border-dashed border-line bg-surface p-10 text-center">
        <p className="font-medium">{scope === "real" ? "No real meetings yet." : "No sample runs yet."}</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          {scope === "real"
            ? "Numbers appear here after you draft a real meeting. Sample runs never count toward these metrics."
            : "Load a fictional sample on the home page and draft it to see numbers here."}
        </p>
      </div>
    );
  }

  return (
    <>
      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          hero
          label="Stories approved as drafted"
          value={fmtPct(summary.approvedUneditedPct)}
          note={
            summary.meetingsDelivered
              ? `Share of the ${summary.review.drafted} stories Claude drafted in ${summary.meetingsDelivered} sent meeting${summary.meetingsDelivered === 1 ? "" : "s"} that a reviewer approved without changing a word.`
              : "Appears after the first meeting is sent or exported."
          }
        />
        <Tile label="Median time to backlog" value={fmtMin(summary.medianMinutesToBacklog)} note="From loading the transcript to the first stories in Jira, Azure DevOps or a backlog CSV." />
        <Tile label="Stories per meeting" value={fmtNum(summary.storiesPerMeeting)} note={`Average across ${summary.meetings} drafted meeting${summary.meetings === 1 ? "" : "s"}.`} />
        <Tile label="Quotes verified" value={fmtPct(summary.quoteVerifiedPct)} note="Story and requirement quotes found word for word in the transcript." />
        <Tile
          label="Median draft time"
          value={fmtSec(summary.medianDraftSeconds)}
          note={`Both Claude passes. Average cost ${fmtUsd(summary.avgCostUsd)} per meeting.${summary.failedDrafts ? ` ${summary.failedDrafts} failed run${summary.failedDrafts === 1 ? "" : "s"}.` : ""}`}
        />
      </section>

      {summary.review.drafted > 0 && (
        <section className="mt-6 rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold">What reviewers did with the drafts</h2>
          <p className="mt-1 text-sm text-muted">
            {summary.review.drafted} drafted stories across {summary.meetingsDelivered} sent meeting{summary.meetingsDelivered === 1 ? "" : "s"}, as of each meeting&apos;s latest send or export.
          </p>
          <div className="mt-8">
            <OutcomeBar outcome={summary.review} />
          </div>
          <div className="mt-3">
            <Legend outcome={summary.review} />
          </div>
        </section>
      )}

      <section className="mt-6 overflow-x-auto rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 className="font-semibold">Meetings</h2>
          <Legend />
        </div>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              {["Date", "Format", "Words", "Stories", "Questions", "Contradictions", "Review", "As drafted", "To backlog", "Draft", "Cost", "Sent to", ""].map((h) => (
                <th key={h} scope="col" className="whitespace-nowrap px-4 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {summary.rows.map((r) => (
              <tr key={r.sessionId} className="border-b border-line last:border-0">
                <td className="whitespace-nowrap px-4 py-2.5">{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : dash}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{r.format ? (FORMAT_LABEL[r.format as keyof typeof FORMAT_LABEL] ?? r.format) : dash}</td>
                <td className="px-4 py-2.5">{r.wordCount?.toLocaleString() ?? dash}</td>
                <td className="px-4 py-2.5">{r.stories ?? dash}</td>
                <td className="px-4 py-2.5">{r.questions ?? dash}</td>
                <td className="px-4 py-2.5">{r.contradictions ?? dash}</td>
                <td className="px-4 py-2.5">{r.review ? <ThinBar outcome={r.review} /> : <span className="text-muted">Not sent</span>}</td>
                <td className="px-4 py-2.5">{r.review ? `${r.review.approvedUnedited}/${r.review.drafted}` : dash}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{fmtMin(r.minutesToBacklog)}</td>
                <td className="whitespace-nowrap px-4 py-2.5">{fmtSec(r.draftSeconds)}</td>
                <td className="px-4 py-2.5">{fmtUsd(r.costUsd)}</td>
                <td className="px-4 py-2.5">{r.targets.map((t) => TARGET_LABEL[t] ?? t).join(", ") || dash}</td>
                <td className="px-4 py-2.5">
                  {openIds.has(r.sessionId) ? (
                    <Link href={`/sessions/${r.sessionId}`} className="text-accent hover:underline">
                      Open
                    </Link>
                  ) : (
                    <span className="text-xs text-muted">Deleted</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

async function MetricsContent({ searchParams }: { searchParams: PageProps<"/metrics">["searchParams"] }) {
  await connection();
  const { data } = await searchParams;
  const scope = data === "samples" ? "samples" : "real";
  const [events, sessions] = await Promise.all([readMetrics(), listSessions()]);
  const summary = summarizeMetrics(events, scope);
  const counts = { real: summarizeMetrics(events, "real").meetings, samples: summarizeMetrics(events, "samples").meetings };
  const openIds = new Set(sessions.map((s) => s.id));

  return (
    <>
      <nav aria-label="Data set" className="mt-6 inline-flex rounded-lg border border-line bg-surface p-1 text-sm">
        {(["real", "samples"] as const).map((s) => (
          <Link
            key={s}
            href={s === "real" ? "/metrics" : "/metrics?data=samples"}
            aria-current={scope === s ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 ${scope === s ? "bg-accent text-white" : "text-muted hover:text-foreground"}`}
          >
            {s === "real" ? "Your meetings" : "Fictional samples"} ({counts[s]})
          </Link>
        ))}
      </nav>
      {scope === "samples" && (
        <p className="mt-3 text-sm text-warn">Fictional sample runs, for testing and demos only. They are not case-study results.</p>
      )}
      <Dashboard summary={summary} openIds={openIds} scope={scope} />
    </>
  );
}

export default function MetricsPage({ searchParams }: PageProps<"/metrics">) {
  if (DEMO_MODE) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Usage metrics</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          The public demo records nothing. When you run the app yourself, this page shows counts and timings from your
          own meetings, such as time from transcript to backlog and how many stories you approved as drafted.
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Usage metrics</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Counts and timings from real use of this tool. The log keeps no transcript text, names or story content, so it
        stays after you delete a meeting.
      </p>
      <Suspense fallback={<p className="mt-8 text-sm text-muted">Loading metrics…</p>}>
        <MetricsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
