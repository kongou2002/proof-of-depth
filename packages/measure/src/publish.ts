import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { CoinGecko } from "@longtail/cg";
import { canonicalJson, evidenceHash, type EvidenceReport } from "@longtail/evidence";
import { evaluate, poolIdentity, type RawSample } from "./index.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const publicData = resolve(root, "web/public/data");
const replay = resolve(root, "data/replay");
const live = resolve(root, "data/live");
const hourMs = 3_600_000;

const markets = [
  { slug: "ta", baseSymbol: "TA", quoteSymbol: "SOL", poolAddress: "45YzTFoNHrkgvg2UDmCGGALhYcarVXutu3C3Y4bwBkWX" },
  { slug: "town", baseSymbol: "TOWN", quoteSymbol: "SOL", poolAddress: "4QNPHRToed63LdB5WzM1uBcZvPpsTXKj7wJ3ohgmV9Rb" },
] as const;
const uof = { slug: "uof", baseSymbol: "UOF", quoteSymbol: "SOL", poolAddress: "CFbnEbxiy5VB2d9cBz5dGKGAbuS9uP9NwoNvdrYHpYpz" } as const;
type Market = typeof markets[number] | typeof uof;
const periodLabels = { demo: "Demo replay", "180m": "Three-hour capture", live: "Latest capture", "15m": "Fifteen-minute capture" };

interface Candle {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

async function chart(cg: CoinGecko, agreement: EvidenceReport["agreement"], cutoff: number): Promise<Candle[]> {
  const query = new URLSearchParams({
    currency: "usd", token: agreement.baseMint, limit: "49", before_timestamp: String(Math.floor(cutoff / 1000)),
  });
  const response = await cg.get<{ data?: { attributes?: { ohlcv_list?: unknown } } }>(
    `/onchain/networks/solana/pools/${agreement.poolAddress}/ohlcv/hour?${query}`,
  );
  const rows = response.data?.attributes?.ohlcv_list;
  if (!Array.isArray(rows)) throw new Error("CoinGecko chart response is missing candles");
  const byTime = new Map<number, Candle>();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 6 ||
        !row.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0)) continue;
    const [seconds, open, high, low, close, volume] = row as number[];
    const ts = seconds * 1000;
    if (!Number.isSafeInteger(ts) || ts % hourMs !== 0 || ts < cutoff - 48 * hourMs || ts + hourMs > cutoff ||
        low > Math.min(open, close) || high < Math.max(open, close)) continue;
    byTime.set(ts, { ts, open, high, low, close, volume });
  }
  return [...byTime.values()].sort((a, b) => a.ts - b.ts);
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeAtomic(path: string, body: string): Promise<void> {
  const pending = `${path}.${process.pid}.tmp`;
  await writeFile(pending, body);
  await rename(pending, path);
}

function toUiAmount(amount: string, decimals: number): string {
  if (decimals === 0) return amount;
  const digits = amount.padStart(decimals + 1, "0");
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return fraction ? `${digits.slice(0, -decimals)}.${fraction}` : digits.slice(0, -decimals);
}

