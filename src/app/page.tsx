import { DemoHome } from "@/components/DemoHome";
import { NewSessionForm } from "@/components/NewSessionForm";
import { RecentSessions } from "@/components/RecentSessions";
import { DEMO_MODE } from "@/lib/demo";

export default function Home() {
  if (DEMO_MODE) return <DemoHome />;

  const driveConfigured = Boolean(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && process.env.NEXT_PUBLIC_GOOGLE_API_KEY && process.env.NEXT_PUBLIC_GOOGLE_APP_ID,
  );

  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Turn a stakeholder meeting into backlog-ready stories.</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Claude drafts requirements, user stories, open questions and contradictions from the transcript. You review
          every story before anything reaches Jira or Azure DevOps.
        </p>
        <div className="mt-8">
          <NewSessionForm driveConfigured={driveConfigured} />
        </div>
      </section>
      <aside>
        <RecentSessions />
      </aside>
    </div>
  );
}
