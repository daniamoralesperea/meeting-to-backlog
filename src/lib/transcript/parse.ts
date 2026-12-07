import type { Segment, Transcript, TranscriptFormat } from "./types";

interface RawSegment {
  speaker: string | null;
  startSec: number | null;
  text: string;
}

const TIME = String.raw`(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,]\d+)?`;
const STANDALONE_TIME = new RegExp(`^${TIME}$`);
const BRACKETED_LINE = new RegExp(String.raw`^\[?\(?${TIME}\)?\]?\s+(.+?):\s+(.+)$`);
const VTT_CUE_TIMING = /^(\S+)\s+-->\s+(\S+)/;
const TEAMS_HEADER = new RegExp(String.raw`^(.{2,60}?)\s{2,}${TIME}$`);
const SPEAKER_LINE = /^([\p{Lu}][\p{L}'.-]*(?: [\p{L}][\p{L}'.-]*){0,4}):\s+(.+)$/u;

/** Parses "1:02:03", "02:03", "00:00:03.120" into seconds. */
export function toSeconds(value: string): number | null {
  const match = value.trim().match(new RegExp(`^${TIME}$`));
  if (!match) return null;
  const [, a, b, c] = match;
  return c === undefined ? Number(a) * 60 + Number(b) : Number(a) * 3600 + Number(b) * 60 + Number(c);
}

export function formatTime(sec: number | null): string {
  if (sec === null) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function cleanLines(text: string): string[] {
  return text
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/ /g, " ").trimEnd());
}

