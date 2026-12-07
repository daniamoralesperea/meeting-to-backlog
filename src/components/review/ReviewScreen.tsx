"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEMO_MODE, clearDemoEdits, saveDemoEdits } from "@/lib/demo";
import { type ExportFormat, approvedStories, buildExportFile, toFollowUpQuestions } from "@/lib/export/build";
import { isEdited } from "@/lib/extraction/review";
import { meetingTitle } from "@/lib/format";
import type { ReviewStory, Session } from "@/lib/session/types";
import { toStoryUpdates } from "@/lib/session/updates";
import { useMediaQuery } from "@/lib/use-media-query";
import { type Evidence, EvidencePanel } from "./EvidencePanel";
import { QuestionsTab } from "./QuestionsTab";
import { RequirementsTab } from "./RequirementsTab";
import { SendDialog } from "./SendDialog";
import { StoryEditor } from "./StoryEditor";
import { StoryList } from "./StoryList";

type Tab = "stories" | "requirements" | "questions";
type SaveState = "saved" | "saving" | "error";

function storyEvidence(story: ReviewStory): Evidence {
  return { label: `${story.id} · ${story.title}`, segmentIds: story.quoteCheck.segmentIds, quote: story.source.quote };
}

/** Deep links: ?story=US-04 opens that story, ?tab=questions opens a tab. This screen only renders in the browser. */
function initialView(stories: ReviewStory[]): { tab: Tab; story: ReviewStory | undefined; linked: boolean } {
  const params = new URLSearchParams(window.location.search);
  const tabParam = params.get("tab");
  const tab: Tab = tabParam === "requirements" || tabParam === "questions" ? tabParam : "stories";
  const linked = stories.find((s) => s.id === params.get("story"));
  return { tab, story: linked ?? stories[0], linked: Boolean(linked) };
}

