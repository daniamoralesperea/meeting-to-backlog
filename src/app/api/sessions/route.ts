import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import mammoth from "mammoth";
import { DEMO_MODE, demoBlocked } from "@/lib/demo";
import { logMetric } from "@/lib/metrics/log";
import { isSampleFile } from "@/lib/samples";
import { createSession, listSessions } from "@/lib/session/store";
import { fileToText } from "@/lib/transcript/file-to-text";
import { parseTranscript } from "@/lib/transcript/parse";

const MAX_CHARS = 400_000; // about 3 to 4 hours of meeting

export async function GET() {
  await connection();
  return Response.json({ sessions: await listSessions() });
}

/** Creates a review session from an uploaded file, pasted text, a Google Drive doc or a bundled sample. */
export async function POST(request: Request) {
  if (DEMO_MODE) return demoBlocked();
  const form = await request.formData();
  const sample = form.get("sample");
  const file = form.get("file");
  const text = form.get("text");
  const name = form.get("name");

  let raw: string;
  let sourceName: string;
  let isSample = false;

  try {
    if (typeof sample === "string" && sample) {
      if (!isSampleFile(sample)) return Response.json({ error: "Unknown sample." }, { status: 400 });
      const samplePath = path.join(process.cwd(), "samples", sample);
      raw = sample.endsWith(".docx")
        ? (await mammoth.extractRawText({ path: samplePath })).value
        : await readFile(samplePath, "utf8");
      sourceName = sample;
      isSample = true;
    } else if (file instanceof File && file.size > 0) {
      raw = await fileToText(file);
      sourceName = file.name;
    } else if (typeof text === "string" && text.trim()) {
      raw = text;
      sourceName = typeof name === "string" && name.trim() ? name.trim() : "Pasted transcript";
    } else {
      return Response.json({ error: "Add a transcript file or paste the text." }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not read the file." }, { status: 400 });
  }

  if (raw.length > MAX_CHARS) {
    return Response.json({ error: "This transcript is too long for one pass. Split it into parts." }, { status: 413 });
  }

  const transcript = parseTranscript(raw, sourceName);
  if (transcript.segments.length === 0) {
    return Response.json({ error: "No transcript text found in that file." }, { status: 400 });
  }

  const session = await createSession(transcript, isSample);
  await logMetric({
    type: "session_created",
    sessionId: session.id,
    at: session.createdAt,
    isSample,
    format: transcript.format,
    wordCount: transcript.wordCount,
    durationSec: transcript.durationSec,
  });

  return Response.json({ id: session.id, transcript }, { status: 201 });
}
