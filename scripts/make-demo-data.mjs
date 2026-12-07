// Builds the public demo's data from drafted sessions of the FICTIONAL sample meetings.
// Usage: node scripts/make-demo-data.mjs demo-pm-workflows=<session-id> demo-rfi-workshop=<session-id> ...
// Each session must come from a bundled sample (isSample: true). Review state is reset to Claude's draft.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const OUT_DIR = path.join(process.cwd(), "src", "demo", "sessions");
await mkdir(OUT_DIR, { recursive: true });

for (const pair of process.argv.slice(2)) {
  const [demoId, sessionId] = pair.split("=");
  const session = JSON.parse(await readFile(path.join(process.cwd(), "data", "sessions", `${sessionId}.json`), "utf8"));
  if (!session.isSample) throw new Error(`${sessionId} is not a sample session. Only fictional samples can go in the demo.`);
  if (!session.extraction) throw new Error(`${sessionId} has no draft yet.`);

  const demo = {
    ...session,
    id: demoId,
    deliveries: [],
    extraction: {
      ...session.extraction,
      stories: session.extraction.stories.map((story) => ({ ...story, ...story.original, status: "pending" })),
    },
  };
  await writeFile(path.join(OUT_DIR, `${demoId}.json`), `${JSON.stringify(demo, null, 2)}\n`, "utf8");
  console.log("wrote", `${demoId}.json`, `(${demo.extraction.stories.length} stories)`);
}