export function ReviewScreen({ initial }: { initial: Session }) {
  const [session, setSession] = useState(initial);
  const extraction = session.extraction!;
  const stories = extraction.stories;
  const [view] = useState(() => initialView(stories));
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(view.tab);
  const [selectedId, setSelectedId] = useState<string | null>(view.story?.id ?? null);
  const [evidence, setEvidence] = useState<Evidence | null>(() => {
    // On the questions tab, start with the first contradiction in context rather than a story.
    const first = extraction.contradictions[0];
    if (view.tab === "questions" && first) {
      return { label: `${first.id} · ${first.topic}`, segmentIds: first.statements.map((st) => st.segmentId), quote: first.statements.map((st) => st.quote).join(" … ") };
    }
    return view.story ? storyEvidence(view.story) : null;
  });
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [sending, setSending] = useState(false);
  const [exportMenu, setExportMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  // Counts reviewer changes. Saving only after a change means a remount never overwrites saved decisions.
  const [revision, setRevision] = useState(0);
  const editorScroll = useRef<HTMLDivElement>(null);
  // Phones and small tablets get one column: the story list, then one story at a time,
  // and the transcript evidence below the story or in a bottom sheet.
  const desktop = useMediaQuery("(min-width: 1024px)");
  const [storyOpen, setStoryOpen] = useState(view.linked);
  const [sheetOpen, setSheetOpen] = useState(false);
  const contentTop = useRef<HTMLDivElement>(null);

  const selected = stories.find((s) => s.id === selectedId) ?? null;

  // Autosave reviewer decisions and edits. The public demo keeps them in this browser only.
  useEffect(() => {
    if (revision === 0) return;
    const timer = setTimeout(async () => {
      if (DEMO_MODE) {
        saveDemoEdits(session.id, stories);
        setSaveState("saved");
        return;
      }
      const res = await fetch(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stories: toStoryUpdates(stories) }),
      }).catch(() => null);
      setSaveState(res?.ok ? "saved" : "error");
    }, 500);
    return () => clearTimeout(timer);
  }, [revision, stories, session.id]);

  const updateStory = useCallback((id: string, patch: Partial<ReviewStory>) => {
    setSession((s) => ({
      ...s,
      extraction: { ...s.extraction!, stories: s.extraction!.stories.map((st) => (st.id === id ? { ...st, ...patch } : st)) },
    }));
    setRevision((r) => r + 1);
    setSaveState("saving");
  }, []);

  const select = useCallback(
    (id: string) => {
      const story = stories.find((s) => s.id === id);
      if (!story) return;
      setSelectedId(id);
      setTab("stories");
      setEvidence(storyEvidence(story));
      setStoryOpen(true);
      setSheetOpen(false);
      // Start each story at the top, not where the reviewer left the previous one.
      editorScroll.current?.scrollTo({ top: 0 });
      if (!window.matchMedia("(min-width: 1024px)").matches) contentTop.current?.scrollIntoView({ block: "start" });
    },
    [stories],
  );

  const showEvidence = useCallback(
    (next: Evidence) => {
      setEvidence(next);
      if (!desktop) setSheetOpen(true);
    },
    [desktop],
  );

  // Keep the page behind the mobile evidence sheet from scrolling.
  useEffect(() => {
    if (!sheetOpen || desktop) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sheetOpen, desktop]);

  const move = useCallback(
    (step: number) => {
      const index = stories.findIndex((s) => s.id === selectedId);
      const next = stories[Math.min(stories.length - 1, Math.max(0, index + step))];
      if (next) select(next.id);
    },
    [stories, selectedId, select],
  );

  const decide = useCallback(
    (status: ReviewStory["status"]) => {
      if (!selected) return;
      updateStory(selected.id, { status });
      if (status !== "pending") {
        const nextPending = stories.slice(stories.indexOf(selected) + 1).find((s) => s.status === "pending");
        if (nextPending) setTimeout(() => select(nextPending.id), 150);
      }
    },
    [selected, stories, updateStory, select],
  );

  // Keyboard shortcuts for fast review. Ignored while typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (tab !== "stories" || sending || e.metaKey || e.ctrlKey || e.altKey) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable) return;
      if (e.key === "a") decide(selected?.status === "approved" ? "pending" : "approved");
      else if (e.key === "d") decide(selected?.status === "discarded" ? "pending" : "discarded");
      else if (e.key === "j" || e.key === "ArrowDown") move(1);
      else if (e.key === "k" || e.key === "ArrowUp") move(-1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, sending, decide, move, selected]);

  const counts = useMemo(() => {
    const approved = stories.filter((s) => s.status === "approved");
    return {
      approved: approved.length,
      approvedEdited: approved.filter(isEdited).length,
      discarded: stories.filter((s) => s.status === "discarded").length,
      pending: stories.filter((s) => s.status === "pending").length,
    };
  }, [stories]);

  function showBlocker(id: string) {
    setSheetOpen(false);
    setTab("questions");
    setHighlightId(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  }

  function download(name: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportFile(format: ExportFormat) {
    setExportMenu(false);
    if (DEMO_MODE) {
      // Same file as the real app, built in the browser. Nothing is recorded.
      if (format !== "markdown" && approvedStories(session).length === 0) {
        alert("Approve at least one story first.");
        return;
      }
      const file = buildExportFile(session, format);
      download(file.name, new Blob([file.content], { type: `${file.type};charset=utf-8` }));
      return;
    }
    const res = await fetch(`/api/sessions/${session.id}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ format }),
    });
    if (!res.ok) {
      alert((await res.json()).error ?? "Export failed.");
      return;
    }
    download(res.headers.get("Content-Disposition")?.match(/filename="(.+)"/)?.[1] ?? "backlog", await res.blob());
  }

  function resetDemo() {
    if (!confirm("Clear your review of this meeting and start again from Claude's draft?")) return;
    clearDemoEdits(session.id);
    window.location.reload();
  }

  async function copyFollowUp() {
    await navigator.clipboard.writeText(toFollowUpQuestions(session));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const reviewed = stories.length - counts.pending;
  const riskCount = extraction.openQuestions.length + extraction.contradictions.length + extraction.assumptions.length;
  const tabs: [Tab, string][] = [
    ["stories", `Stories (${stories.length})`],
    ["requirements", `Requirements (${extraction.requirements.length})`],
    ["questions", desktop ? `Questions & risks (${riskCount})` : `Questions (${riskCount})`],
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col px-4 py-4 sm:px-6 lg:h-[calc(100vh-3.5rem-1px)] lg:py-5">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
        <div className="min-w-0">
          <p className="text-xs text-muted">
            {session.transcript.sourceName}
            {session.isSample && " · Fictional sample"}
            {session.run && ` · Drafted by ${session.run.model} in ${Math.round(session.run.durationMs / 1000)}s`}
          </p>
          <h1 className="mt-0.5 text-lg font-semibold leading-snug tracking-tight lg:truncate lg:text-xl">{meetingTitle(session)}</h1>
          <p className={`mt-1 max-w-3xl text-sm text-muted ${summaryOpen ? "" : "line-clamp-2"}`}>{extraction.meetingSummary}</p>
          <button onClick={() => setSummaryOpen((v) => !v)} className="mt-0.5 text-xs font-medium text-accent hover:underline">
            {summaryOpen ? "Show less" : "Show full summary"}
          </button>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <span className="text-xs text-muted sm:whitespace-nowrap" aria-live="polite">
              {saveState === "saving"
                ? "Saving…"
                : saveState === "error"
                  ? "Not saved"
                  : DEMO_MODE
                    ? "Changes stay in this browser"
                    : "All changes saved"}
            </span>
            {DEMO_MODE && (
              <button onClick={resetDemo} className="rounded-md px-2 py-2 text-sm text-muted hover:text-foreground">
                Reset
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <button onClick={() => setExportMenu((v) => !v)} className="whitespace-nowrap rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium">
                Export ▾
              </button>
              {exportMenu && <div aria-hidden className="fixed inset-0 z-[5]" onClick={() => setExportMenu(false)} />}
              {exportMenu && (
                <div className="absolute left-0 z-10 mt-1 w-52 rounded-lg border border-line bg-surface p-1 shadow-lg sm:left-auto sm:right-0">
                  {(
                    [
                      ["csv-jira", "CSV for Jira import"],
                      ["csv-azure-devops", "CSV for Azure DevOps"],
                      ["markdown", "Markdown report"],
                    ] as const
                  ).map(([format, label]) => (
                    <button key={format} onClick={() => exportFile(format)} className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-background">
                      {label}
                    </button>
                  ))}
                </div>
              )}
          </div>
          <button
            onClick={() => setSending(true)}
            disabled={counts.approved === 0}
            className="flex-1 whitespace-nowrap rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40 sm:flex-none"
          >
            Send {counts.approved} to backlog
          </button>
          </div>
        </div>
      </header>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-line sm:flex-1" aria-hidden>
          <div className="flex h-full">
            <div className="bg-approve" style={{ width: `${(counts.approved / Math.max(stories.length, 1)) * 100}%` }} />
            <div className="bg-discard" style={{ width: `${(counts.discarded / Math.max(stories.length, 1)) * 100}%` }} />
          </div>
        </div>
        <p className="text-xs text-muted sm:shrink-0">
          {reviewed}/{stories.length} reviewed · {counts.approved} approved ({counts.approvedEdited} edited) · {counts.discarded} discarded
        </p>
      </div>

      <div ref={contentTop} role="tablist" className="-mx-4 mt-4 flex scroll-mt-16 gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {tabs.map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-2.5 py-2 text-sm font-medium sm:px-3 ${tab === value ? "border-accent" : "border-transparent text-muted hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {desktop ? (
        <div
          className={`mt-4 grid min-h-0 flex-1 gap-4 ${
            tab === "stories" ? "grid-cols-[280px_minmax(0,1fr)_minmax(320px,400px)]" : "grid-cols-[minmax(0,1fr)_minmax(320px,400px)]"
          }`}
        >
          {tab === "stories" && (
            <>
              <div className="min-h-0 overflow-y-auto pr-1">
                <StoryList stories={stories} selectedId={selectedId} onSelect={select} />
              </div>
              <div ref={editorScroll} className="min-h-0 overflow-y-auto">
                {selected ? (
                  <StoryEditor
                    story={selected}
                    onChange={(patch) => updateStory(selected.id, patch)}
                    onDecision={decide}
                    onShowBlocker={showBlocker}
                  />
                ) : (
                  <p className="text-muted">No stories were drafted for this meeting.</p>
                )}
              </div>
            </>
          )}
          {tab === "requirements" && (
            <div className="min-h-0 overflow-y-auto">
              <RequirementsTab extraction={extraction} onEvidence={setEvidence} />
            </div>
          )}
          {tab === "questions" && (
            <div className="min-h-0 overflow-y-auto">
              <QuestionsTab
                extraction={extraction}
                highlightId={highlightId}
                onEvidence={setEvidence}
                onOpenStory={select}
                onCopy={copyFollowUp}
                copied={copied}
              />
            </div>
          )}
          <EvidencePanel transcript={session.transcript} evidence={evidence} />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {tab === "stories" &&
            (storyOpen && selected ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <button onClick={() => setStoryOpen(false)} className="text-sm font-medium text-accent">
                    ← All stories
                  </button>
                  <div className="flex items-center gap-1 text-xs text-muted">
                    <button onClick={() => move(-1)} aria-label="Previous story" className="rounded-md border border-line px-3 py-1.5 text-sm">
                      ‹
                    </button>
                    <span className="px-1">
                      {stories.indexOf(selected) + 1} of {stories.length}
                    </span>
                    <button onClick={() => move(1)} aria-label="Next story" className="rounded-md border border-line px-3 py-1.5 text-sm">
                      ›
                    </button>
                  </div>
                </div>
                <StoryEditor
                  story={selected}
                  onChange={(patch) => updateStory(selected.id, patch)}
                  onDecision={decide}
                  onShowBlocker={showBlocker}
                />
                <EvidencePanel transcript={session.transcript} evidence={evidence} className="h-[70vh]" />
              </>
            ) : stories.length > 0 ? (
              <StoryList stories={stories} selectedId={selectedId} onSelect={select} />
            ) : (
              <p className="text-muted">No stories were drafted for this meeting.</p>
            ))}
          {tab === "requirements" && <RequirementsTab extraction={extraction} onEvidence={showEvidence} />}
          {tab === "questions" && (
            <QuestionsTab
              extraction={extraction}
              highlightId={highlightId}
              onEvidence={showEvidence}
              onOpenStory={select}
              onCopy={copyFollowUp}
              copied={copied}
            />
          )}
        </div>
      )}

      {!desktop && sheetOpen && tab !== "stories" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Transcript evidence"
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/30"
          onClick={() => setSheetOpen(false)}
        >
          <div className="h-[75vh]" onClick={(e) => e.stopPropagation()}>
            <EvidencePanel
              transcript={session.transcript}
              evidence={evidence}
              onClose={() => setSheetOpen(false)}
              className="h-full rounded-b-none border-x-0 border-b-0 shadow-xl"
            />
          </div>
        </div>
      )}

      {sending && (
        <SendDialog
          sessionId={session.id}
          stories={stories}
          approvedCount={counts.approved}
          pendingCount={counts.pending}
          onClose={() => setSending(false)}
          onDelivered={() => undefined}
        />
      )}
    </div>
  );
}
