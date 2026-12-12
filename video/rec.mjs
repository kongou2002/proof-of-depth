// Records the Proof of Depth demo: drives the real site in Chrome, captures CDP screencast frames, writes an mp4.
//   node rec.mjs [--base http://localhost:4317/] [--out out/demo.mp4]
import { chromium } from "playwright-core";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { scenes, CAPS } from "./scenes.mjs";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const BASE = arg("--base", "http://localhost:4317/");
const OUT = resolve(HERE, arg("--out", "out/demo.mp4"));
const FRAMES = resolve(HERE, "frames");
rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
mkdirSync(dirname(OUT), { recursive: true });

// ---- narration: Kokoro TTS for every caption, generated before recording (model process exits afterwards) ----
const VOICE = arg("--voice", "af_heart");
const lines = Object.entries(CAPS).map(([id, c]) => ({ id, text: c.say || c.text }));
const ttsKey = createHash("sha256").update(VOICE + JSON.stringify(lines)).digest("hex").slice(0, 12);
const CLIPS = resolve(HERE, "tts/clips", ttsKey);
if (!existsSync(resolve(CLIPS, "durations.json"))) {
  mkdirSync(CLIPS, { recursive: true });
  writeFileSync(resolve(CLIPS, "lines.json"), JSON.stringify(lines));
  execFileSync(resolve(HERE, "tts/.venv/bin/python"), [resolve(HERE, "tts/tts.py"), resolve(CLIPS, "lines.json"), CLIPS, VOICE, "1.0"], { stdio: "inherit" });
}
const DUR = JSON.parse(readFileSync(resolve(CLIPS, "durations.json"), "utf8"));

const browser = await chromium.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none"],
});
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await context.addInitScript({ path: resolve(HERE, "overlay.js") });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

