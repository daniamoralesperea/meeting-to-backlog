"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SAMPLES } from "@/lib/samples";
import { type DriveDoc, DriveImportButton } from "./DriveImportButton";

type Mode = "upload" | "paste" | "drive";

export function NewSessionForm({ driveConfigured }: { driveConfigured: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function create(form: FormData, label: string) {
    setBusy(label);
    setError(null);
    try {
      const res = await fetch("/api/sessions", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not read the transcript.");
      router.push(`/sessions/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(null);
    }
  }

  function submit() {
    const form = new FormData();
    if (mode === "upload" && file) form.set("file", file);
    if (mode === "paste") {
      form.set("text", text);
      form.set("name", name);
    }
    void create(form, "submit");
  }

  function loadSample(sample: string) {
    const form = new FormData();
    form.set("sample", sample);
    void create(form, sample);
  }

  function importDriveDoc(doc: DriveDoc) {
    const form = new FormData();
    if ("file" in doc) {
      form.set("file", doc.file);
    } else {
      form.set("text", doc.text);
      form.set("name", doc.name);
    }
    void create(form, "drive");
  }

  const canSubmit = (mode === "upload" && file) || (mode === "paste" && text.trim().length > 0);

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-line bg-surface">
        <div role="tablist" aria-label="Transcript source" className="flex border-b border-line px-2">
          {(
            [
              ["upload", "Upload file"],
              ["paste", "Paste text"],
              ["drive", "Google Drive"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={`-mb-px border-b-2 px-4 py-3 text-sm font-medium ${
                mode === value ? "border-accent text-foreground" : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {mode === "upload" && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                setFile(e.dataTransfer.files[0] ?? null);
              }}
              className={`flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center ${
                dragging ? "border-accent bg-accent-soft" : "border-line hover:border-accent"
              }`}
            >
              <span className="font-medium">{file ? file.name : "Drop a transcript here or click to choose"}</span>
              <span className="mt-1 text-sm text-muted">
                {file ? `${Math.ceil(file.size / 1024)} KB` : "Google Meet .docx, Teams or Zoom .vtt, or .txt"}
              </span>
              <input
                ref={inputRef}
                type="file"
                accept=".docx,.vtt,.txt,.md"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </button>
          )}

          {mode === "paste" && (
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="font-medium">Meeting name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Discovery session, Nov 17"
                  className="mt-1 w-full rounded-md border border-line px-3 py-2 text-base sm:text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium">Transcript</span>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={10}
                  placeholder={"Dana Whitfield: We found out about the overrun three months late.\nMarcus Oyelaran: I want a warning before I'm in trouble."}
                  className="mt-1 w-full rounded-md border border-line px-3 py-2 font-mono text-base sm:text-sm"
                />
              </label>
            </div>
          )}

          {mode === "drive" && (
            <DriveImportButton configured={driveConfigured} disabled={busy !== null} onPicked={importDriveDoc} onError={setError} />
          )}

          {error && (
            <p role="alert" className="mt-4 rounded-md bg-discard-soft px-3 py-2 text-sm text-discard">
              {error}
            </p>
          )}

          {mode !== "drive" && (
            <div className="mt-6 flex items-center justify-between gap-4">
              <p className="text-xs text-muted">
                The transcript stays on this computer. Only the text is sent to the Claude API for drafting.
              </p>
              <button
                onClick={submit}
                disabled={!canSubmit || busy !== null}
                className="shrink-0 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
              >
                {busy === "submit" ? "Reading…" : "Continue"}
              </button>
            </div>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Or try a fictional sample</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {SAMPLES.map((sample) => (
            <button
              key={sample.file}
              onClick={() => loadSample(sample.file)}
              disabled={busy !== null}
              className="rounded-lg border border-line bg-surface p-4 text-left hover:border-accent disabled:opacity-50"
            >
              <span className="block font-medium">{busy === sample.file ? "Loading…" : sample.label}</span>
              <span className="mt-1 block text-xs text-accent">{sample.source}</span>
              <span className="mt-2 block text-sm text-muted">{sample.description}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
