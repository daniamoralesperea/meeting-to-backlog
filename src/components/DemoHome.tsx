import Link from "next/link";
import { DEMO_SESSIONS } from "@/demo";
import { REPO_URL } from "@/lib/demo";
import { meetingTitle } from "@/lib/format";
import { SAMPLES } from "@/lib/samples";

/** Home page of the public demo: the three fictional meetings, already drafted by Claude. */
export function DemoHome() {
  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Turn a stakeholder meeting into backlog-ready stories.</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Claude drafts requirements, user stories, open questions and contradictions from the transcript. You review
          every story before anything reaches Jira or Azure DevOps.
        </p>

        <div className="mt-8 rounded-lg border border-accent/30 bg-accent-soft px-4 py-3 text-sm">
          <p className="font-medium">This is a live demo with three fictional meetings.</p>
          <p className="mt-1 text-muted">
            Claude already drafted each one. Review, edit, approve or discard the stories, then export them as CSV or
            Markdown. Your changes stay in this browser and nothing is sent anywhere.
          </p>
        </div>

        <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-muted">Pick a meeting to review</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {DEMO_SESSIONS.map((session) => {
            const sample = SAMPLES.find((s) => s.file === session.transcript.sourceName);
            const extraction = session.extraction;
            const blockers = (extraction?.openQuestions.length ?? 0) + (extraction?.contradictions.length ?? 0);
            return (
              <li key={session.id}>
                <Link
                  href={`/sessions/${session.id}`}
                  className="group flex h-full flex-col rounded-lg border border-line bg-surface p-4 hover:border-accent"
                >
                  <span className="text-xs text-muted">{sample?.source ?? session.transcript.sourceName}</span>
                  <span className="mt-1 font-medium group-hover:text-accent">{sample?.label ?? meetingTitle(session)}</span>
                  {sample && <span className="mt-1 text-sm text-muted">{sample.description}</span>}
                  <span className="mt-auto pt-3 text-xs text-muted">
                    {extraction?.stories.length ?? 0} stories · {blockers} open questions and contradictions
                  </span>
                  <span className="mt-2 text-sm font-medium text-accent">Review the draft →</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <aside className="space-y-4">
        <div className="rounded-lg border border-line bg-surface p-4">
          <h2 className="font-semibold">Run it on your own meetings</h2>
          <p className="mt-2 text-sm text-muted">
            Download the app from GitHub and run it on your computer with your own Claude API key. It reads Teams, Zoom
            and Google Meet transcripts and can create the approved stories in Jira or Azure DevOps. Transcripts stay on
            your machine.
          </p>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block rounded-md bg-accent px-4 py-2 text-sm font-medium text-white"
          >
            Get the code on GitHub
          </a>
        </div>
        <div className="rounded-lg border border-line bg-surface p-4 text-sm text-muted">
          <h2 className="font-semibold text-foreground">What to try</h2>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Open a story and read the quote it came from in the transcript.</li>
            <li>Find a story marked blocked and follow it to the contradiction.</li>
            <li>Approve a few stories and preview the Jira request.</li>
            <li>Export the approved stories as CSV.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
