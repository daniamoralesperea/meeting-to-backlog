import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { getDemoSession, DEMO_SESSIONS } from "@/demo";
import { DEMO_BLOCKED_MESSAGE, DEMO_MODE } from "@/lib/demo";
import { meetingTitle } from "@/lib/format";
import type { Transcript } from "@/lib/transcript/types";
import type { Session, SessionSummary } from "./types";

// Sessions hold transcript text, so they live in data/, which git ignores.
const SESSIONS_DIR = path.join(process.cwd(), "data", "sessions");

const fileFor = (id: string) => {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Invalid session id");
  return path.join(SESSIONS_DIR, `${id}.json`);
};

// In the public demo the store is read-only and serves the bundled fictional sessions.
function assertWritable() {
  if (DEMO_MODE) throw new Error(DEMO_BLOCKED_MESSAGE);
}

export async function createSession(transcript: Transcript, isSample: boolean): Promise<Session> {
  assertWritable();
  const now = new Date().toISOString();
  const session: Session = {
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    isSample,
    transcript,
    run: null,
    extraction: null,
    deliveries: [],
  };
  await saveSession(session);
  return session;
}

export async function saveSession(session: Session): Promise<void> {
  assertWritable();
  await mkdir(SESSIONS_DIR, { recursive: true });
  session.updatedAt = new Date().toISOString();
  await writeFile(fileFor(session.id), JSON.stringify(session, null, 2), "utf8");
}

export async function getSession(id: string): Promise<Session | null> {
  if (DEMO_MODE) return getDemoSession(id);
  try {
    return JSON.parse(await readFile(fileFor(id), "utf8")) as Session;
  } catch {
    return null;
  }
}

export async function deleteSession(id: string): Promise<void> {
  assertWritable();
  await rm(fileFor(id), { force: true });
}

function toSummary(s: Session): SessionSummary {
  return {
    id: s.id,
    createdAt: s.createdAt,
    isSample: s.isSample,
    title: meetingTitle(s),
    sourceName: s.transcript.sourceName,
    storyCount: s.extraction?.stories.length ?? null,
    approvedCount: s.extraction?.stories.filter((st) => st.status === "approved").length ?? null,
    delivered: s.deliveries.length > 0,
  };
}

export async function listSessions(): Promise<SessionSummary[]> {
  if (DEMO_MODE) return DEMO_SESSIONS.map(toSummary);
  await mkdir(SESSIONS_DIR, { recursive: true });
  const files = (await readdir(SESSIONS_DIR)).filter((f) => f.endsWith(".json"));
  const sessions = await Promise.all(files.map((f) => getSession(f.replace(/\.json$/, ""))));
  return sessions
    .filter((s): s is Session => s !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toSummary);
}