function metric(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

async function prepare(cg: CoinGecko, market: Market, kind: keyof typeof periodLabels, now: number) {
  const fixture = `${market.slug}-${kind}`;
  const inputDir = resolve(kind === "live" ? live : replay, fixture);
  const evidence = await readOptional(resolve(inputDir, "evidence.json"));
  if (evidence === null && kind === "live") return null;
  if (evidence === null) throw new Error(`Missing report for ${fixture}`);
  const report = JSON.parse(evidence) as EvidenceReport;
  const agreement = report.agreement;
  if (report.schemaVersion !== 1 || agreement.poolAddress !== market.poolAddress ||
      canonicalJson(evaluate(agreement, report.observations, report.context)) !== canonicalJson(report)) {
    throw new Error(`Invalid report for ${fixture}`);
  }
  const rawPath = kind === "180m"
    ? resolve(replay, `${market.poolAddress}.raw.ndjson`)
    : resolve(inputDir, "raw.ndjson");
  const rawText = await readFile(rawPath, "utf8");
  // An active collector may be appending the last line.
  const completeLines = rawText.slice(0, rawText.lastIndexOf("\n") + 1).split("\n").filter(Boolean);
  const rows = completeLines.map(line => JSON.parse(line) as RawSample);
  const usable = report.observations.filter(o => !o.stale && !o.missing).at(-1);
  const raw = usable && rows.find(row => row.slotAt === usable.ts && canonicalJson(row.source) === canonicalJson(usable.source));
  const description = poolIdentity(raw?.response);
  const volume = description.attributes.volume_usd as { h24?: unknown } | undefined;
  const cutoff = Math.min(agreement.windowEnd, now);
  const candles = await chart(cg, agreement, cutoff);
  const canonical = canonicalJson(report);
  return {
    fixture,
    canonical,
    series: report.observations.map(({ ts, shortfallBps, pass, stale, missing }) => ({ ts, shortfallBps, pass, stale, missing })),
    candles,
    entry: {
      fixture,
      label: `${market.baseSymbol} / ${market.quoteSymbol} · ${periodLabels[kind]}`,
      poolAddress: agreement.poolAddress,
      baseSymbol: market.baseSymbol,
      quoteSymbol: market.quoteSymbol,
      tvlUsd: metric(description.attributes.reserve_in_usd),
      volume24hUsd: metric(volume?.h24),
      sellSizeUi: toUiAmount(agreement.sellSizeBaseUnits, agreement.inputDecimals),
      outcome: report.summary.outcome,
      coveragePct: report.summary.coveragePct,
      passRatePct: report.summary.passRatePct,
      evidenceHash: evidenceHash(report),
      termsHash: createHash("sha256").update(canonicalJson(agreement), "utf8").digest("hex"),
      windowStart: agreement.windowStart,
      windowEnd: agreement.windowEnd,
      updatedAt: Math.max(agreement.windowStart, ...report.observations.map(o => o.source.receivedAt),
        ...report.context.sources.map(source => source.receivedAt)),
      provisional: now < agreement.windowEnd,
    },
  };
}

async function main() {
  const { values } = parseArgs({ options: { fixture: { type: "string" } } });
  if (values.fixture && values.fixture !== "uof-15m") throw new Error("The supported selective publication is --fixture uof-15m");
  try {
    process.loadEnvFile(resolve(root, ".env"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const cg = CoinGecko.fromEnv();
  const now = Date.now();
  const entries = [];
  const indexPath = resolve(publicData, "index.json");
  const previous: { fixture: string }[] = values.fixture ? JSON.parse(await readFile(indexPath, "utf8")) : [];
  // Fetch and validate every fixture before replacing any published files.
  if (!values.fixture) {
    for (const kind of ["demo", "180m", "live"] as const) {
      for (const market of markets) {
        const fixture = await prepare(cg, market, kind, now);
        if (fixture) entries.push(fixture);
      }
    }
  }
  const shortFixture = await prepare(cg, uof, "15m", now);
  if (shortFixture) entries.push(shortFixture);
  for (const { fixture, canonical, series, candles } of entries) {
    const dir = resolve(publicData, fixture);
    await mkdir(dir, { recursive: true });
    await Promise.all([
      writeAtomic(resolve(dir, "evidence.json"), canonical),
      writeAtomic(resolve(dir, "series.json"), JSON.stringify(series) + "\n"),
      writeAtomic(resolve(dir, "ohlcv.json"), JSON.stringify(candles) + "\n"),
    ]);
  }
  const updated = entries.map(({ entry }) => entry);
  const updatedIds = new Set<string>(updated.map(entry => entry.fixture));
  const index = [...previous.filter(entry => !updatedIds.has(entry.fixture)), ...updated];
  await writeAtomic(indexPath, JSON.stringify(index, null, 2) + "\n");
  console.log(`Published ${entries.length} fixtures to web/public/data`);
}

main().catch(error => {
  // Avoid echoing upstream response bodies.
  console.error(typeof error?.status === "number" ? `CoinGecko chart request failed (${error.status})` : error.message);
  process.exitCode = 1;
});
