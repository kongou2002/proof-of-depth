import { appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { CoinGecko } from "@longtail/cg";
import { canonicalJson, evidenceHash } from "@longtail/evidence";
import { captureRaw, describe, emptyContext, evaluate, observationFromRaw, poolIdentity, validateAgreement, type Agreement, type RawSample } from "./index.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const { values } = parseArgs({ options: {
  pool: { type: "string" }, minutes: { type: "string", default: "10" },
  "interval-seconds": { type: "string", default: "60" }, "size-base-units": { type: "string", default: "1000000" },
  "input-decimals": { type: "string" }, "fee-bps": { type: "string", default: "100" },
  "max-shortfall-bps": { type: "string", default: "500" },
  "min-coverage-pct": { type: "string", default: "80" }, "min-pass-rate-pct": { type: "string", default: "80" },
  "from-raw": { type: "string" }, out: { type: "string" }, resume: { type: "boolean" },
  reverse: { type: "boolean" },
} });

async function main() {
  if (!values.pool) throw new Error("Use capture --pool <addr> --minutes N");
  if (values.resume && (!values["from-raw"] || !values.out)) {
    throw new Error("Resume requires --from-raw and --out");
  }
  try { process.loadEnvFile(resolve(root, ".env")); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const cg = CoinGecko.fromEnv();
  const interval = Number(values["interval-seconds"]);
  const minutes = Number(values.minutes);
  const duration = Math.round(minutes * 60_000);
  const rows = values["from-raw"]
    ? (await readFile(values["from-raw"], "utf8")).trim().split("\n").map(line => JSON.parse(line) as RawSample)
    : [];
  const first = rows[0] ?? await captureRaw(values.pool, cg);
  if (!rows.length) rows.push(first);
  const identity = poolIdentity(rows.find(row => row.response !== undefined)?.response);
  if (identity.dex !== "pumpswap" || identity.address !== values.pool || !identity.baseMint || !identity.quoteMint) {
    throw new Error("Pool is unavailable or not a supported PumpSwap pool");
  }
  const mint = values.reverse ? identity.quoteMint : identity.baseMint;
  const inputDecimals = values["input-decimals"] === undefined
    ? (await cg.get(`/onchain/networks/solana/tokens/${mint}`)).data?.attributes?.decimals
    : Number(values["input-decimals"]);
  const agreement: Agreement = {
    agreementId: `capture:${values.pool}:${first.slotAt}`,
    poolAddress: values.pool, dex: "pumpswap", baseMint: identity.baseMint, quoteMint: identity.quoteMint,
    orientation: values.reverse ? "QUOTE_TO_BASE" : "BASE_TO_QUOTE",
    sellSizeBaseUnits: values["size-base-units"], inputDecimals,
    feeModel: { kind: "FIXED_OUTPUT_HAIRCUT", bps: Number(values["fee-bps"]) },
    maxShortfallBps: Number(values["max-shortfall-bps"]), minCoveragePct: Number(values["min-coverage-pct"]),
    minPassRatePct: Number(values["min-pass-rate-pct"]),
    windowStart: first.slotAt, windowEnd: first.slotAt + duration, samplingIntervalSeconds: interval,
  };
  validateAgreement(agreement);
  const dir = resolve(values.out ?? resolve(root, "data/replay", `${values.pool}-${first.slotAt}`));
  await mkdir(dir, { recursive: true });
  const emit = async (name: string, body: string) => {
    const path = resolve(dir, name);
    const pending = path + ".tmp";
    await writeFile(pending, body);
    await rename(pending, path);
  };
  const render = async (context = emptyContext()) => {
    const inWindow = rows.filter(row => row.slotAt < agreement.windowEnd);
    const observations = inWindow.map(row => observationFromRaw(agreement, row));
    const report = evaluate(agreement, observations, context);
    await emit("observations.ndjson", observations.map(o => JSON.stringify(o)).join("\n") + "\n");
    await emit("evidence.json", canonicalJson(report));
    return report;
  };
  if (!values["from-raw"] || values.resume) {
    const rawPath = values["from-raw"] ?? resolve(dir, "raw.ndjson");
    if (!values.resume) await writeFile(rawPath, JSON.stringify(first) + "\n", { flag: "wx" });
    await render();
    for (let ts = rows[rows.length - 1].slotAt + interval * 1000; ts < agreement.windowEnd; ts += interval * 1000) {
      while (Date.now() < ts) await sleep(ts - Date.now());
      if (Date.now() >= Math.min(ts + interval * 1000, agreement.windowEnd)) continue;
      const raw = await captureRaw(values.pool, cg, ts);
      rows.push(raw);
      await appendFile(rawPath, JSON.stringify(raw) + "\n");
      await render();
    }
    while (Date.now() < agreement.windowEnd) await sleep(agreement.windowEnd - Date.now());
  }
  const context = values["from-raw"] && !values.resume
    ? emptyContext()
    : await describe(agreement, cg, rows.slice().reverse().find(row => row.response !== undefined));
  const report = await render(context);
  console.log(JSON.stringify({ dir, evidenceHash: evidenceHash(report), summary: report.summary }));
}

main().catch(error => {
  // Upstream errors can include raw response text. Avoid echoing it from this CLI.
  console.error(error instanceof Error && error.name === "Error" && !("status" in error) ? error.message : error?.name ?? "Capture failed");
  process.exitCode = 1;
});
