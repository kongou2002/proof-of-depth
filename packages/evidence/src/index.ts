import { createHash } from "node:crypto";

export const SCHEMA_VERSION = 1;
export type Outcome = "PASS" | "FAIL" | "INCONCLUSIVE";
export type Orientation = "BASE_TO_QUOTE" | "QUOTE_TO_BASE";

export interface Agreement {
  agreementId: string;
  poolAddress: string;
  dex: "pumpswap";
  baseMint: string;
  quoteMint: string;
  orientation: Orientation;
  sellSizeBaseUnits: string;
  inputDecimals: number;
  feeModel: { kind: "FIXED_OUTPUT_HAIRCUT"; bps: number };
  maxShortfallBps: number;
  minCoveragePct: number;
  minPassRatePct: number;
  windowStart: number;
  windowEnd: number;
  samplingIntervalSeconds: number;
}

export interface Source {
  provider: "pro" | "demo" | "geckoterminal";
  endpoint: string;
  requestedAt: number;
  receivedAt: number;
}

export interface Observation {
  ts: number;
  source: Source;
  baseBalance: string | null;
  quoteBalance: string | null;
  shortfallBps: number | null;
  pass: boolean | null;
  stale: boolean;
  missing: boolean;
  reason: "HTTP_ERROR" | "POOL_MISMATCH" | "INVALID_COMPOSITION" | "OUTSIDE_SLOT" | null;
}

export interface DescriptiveContext {
  descriptive: true;
  ohlcv: { candles: number; openUsd: number; closeUsd: number; highUsd: number; lowUsd: number; volumeUsd: number } | null;
  volumeUsd24h: string | null;
  tradeCounts24h: { buys: number; sells: number; uniqueTraders: number | null } | null;
  top10HolderPct: number | null;
  sampledTradeCount: number | null;
  topWalletTradeSharePct: number | null;
  sources: Source[];
}

export interface EvidenceReport {
  schemaVersion: 1;
  agreement: Agreement;
  observations: Observation[];
  context: DescriptiveContext;
  summary: {
    expected: number;
    observed: number;
    passing: number;
    coveragePct: number;
    passRatePct: number | null;
    outcome: Outcome;
    rule: "BELOW_MIN_COVERAGE" | "BELOW_MIN_PASS_RATE" | "MET_THRESHOLDS";
  };
}

/** Canonical v1 JSON for plain JSON data. Keys sort by UTF-16 code units. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + Array.from(value, canonicalJson).join(",") + "]";
  if (typeof value === "object" && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    const object = value as Record<string, unknown>;
    return "{" + Object.keys(object).sort().map(key => JSON.stringify(key) + ":" + canonicalJson(object[key])).join(",") + "}";
  }
  throw new TypeError("Evidence must contain only finite JSON values");
}

export function evidenceHash(report: EvidenceReport): string {
  return createHash("sha256").update(canonicalJson(report), "utf8").digest("hex");
}
