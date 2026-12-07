import { Suspense } from "react";
import { SessionScreen } from "@/components/SessionScreen";

async function SessionLoader({ params }: { params: PageProps<"/sessions/[id]">["params"] }) {
  const { id } = await params;
  return <SessionScreen id={id} />;
}

export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-7xl px-6 py-10 text-muted">Loading meeting…</p>}>
      <SessionLoader params={params} />
    </Suspense>
  );
}
