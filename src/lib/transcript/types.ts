export type TranscriptFormat =
  | "google-meet"
  | "teams-docx"
  | "vtt"
  | "timestamped-lines"
  | "speaker-lines"
  | "plain";

export interface Segment {
  /** Stable id used for citations, e.g. "S007". */
  id: string;
  speaker: string | null;
  /** Seconds from the start of the meeting. Google Meet only stamps every few minutes, so this can be approximate. */
  startSec: number | null;
  text: string;
}

export interface Transcript {
  title: string | null;
  sourceName: string;
  format: TranscriptFormat;
  attendees: string[];
  segments: Segment[];
  durationSec: number | null;
  wordCount: number;
}