/** Merges consecutive segments from the same speaker so citations land on whole turns. */
function mergeTurns(raw: RawSegment[]): RawSegment[] {
  const merged: RawSegment[] = [];
  for (const seg of raw) {
    const last = merged[merged.length - 1];
    if (last && seg.speaker && last.speaker === seg.speaker) {
      last.text = `${last.text} ${seg.text}`;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

function parseVtt(lines: string[]): RawSegment[] {
  const raw: RawSegment[] = [];
  let i = 0;
  while (i < lines.length) {
    const timing = lines[i].match(VTT_CUE_TIMING);
    if (!timing) {
      i++;
      continue;
    }
    const startSec = toSeconds(timing[1]);
    const body: string[] = [];
    i++;
    while (i < lines.length && lines[i].trim() !== "") body.push(lines[i++].trim());
    let text = body.join(" ");
    let speaker: string | null = null;
    // Teams: <v Speaker Name>text</v>
    const voice = text.match(/^<v\s+([^>]+)>([\s\S]*?)(?:<\/v>)?$/);
    if (voice) {
      speaker = voice[1].trim();
      text = voice[2];
    } else {
      // Zoom: "Speaker Name: text"
      const zoom = text.match(SPEAKER_LINE);
      if (zoom) {
        speaker = zoom[1].trim();
        text = zoom[2];
      }
    }
    text = text.replace(/<[^>]+>/g, "").trim();
    if (text) raw.push({ speaker, startSec, text });
  }
  return mergeTurns(raw);
}

function parseGoogleMeet(lines: string[], attendees: string[]): RawSegment[] {
  const start = lines.findIndex((line) => line.trim() === "Transcript");
  const raw: RawSegment[] = [];
  let currentSec: number | null = null;
  for (const line of lines.slice(start + 1)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("This editable transcript") || /^Transcription ended/i.test(trimmed)) {
      continue;
    }
    if (STANDALONE_TIME.test(trimmed)) {
      currentSec = toSeconds(trimmed);
      continue;
    }
    const match = trimmed.match(/^(.{2,60}?):\s+(.+)$/);
    const isKnown = match && (attendees.length === 0 || attendees.includes(match[1].trim()));
    if (match && isKnown) {
      raw.push({ speaker: match[1].trim(), startSec: currentSec, text: match[2].trim() });
    } else if (raw.length > 0) {
      raw[raw.length - 1].text += ` ${trimmed}`;
    } else {
      raw.push({ speaker: null, startSec: currentSec, text: trimmed });
    }
  }
  return raw;
}

function parseTeamsDocx(lines: string[]): RawSegment[] {
  const raw: RawSegment[] = [];
  let current: RawSegment | null = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const header = trimmed.match(TEAMS_HEADER);
    if (header) {
      current = { speaker: header[1].trim(), startSec: toSeconds(trimmed.slice(header[1].length).trim()), text: "" };
      raw.push(current);
    } else if (current) {
      current.text = current.text ? `${current.text} ${trimmed}` : trimmed;
    }
  }
  return mergeTurns(raw.filter((seg) => seg.text));
}

function parseTimestampedLines(lines: string[]): RawSegment[] {
  const raw: RawSegment[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(BRACKETED_LINE);
    if (match) {
      const [, a, b, c, speaker, text] = match;
      const startSec = c === undefined ? Number(a) * 60 + Number(b) : Number(a) * 3600 + Number(b) * 60 + Number(c);
      raw.push({ speaker: speaker.trim(), startSec, text: text.trim() });
    } else if (raw.length > 0) {
      raw[raw.length - 1].text += ` ${trimmed}`;
    }
  }
  return raw;
}

function parseSpeakerLines(lines: string[]): RawSegment[] {
  const raw: RawSegment[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(SPEAKER_LINE);
    if (match) raw.push({ speaker: match[1].trim(), startSec: null, text: match[2].trim() });
    else if (raw.length > 0) raw[raw.length - 1].text += ` ${trimmed}`;
  }
  return mergeTurns(raw);
}

function parsePlain(lines: string[]): RawSegment[] {
  // No speakers or timestamps: split into paragraphs so citations still point somewhere useful.
  return lines
    .join("\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((text) => ({ speaker: null, startSec: null, text }));
}

function share(lines: string[], test: (line: string) => boolean): number {
  const nonEmpty = lines.filter((l) => l.trim());
  if (nonEmpty.length === 0) return 0;
  return nonEmpty.filter((l) => test(l.trim())).length / nonEmpty.length;
}

function detectFormat(lines: string[], sourceName: string): TranscriptFormat {
  const first = lines.find((l) => l.trim())?.trim() ?? "";
  if (first.startsWith("WEBVTT") || /\.vtt$/i.test(sourceName)) return "vtt";
  if (lines.some((l) => l.trim() === "Transcript") && lines.some((l) => STANDALONE_TIME.test(l.trim()))) {
    return "google-meet";
  }
  if (share(lines, (l) => BRACKETED_LINE.test(l)) > 0.4) return "timestamped-lines";
  if (share(lines, (l) => TEAMS_HEADER.test(l)) > 0.2) return "teams-docx";
  if (share(lines, (l) => SPEAKER_LINE.test(l)) > 0.4) return "speaker-lines";
  return "plain";
}

function readAttendees(lines: string[]): string[] {
  const index = lines.findIndex((l) => /^(Attendees|Participants)\s*:?\s*$/i.test(l.trim()));
  if (index >= 0) {
    const next = lines.slice(index + 1).find((l) => l.trim());
    return next ? next.split(",").map((n) => n.trim()).filter(Boolean) : [];
  }
  const inline = lines.find((l) => /^(Attendees|Participants)\s*:/i.test(l.trim()));
  return inline ? inline.split(":")[1].split(",").map((n) => n.trim()).filter(Boolean) : [];
}

function readTitle(lines: string[], format: TranscriptFormat): string | null {
  if (format === "vtt") return null;
  const first = lines.find((l) => l.trim())?.trim() ?? null;
  if (!first || SPEAKER_LINE.test(first) || BRACKETED_LINE.test(first) || TEAMS_HEADER.test(first)) return null;
  return first.replace(/\s*-\s*Transcript$/i, "").slice(0, 160);
}

export function parseTranscript(text: string, sourceName = "pasted text"): Transcript {
  const lines = cleanLines(text);
  const format = detectFormat(lines, sourceName);
  const attendees = readAttendees(lines);

  const raw = {
    vtt: () => parseVtt(lines),
    "google-meet": () => parseGoogleMeet(lines, attendees),
    "teams-docx": () => parseTeamsDocx(lines),
    "timestamped-lines": () => parseTimestampedLines(lines),
    "speaker-lines": () => parseSpeakerLines(lines),
    plain: () => parsePlain(lines),
  }[format]();

  const segments: Segment[] = raw.map((seg, index) => ({
    id: `S${String(index + 1).padStart(3, "0")}`,
    speaker: seg.speaker,
    startSec: seg.startSec,
    text: seg.text.replace(/\s+/g, " ").trim(),
  }));

  const speakers = [...new Set(segments.map((s) => s.speaker).filter((s): s is string => Boolean(s)))];
  const times = segments.map((s) => s.startSec).filter((s): s is number => s !== null);
  const endMatch = text.match(/Transcription ended after (\d{1,2}:\d{2}:\d{2})/i);

  return {
    title: readTitle(lines, format),
    sourceName,
    format,
    attendees: attendees.length > 0 ? attendees : speakers,
    segments,
    durationSec: endMatch ? toSeconds(endMatch[1]) : times.length > 0 ? Math.max(...times) : null,
    wordCount: segments.reduce((sum, s) => sum + s.text.split(/\s+/).filter(Boolean).length, 0),
  };
}

/** Renders the transcript with segment ids so the model can cite exact turns. */
export function renderForPrompt(transcript: Transcript): string {
  return transcript.segments
    .map((s) => {
      const meta = [s.id, formatTime(s.startSec), s.speaker ?? "Unknown speaker"].filter(Boolean).join(" | ");
      return `[${meta}] ${s.text}`;
    })
    .join("\n");
}
