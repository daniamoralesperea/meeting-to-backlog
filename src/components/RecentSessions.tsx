"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SessionSummary } from "@/lib/session/types";

export function RecentSessions() {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);

  useEffect(() => {
    fetch("/api/sessions")
      .then((res) => res.json())
      .then((data) => setSessions(data.sessions))
      .catch(() => setSessions([]));
  }, []);

  async function remove(id: string) {
    if (!confirm("Delete this session and its transcript from this computer? Usage metrics are kept.")) return;
    await fetch(`/api/sessions/${id}`, { method: "DELETE" });
    setSessions((list) => list?.filter((s) => s.id !== id) ?? null);
  }

  return (
    <div>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Recent meetings</h2>
      {sessions === null && <p className="mt-3 text-sm text-muted">Loading…</p>}
      {sessions?.length === 0 && <p className="mt-3 text-sm text-muted">No meetings yet.</p>}
      <ul className="mt-3 space-y-2">
        {sessions?.map((s) => (
          <li key={s.id} className="group rounded-lg border border-line bg-surface p-3">
            <Link href={`/sessions/${s.id}`} className="block">
              <span className="line-clamp-2 text-sm font-medium group-hover:text-accent">{s.title}</span>
              <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                <span>{new Date(s.createdAt).toLocaleDateString()}</span>
                {s.isSample && <span>Sample</span>}
                {s.storyCount !== null && (
                  <span>
                    {s.approvedCount}/{s.storyCount} approved
                  </span>
                )}
                {s.delivered && <span className="text-approve">Delivered</span>}
              </span>
            </Link>
            <button onClick={() => remove(s.id)} className="mt-2 text-xs text-muted hover:text-discard">
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
