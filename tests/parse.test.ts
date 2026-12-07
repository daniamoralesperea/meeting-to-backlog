import { readFile } from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import { describe, expect, it } from "vitest";
import { formatTime, parseTranscript, renderForPrompt, toSeconds } from "@/lib/transcript/parse";

const samples = path.resolve(__dirname, "..", "samples");

describe("time helpers", () => {
  it("parses and formats timestamps", () => {
    expect(toSeconds("00:05:00")).toBe(300);
    expect(toSeconds("00:00:03.120")).toBe(3);
    expect(toSeconds("2:14")).toBe(134);
    expect(formatTime(4227)).toBe("1:10:27");
    expect(formatTime(65)).toBe("1:05");
  });
});

describe("Google Meet .docx export", async () => {
  const { value } = await mammoth.extractRawText({ path: path.join(samples, "google-meet-pm-workflows.docx") });
  const t = parseTranscript(value, "google-meet-pm-workflows.docx");

  it("detects the format, title and attendees", () => {
    expect(t.format).toBe("google-meet");
    expect(t.title).toBe("Waypoint discovery – PM workflows - 2026/11/17 09:00 MST");
    expect(t.attendees).toEqual(["Alex Moreno", "Dana Whitfield", "Marcus Oyelaran", "Priya Raman", "Tom Kowalczyk"]);
  });

  it("splits speaker turns and keeps block timestamps", () => {
    expect(t.segments[0]).toMatchObject({ id: "S001", speaker: "Alex Moreno", startSec: 0 });
    const dana = t.segments.find((s) => s.text.startsWith("I'd push back a little on 75"));
    expect(dana).toMatchObject({ speaker: "Dana Whitfield", startSec: 300 });
    expect(t.durationSec).toBe(18 * 60 + 42);
    expect(t.segments.every((s) => s.speaker !== null)).toBe(true);
  });

  it("does not treat 'Quick context:' inside a turn as a new speaker", () => {
    expect(t.segments.some((s) => s.speaker === "Quick context")).toBe(false);
  });
});

describe("Teams .vtt", async () => {
  const text = await readFile(path.join(samples, "teams-rfi-submittals-workshop.vtt"), "utf8");
  const t = parseTranscript(text, "teams-rfi-submittals-workshop.vtt");

  it("reads voice tags as speakers", () => {
    expect(t.format).toBe("vtt");
    expect(t.attendees).toEqual(["Alex Moreno", "Grace Liu", "Ben Achterberg", "Sofia Marquez"]);
    expect(t.segments[1]).toMatchObject({ speaker: "Grace Liu", startSec: 15 });
    expect(t.segments.some((s) => s.text.includes("<v"))).toBe(false);
  });
});

describe("pasted Zoom-style text", async () => {
  const text = await readFile(path.join(samples, "zoom-billing-followup.txt"), "utf8");
  const t = parseTranscript(text, "zoom-billing-followup.txt");

  it("reads [hh:mm:ss] Speaker: text lines", () => {
    expect(t.format).toBe("timestamped-lines");
    expect(t.title).toBe("Waypoint – billing and finance follow-up (Zoom, Nov 24 2026)");
    expect(t.attendees).toEqual(["Alex Moreno", "Renee Batista", "Dana Whitfield"]);
    expect(t.segments[2]).toMatchObject({ speaker: "Alex Moreno", startSec: 38 });
  });

  it("renders segment ids for the prompt", () => {
    expect(renderForPrompt(t).split("\n")[0]).toMatch(/^\[S001 \| 0:05 \| Alex Moreno\] Thanks for joining/);
  });
});

describe("other formats", () => {
  it("parses a Teams .docx layout (name, spaces, time)", () => {
    const t = parseTranscript("Ana Ruiz   0:03\nHello team.\nSecond line.\n\nLuis Park   0:10\nHi Ana.");
    expect(t.format).toBe("teams-docx");
    expect(t.segments).toHaveLength(2);
    expect(t.segments[0]).toMatchObject({ speaker: "Ana Ruiz", startSec: 3, text: "Hello team. Second line." });
  });

  it("falls back to paragraphs for plain notes", () => {
    const t = parseTranscript("We need a dashboard.\n\nBudget alerts matter.");
    expect(t.format).toBe("plain");
    expect(t.segments).toHaveLength(2);
  });
});
