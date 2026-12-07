// Takes 2x screenshots of the running app with headless Chrome (no extra dependencies).
// Usage: node scripts/screenshots.mjs <baseUrl> <outDir> <name>=<path>[|click:<css>][|wait:<ms>] ...
// Example: node scripts/screenshots.mjs http://localhost:3100 docs/screenshots "home=/" "review=/sessions/ID?story=US-03"
// Use fictional sample sessions only.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const [baseUrl, outDir, ...shots] = process.argv.slice(2);
if (!baseUrl || !outDir || shots.length === 0) {
  console.error("Usage: node scripts/screenshots.mjs <baseUrl> <outDir> <name>=<path>[|click:<css>][|wait:<ms>] ...");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = await mkdtemp(path.join(tmpdir(), "m2b-shots-"));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, [
  "--headless=new",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "--hide-scrollbars",
  "--no-first-run",
  "--no-default-browser-check",
  "about:blank",
]);

async function pageSocketUrl() {
  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = targets.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error("Chrome did not start.");
}

const ws = new WebSocket(await pageSocketUrl());
await new Promise((resolve) => ws.addEventListener("open", resolve, { once: true }));
let nextId = 1;
const pending = new Map();
ws.addEventListener("message", (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
await mkdir(outDir, { recursive: true });

try {
  for (const shot of shots) {
    const [name, spec] = shot.split(/=(.*)/s);
    const [route, ...actions] = spec.split("|");
    await send("Page.navigate", { url: new URL(route, baseUrl).toString() });
    await sleep(3500);
    for (const action of actions) {
      const [kind, value] = action.split(/:(.*)/s);
      if (kind === "wait") await sleep(Number(value));
      if (kind === "click") {
        const { result } = await send("Runtime.evaluate", {
          expression: `(() => { const el = document.querySelector(${JSON.stringify(value)}); if (!el) return false; el.click(); return true; })()`,
          returnByValue: true,
        });
        if (!result.value) throw new Error(`${name}: nothing matches ${value}`);
        await sleep(800);
      }
    }
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    const file = path.join(outDir, `${name}.png`);
    await writeFile(file, Buffer.from(data, "base64"));
    console.log("saved", file);
  }
} finally {
  ws.close();
  const exited = new Promise((resolve) => chrome.once("exit", resolve));
  chrome.kill();
  await exited;
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