const frames = [];
cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
  const n = frames.length;
  const file = resolve(FRAMES, `${String(n).padStart(6, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, ts: metadata.timestamp });
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = { step: null, receipt: null, caption: null, cursor: [960, 880], hidden: false };
const timeline = [];
let t0 = 0;
const now = () => Date.now() / 1000 - t0;

const ov = (fn, ...a) => page.evaluate(([fn, a]) => window.__ov && window.__ov[fn](...a), [fn, a]);
const api = {
  page,
  BASE,
  sleep,
  cards: "file://" + resolve(HERE, "cards.html"),
  async goto(url, wait = "networkidle") {
    await page.goto(url, { waitUntil: wait, timeout: 60_000 }).catch(() => {});
    await page.evaluate((s) => window.__ov && window.__ov.restore(s), state);
  },
  async step(n, total, title) {
    state.step = n ? [n, total, title] : null;
    await ov("step", n, total, title);
  },
  async receipt(v, sub) {
    state.receipt = v ? [v, sub] : null;
    await ov("receipt", v, sub);
  },
  /** show caption CAPS[key], start its narration, hold until both are read and spoken */
  async cap(key, ms) {
    const text = CAPS[key].text;
    state.caption = text;
    await ov("caption", text);
    const words = text.split(/\s+/).length;
    const hold = ms ?? Math.max(2600, 900 + words * 300, (DUR[key] ?? 0) * 1000 + 250 + 650);
    timeline.push({ key, t: now() + 0.25, text, hold });
    await sleep(hold);
  },
  /** narration without a caption */
  async say(key) {
    timeline.push({ key, t: now() + 0.25, text: CAPS[key].say });
    await sleep((DUR[key] ?? 0) * 1000 + 400);
  },
  async hideCursor(h) {
    state.hidden = h;
    await ov("hideCursor", h);
  },
  async jumpToEl(locator, offset = 90) {
    const l = typeof locator === "string" ? page.locator(locator).first() : locator;
    await l.evaluate((e, o) => window.scrollTo({ top: e.getBoundingClientRect().top + window.scrollY - o, behavior: "instant" }), offset);
    await sleep(150);
  },
  async uncap() {
    state.caption = null;
    await ov("caption", null);
  },
  async cursorTo(x, y, ms = 900) {
    state.cursor = [x, y];
    await ov("cursor", x, y, ms);
    await page.mouse.move(x, y, { steps: 12 }).catch(() => {});
    await sleep(ms + 80);
  },
  async moveTo(locator, ms = 900, dx = 0, dy = 0) {
    const l = typeof locator === "string" ? page.locator(locator).first() : locator;
    await l.scrollIntoViewIfNeeded().catch(() => {});
    const b = await l.boundingBox();
    if (!b) return;
    await api.cursorTo(Math.round(b.x + b.width / 2 + dx), Math.round(b.y + b.height / 2 + dy), ms);
  },
  async click(locator, ms = 900) {
    const l = typeof locator === "string" ? page.locator(locator).first() : locator;
    await api.moveTo(l, ms);
    await ov("click");
    await sleep(120);
    await l.click({ timeout: 5000 }).catch((e) => console.warn("click failed", e.message));
  },
  async highlight(locator) {
    if (!locator) return ov("highlight", null);
    const l = typeof locator === "string" ? page.locator(locator).first() : locator;
    const b = await l.boundingBox();
    if (b) await ov("highlight", { x: b.x, y: b.y, w: b.width, h: b.height });
  },
  async scrollTo(y, ms = 1300) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "smooth" }), y);
    await sleep(ms);
  },
  async scrollToEl(locator, offset = 90, ms = 1300) {
    const l = typeof locator === "string" ? page.locator(locator).first() : locator;
    const y = await l.evaluate((e, o) => e.getBoundingClientRect().top + window.scrollY - o, offset);
    await api.scrollTo(y, ms);
  },
  card: (fn, ...a) => page.evaluate(([fn, a]) => window.card[fn](...a), [fn, a]),
};

// warm up the site so fonts and data are cached before recording starts
await page.goto(BASE, { waitUntil: "networkidle" }).catch(() => {});
await page.goto(api.cards, { waitUntil: "networkidle" });
await page.evaluate(() => window.card.title(""));
await sleep(500);

await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await sleep(300);
t0 = frames.length ? frames[0].ts : Date.now() / 1000;
for (const s of scenes) {
  const t = now();
  await s.run(api);
  console.log(`${s.name.padEnd(14)} ${t.toFixed(1)}s → ${now().toFixed(1)}s`);
}
await sleep(400);
await cdp.send("Page.stopScreencast");
const end = Date.now() / 1000;
await browser.close();

// variable-rate frames → constant 30 fps
t0 = frames[0].ts;
const list = frames
  .map((f, i) => `file '${f.file}'\nduration ${(((frames[i + 1]?.ts ?? end) - f.ts) || 0.001).toFixed(4)}`)
  .join("\n") + `\nfile '${frames[frames.length - 1].file}'\n`;
writeFileSync(resolve(FRAMES, "list.txt"), list);
writeFileSync(resolve(dirname(OUT), "timeline.json"), JSON.stringify(timeline.map((x) => ({ ...x, t: +(x.t).toFixed(2) })), null, 1));
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", resolve(FRAMES, "list.txt"), "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-movflags", "+faststart", OUT], { stdio: "inherit" });
const D = end - t0;
console.log(`frames ${frames.length}, duration ${D.toFixed(1)}s → ${OUT}`);

// ---- audio: narration clips at their caption times + quiet ambient bed ----
const clips = timeline.filter((x) => DUR[x.key]);
const inputs = ["-i", OUT, "-i", resolve(HERE, "out/bed.m4a")];
clips.forEach((c) => inputs.push("-i", resolve(CLIPS, `${c.key}.wav`)));
const vf = clips.map((c, i) => `[${i + 2}:a]aresample=48000,adelay=${Math.round(c.t * 1000)}:all=1[c${i}]`).join(";");
const filter = `${vf};${clips.map((_, i) => `[c${i}]`).join("")}amix=inputs=${clips.length}:normalize=0,loudnorm=I=-16:TP=-1.5[v];` +
  `[1:a]atrim=0:${D.toFixed(2)},volume=0.55,afade=t=in:d=2,afade=t=out:st=${(D - 3).toFixed(2)}:d=3[b];[v][b]amix=inputs=2:normalize=0:duration=first[a]`;
const FINAL = OUT.replace(/\.mp4$/, "-voice.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", filter, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", D.toFixed(2), "-movflags", "+faststart", FINAL], { stdio: "inherit" });
console.log(`narrated → ${FINAL}`);
