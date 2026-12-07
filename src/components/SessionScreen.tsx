"use client";

import { useCallback, useEffect, useState } from "react";
import { DEMO_MODE, withDemoEdits } from "@/lib/demo";
import type { Session } from "@/lib/session/types";
import { ExtractPanel } from "./ExtractPanel";
import { ReviewScreen } from "./review/ReviewScreen";

export function SessionScreen({ id }: { id: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/sessions/${id}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("not found"))))
      .then((data: Session) => setSession(DEMO_MODE ? withDemoEdits(data) : data))
      .catch(() => setError("This meeting was not found. It may have been deleted."));
  }, [id]);

  useEffect(load, [load]);

  if (error) return <p className="mx-auto max-w-7xl px-6 py-10 text-discard">{error}</p>;
  if (!session) return <p className="mx-auto max-w-7xl px-6 py-10 text-muted">Loading meeting…</p>;
  if (!session.extraction) return <ExtractPanel session={session} onDone={load} />;
  return <ReviewScreen initial={session} />;
}
