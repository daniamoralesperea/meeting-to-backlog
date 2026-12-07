"use client";

import { useEffect, useState } from "react";
import { DEMO_MODE, REPO_URL } from "@/lib/demo";
import type { PreviewItem } from "@/lib/integrations/types";
import type { DeliveryItem, ReviewStory } from "@/lib/session/types";
import { toStoryUpdates } from "@/lib/session/updates";

type Target = "jira" | "azure-devops";
type Status = Record<Target, { configured: boolean; label: string | null }>;

const NAMES: Record<Target, string> = { jira: "Jira", "azure-devops": "Azure DevOps" };

export function SendDialog({
  sessionId,
  stories,
  approvedCount,
  pendingCount,
  onClose,
  onDelivered,
}: {
  sessionId: string;
  stories: ReviewStory[];
  approvedCount: number;
  pendingCount: number;
  onClose: () => void;
  onDelivered: () => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [target, setTarget] = useState<Target>("jira");
  const [preview, setPreview] = useState<{ items: PreviewItem[]; alreadySent: DeliveryItem[] } | null>(null);
  const [results, setResults] = useState<DeliveryItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPayload, setShowPayload] = useState(false);

  useEffect(() => {
    fetch("/api/integrations")
      .then((r) => r.json())
      .then((s: Status) => {
        setStatus(s);
        if (!s.jira.configured && s["azure-devops"].configured) {
          setPreview(null);
          setTarget("azure-devops");
        }
      });
  }, []);

  function chooseTarget(next: Target) {
    if (next === target) return;
    setPreview(null);
    setResults(null);
    setError(null);
    setTarget(next);
  }

  // The demo keeps review decisions in the browser, so it sends them with the preview request.
  const [demoStories] = useState(() => (DEMO_MODE ? toStoryUpdates(stories) : undefined));

  useEffect(() => {
    let current = true; // ignore a late preview for a target the user already switched away from
    fetch(`/api/sessions/${sessionId}/deliver`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, dryRun: true, stories: demoStories }),
    })
      .then((r) => r.json())
      .then((data) => current && setPreview(data))
      .catch(() => current && setError("Could not build the preview."));
    return () => {
      current = false;
    };
  }, [sessionId, target, demoStories]);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/deliver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, dryRun: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResults(data.items);
      onDelivered();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sending failed.");
    } finally {
      setBusy(false);
    }
  }

  const configured = status?.[target].configured ?? false;
  const toSend = preview?.items.length ?? 0;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="send-title" className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl bg-surface shadow-xl">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="send-title" className="font-semibold">
            Send approved stories
          </h2>
          <button onClick={onClose} aria-label="Close" className="text-muted hover:text-foreground">
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div role="radiogroup" aria-label="Destination" className="grid grid-cols-2 gap-2">
            {(Object.keys(NAMES) as Target[]).map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={target === t}
                onClick={() => chooseTarget(t)}
                className={`rounded-lg border p-3 text-left ${target === t ? "border-accent bg-accent-soft" : "border-line hover:border-accent"}`}
              >
                <span className="block font-medium">{NAMES[t]}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {DEMO_MODE
                    ? "Preview only in the demo"
                    : status === null
                      ? "Checking…"
                      : status[t].configured
                        ? status[t].label
                        : "Not configured in .env.local"}
                </span>
              </button>
            ))}
          </div>

          {DEMO_MODE && (
            <p className="rounded-md bg-accent-soft px-3 py-2 text-sm">
              This public demo shows the exact request but never sends it.{" "}
              <a href={REPO_URL} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                Run the app yourself
              </a>{" "}
              with your Jira or Azure DevOps credentials to create the stories.
            </p>
          )}

          {pendingCount > 0 && (
            <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
              {pendingCount} {pendingCount === 1 ? "story is" : "stories are"} still pending review and will not be sent.
            </p>
          )}

          {results ? (
            <ul className="space-y-2">
              {results.map((r) => (
                <li key={r.storyId} className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-sm">
                  <span className="font-mono text-xs text-muted">{r.storyId}</span>
                  {r.key ? (
                    <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                      {r.key} ↗
                    </a>
                  ) : (
                    <span className="text-discard">{r.error}</span>
                  )}
                </li>
              ))}
              {results.length === 0 && <li className="text-sm text-muted">Nothing new to send.</li>}
            </ul>
          ) : (
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Preview: {toSend} of {approvedCount} approved {approvedCount === 1 ? "story" : "stories"}
                </h3>
                <button onClick={() => setShowPayload((v) => !v)} className="text-xs text-accent">
                  {showPayload ? "Hide request" : "Show exact request"}
                </button>
              </div>
              {preview === null && !error && <p className="mt-2 text-sm text-muted">Building preview…</p>}
              {preview && preview.alreadySent.length > 0 && (
                <p className="mt-2 text-xs text-muted">
                  Already in {NAMES[target]}: {preview.alreadySent.map((i) => `${i.storyId} (${i.key})`).join(", ")}. These will be skipped.
                </p>
              )}
              <ul className="mt-2 space-y-2">
                {preview?.items.map((item) => (
                  <li key={item.storyId} className="rounded-md border border-line px-3 py-2 text-sm">
                    <span className="font-mono text-xs text-muted">{item.storyId}</span> <span className="font-medium">{item.title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{item.summary}</span>
                    {showPayload && (
                      <pre className="mt-2 max-h-48 overflow-auto rounded bg-background p-2 text-[11px] leading-snug">
                        {JSON.stringify(item.payload, null, 2)}
                      </pre>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-md bg-discard-soft px-3 py-2 text-sm text-discard">
              {error}
            </p>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-line px-5 py-4">
          <button onClick={onClose} className="rounded-md border border-line px-4 py-2 text-sm font-medium">
            {results ? "Done" : "Cancel"}
          </button>
          {!results && (
            <button
              onClick={send}
              disabled={DEMO_MODE || !configured || toSend === 0 || busy}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {busy ? "Creating…" : `Create ${toSend} in ${NAMES[target]}`}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
