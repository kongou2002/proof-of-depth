import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evidenceHash, type EvidenceReport } from "@longtail/evidence";
import { evaluate, observationFromRaw, type RawSample } from "./index.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function main() {
  const [input, ...extra] = process.argv.slice(2);
  if (!input || extra.length) throw new Error("Usage: pnpm --filter @longtail/measure run recount <fixture-dir>");
  const dir = resolve(input.includes("/") ? process.env.INIT_CWD ?? root : resolve(root, "data/replay"), input);
  const fixture = basename(dir);
  const recorded = JSON.parse(await readFile(resolve(dir, "evidence.json"), "utf8")) as EvidenceReport;
  if (recorded.schemaVersion !== 1) throw new Error("Unsupported evidence version");
  const { agreement, context } = recorded;
  const localRaw = await readOptional(resolve(dir, "raw.ndjson"));
  const sharedRaw = resolve(dir, "..", `${agreement.poolAddress}.raw.ndjson`);
  const text = localRaw ?? await readFile(sharedRaw, "utf8");
  const rows = text.trimEnd().split("\n").filter(Boolean).map(line => JSON.parse(line) as RawSample);

  // Context is descriptive and captured separately; the raw reserve tape determines every observation and the outcome.
  const samples = rows.filter(row => row.slotAt >= agreement.windowStart && row.slotAt < agreement.windowEnd)
    .map(row => observationFromRaw(agreement, row));
  const report = evaluate(agreement, samples, context);
  const bySlot = new Map(report.observations.map(observation => [observation.ts, observation]));
  const { summary } = report;
  const intervalMs = agreement.samplingIntervalSeconds * 1000;

  console.log(`Recount ${fixture} · ${new Date(agreement.windowStart).toISOString().slice(0, 10)} UTC`);
  console.log("Time UTC      bps  Sample");
  for (let ts = agreement.windowStart; ts < agreement.windowEnd; ts += intervalMs) {
    const sample = bySlot.get(ts);
    const status = !sample || sample.missing ? "MISSING" : sample.stale ? "STALE" : sample.pass ? "PASS" : "FAIL";
    const bps = String(sample?.shortfallBps ?? "—").padStart(4);
    console.log(`${new Date(ts).toISOString().slice(11, 19)}     ${bps}  ${status}`);
  }
  console.log(`${summary.outcome} · ${summary.observed}/${summary.expected} covered · ${summary.passing}/${summary.observed} passed`);
  console.log("Replay recalculates samples and outcome. Descriptive context is retained.");
  const calculated = evidenceHash(report);
  console.log(`Recomputed SHA-256  ${calculated}`);
  const published = await readOptional(resolve(root, "web/public/data", fixture, "evidence.json"));
  if (published === null) {
    console.log("MISMATCH · published evidence file is missing");
    process.exitCode = 1;
    return;
  }
  const publishedHash = createHash("sha256").update(published, "utf8").digest("hex");
  console.log(`Published  SHA-256  ${publishedHash}`);
  console.log(calculated === publishedHash ? "match" : "MISMATCH");
  if (calculated !== publishedHash) process.exitCode = 1;
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Recount failed");
  process.exitCode = 1;
});
