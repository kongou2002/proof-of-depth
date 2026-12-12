import { CoinGecko } from "@longtail/cg";
import { SCHEMA_VERSION, type Agreement, type DescriptiveContext, type EvidenceReport, type Observation, type Source } from "@longtail/evidence";

export type { Agreement, DescriptiveContext, EvidenceReport, Observation, Source } from "@longtail/evidence";

type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as RecordValue : {};
const isInteger = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max;
export const isAddress = (value: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);

export interface RawSample {
  slotAt: number;
  source: Source;
  response?: unknown;
  errorStatus?: number | null;
}

export function poolEndpoint(address: string): string {
  if (!isAddress(address)) throw new TypeError("Invalid pool address");
  return `/onchain/networks/solana/pools/${address}?include_composition=true`;
}

export function poolIdentity(response: unknown) {
  const data = record(record(response).data);
  const attributes = record(data.attributes);
  const relationships = record(data.relationships);
  const id = (name: string) => record(record(relationships[name]).data).id;
  const mint = (value: unknown) => typeof value === "string" && value.startsWith("solana_") && isAddress(value.slice(7)) ? value.slice(7) : null;
  return {
    address: attributes.address,
    dex: id("dex"),
    baseMint: mint(id("base_token")),
    quoteMint: mint(id("quote_token")),
    attributes,
  };
}

function decimal(value: unknown): string | null {
  return typeof value === "string" && /^(?:0|[1-9]\d{0,49})(?:\.\d{1,50})?$/.test(value) ? value : null;
}

function decimalParts(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return { amount: BigInt(whole + fraction), scale: 10n ** BigInt(fraction.length) };
}

/** Rounded up to integer bps. Static output haircut is a contract assumption. */
export function shortfallBps(inputReserve: string, sellSizeBaseUnits: string, inputDecimals: number, feeBps: number): number {
  if (!decimal(inputReserve) || !/^[1-9]\d{0,35}$/.test(sellSizeBaseUnits) ||
      !isInteger(inputDecimals, 0, 18) || !isInteger(feeBps, 0, 10_000)) throw new TypeError("Invalid shortfall inputs");
  const { amount, scale } = decimalParts(inputReserve);
  if (amount === 0n) throw new RangeError("Input reserve must be positive");
  const reserve = amount * 10n ** BigInt(inputDecimals);
  const sell = BigInt(sellSizeBaseUnits) * scale;
  const denominator = reserve + sell;
  const numerator = sell * 10_000n + reserve * BigInt(feeBps);
  return Number((numerator + denominator - 1n) / denominator);
}

export function validateAgreement(agreement: Agreement): void {
  const a = agreement;
  if (!a.agreementId || ![a.poolAddress, a.baseMint, a.quoteMint].every(isAddress) || a.baseMint === a.quoteMint ||
      a.dex !== "pumpswap" || !["BASE_TO_QUOTE", "QUOTE_TO_BASE"].includes(a.orientation) ||
      !/^[1-9]\d{0,35}$/.test(a.sellSizeBaseUnits) || !isInteger(a.inputDecimals, 0, 18) ||
      a.feeModel.kind !== "FIXED_OUTPUT_HAIRCUT" || !isInteger(a.feeModel.bps, 0, 10_000) ||
      !isInteger(a.maxShortfallBps, 0, 10_000) ||
      ![a.minCoveragePct, a.minPassRatePct].every(p => isInteger(p, 0, 100)) ||
      !isInteger(a.windowStart, 0, Number.MAX_SAFE_INTEGER) || !isInteger(a.windowEnd, 1, Number.MAX_SAFE_INTEGER) ||
      a.windowStart >= a.windowEnd || !isInteger(a.samplingIntervalSeconds, 1, 86_400) ||
      Math.ceil((a.windowEnd - a.windowStart) / (a.samplingIntervalSeconds * 1000)) > 10_000) {
    throw new TypeError("Invalid v1 agreement terms");
  }
}

export async function captureRaw(poolAddress: string, cg: CoinGecko, slotAt = Date.now()): Promise<RawSample> {
  const endpoint = poolEndpoint(poolAddress);
  const requestedAt = Date.now();
  const source = () => ({ provider: cg.source, endpoint, requestedAt, receivedAt: Date.now() });
  try {
    const response = await cg.get<unknown>(endpoint, { ttlMs: 0 });
    return { slotAt, source: source(), response };
  } catch (error) {
    const status = record(error).status;
    return { slotAt, source: source(), errorStatus: typeof status === "number" ? status : null };
  }
}

export function observationFromRaw(agreement: Agreement, raw: RawSample): Observation {
  validateAgreement(agreement);
  const { slotAt, source } = raw;
  const stale = source.requestedAt < slotAt || source.receivedAt < source.requestedAt ||
    source.receivedAt >= Math.min(slotAt + agreement.samplingIntervalSeconds * 1000, agreement.windowEnd);
  const missing = (reason: NonNullable<Observation["reason"]>): Observation => ({
    ts: slotAt, source, baseBalance: null, quoteBalance: null, shortfallBps: null, pass: null, stale, missing: true, reason,
  });
  if (raw.response === undefined) return missing("HTTP_ERROR");
  const id = poolIdentity(raw.response);
  if (source.endpoint !== poolEndpoint(agreement.poolAddress) || id.address !== agreement.poolAddress ||
      id.dex !== agreement.dex || id.baseMint !== agreement.baseMint || id.quoteMint !== agreement.quoteMint) return missing("POOL_MISMATCH");
  const baseBalance = decimal(id.attributes.base_token_balance);
  const quoteBalance = decimal(id.attributes.quote_token_balance);
  if (!baseBalance || !quoteBalance || decimalParts(baseBalance).amount === 0n || decimalParts(quoteBalance).amount === 0n) {
    return missing("INVALID_COMPOSITION");
  }
  const inputBalance = agreement.orientation === "BASE_TO_QUOTE" ? baseBalance : quoteBalance;
  const bps = shortfallBps(inputBalance, agreement.sellSizeBaseUnits, agreement.inputDecimals, agreement.feeModel.bps);
  return {
    ts: slotAt, source, baseBalance, quoteBalance,
    shortfallBps: stale ? null : bps, pass: stale ? null : bps <= agreement.maxShortfallBps,
    stale, missing: false, reason: stale ? "OUTSIDE_SLOT" : null,
  };
}

export async function sample(agreement: Agreement, cg = CoinGecko.fromEnv(), slotAt?: number): Promise<Observation> {
  validateAgreement(agreement);
  const interval = agreement.samplingIntervalSeconds * 1000;
  const currentSlot = agreement.windowStart + Math.floor((Date.now() - agreement.windowStart) / interval) * interval;
  const ts = slotAt ?? currentSlot;
  if (ts < agreement.windowStart || ts >= agreement.windowEnd || (ts - agreement.windowStart) % interval !== 0) {
    throw new RangeError("Sampling slot is outside the agreement grid");
  }
  return observationFromRaw(agreement, await captureRaw(agreement.poolAddress, cg, ts));
}

export const emptyContext = (): DescriptiveContext => ({
  descriptive: true, ohlcv: null, volumeUsd24h: null, tradeCounts24h: null, top10HolderPct: null,
  sampledTradeCount: null, topWalletTradeSharePct: null, sources: [],
});

export function evaluate(agreement: Agreement, observations: readonly Observation[], context = emptyContext()): EvidenceReport {
  validateAgreement(agreement);
  const interval = agreement.samplingIntervalSeconds * 1000;
  const expected = Math.ceil((agreement.windowEnd - agreement.windowStart) / interval);
  const ordered = [...observations].sort((a, b) => a.ts - b.ts);
  for (const [i, o] of ordered.entries()) {
    if (!Number.isSafeInteger(o.ts) || o.ts < agreement.windowStart || o.ts >= agreement.windowEnd ||
        (o.ts - agreement.windowStart) % interval !== 0 || ordered[i - 1]?.ts === o.ts ||
        o.source.endpoint !== poolEndpoint(agreement.poolAddress)) {
      throw new TypeError("Observation has a duplicate slot, invalid slot or wrong source");
    }
    if (o.missing || o.stale) {
      if (o.shortfallBps !== null || o.pass !== null) throw new TypeError("Invalid unavailable observation");
      continue;
    }
    if (o.source.requestedAt < o.ts || o.source.receivedAt < o.source.requestedAt ||
        o.source.receivedAt >= Math.min(o.ts + interval, agreement.windowEnd)) throw new TypeError("Observation is stale");
    const input = agreement.orientation === "BASE_TO_QUOTE" ? o.baseBalance : o.quoteBalance;
    if (!o.baseBalance || !o.quoteBalance || !decimal(o.baseBalance) || !decimal(o.quoteBalance) ||
        decimalParts(o.baseBalance).amount === 0n || decimalParts(o.quoteBalance).amount === 0n || !input) {
      throw new TypeError("Observation is missing reserves");
    }
    const bps = shortfallBps(input, agreement.sellSizeBaseUnits, agreement.inputDecimals, agreement.feeModel.bps);
    if (bps !== o.shortfallBps || o.pass !== (bps <= agreement.maxShortfallBps)) throw new TypeError("Observation does not match terms");
  }
  const observed = ordered.filter(o => !o.stale && !o.missing).length;
  const passing = ordered.filter(o => o.pass === true).length;
  const coverageOkay = observed > 0 && observed * 100 >= expected * agreement.minCoveragePct;
  const passRateOkay = passing * 100 >= observed * agreement.minPassRatePct;
  return {
    schemaVersion: SCHEMA_VERSION, agreement, observations: ordered, context,
    summary: {
      expected, observed, passing, coveragePct: 100 * observed / expected,
      passRatePct: observed ? 100 * passing / observed : null,
      outcome: !coverageOkay ? "INCONCLUSIVE" : passRateOkay ? "PASS" : "FAIL",
      rule: !coverageOkay ? "BELOW_MIN_COVERAGE" : passRateOkay ? "MET_THRESHOLDS" : "BELOW_MIN_PASS_RATE",
    },
  };
}

/** Context is observed at report time and never participates in settlement. */
export async function describe(agreement: Agreement, cg: CoinGecko, latestPool?: RawSample): Promise<DescriptiveContext> {
  const context = emptyContext();
  const { poolAddress, orientation, baseMint, quoteMint } = agreement;
  const token = orientation === "BASE_TO_QUOTE" ? baseMint : quoteMint;
  const root = `/onchain/networks/solana/pools/${poolAddress}`;
  async function read(endpoint: string) {
    const requestedAt = Date.now();
    try {
      const response = await cg.get<unknown>(endpoint, { ttlMs: 0 });
      return { response, source: { provider: cg.source, endpoint, requestedAt, receivedAt: Date.now() } };
    } catch {
      return null;
    }
  }
  const [history, trades, info] = await Promise.all([
    read(`${root}/ohlcv/hour?currency=usd&limit=24&token=${token}`),
    read(`${root}/trades`),
    read(`/onchain/networks/solana/tokens/${token}/info`),
  ]);
  for (const result of [latestPool?.response === undefined ? null : latestPool, history, trades, info]) {
    if (result) context.sources.push(result.source);
  }
  const attrs = (response: unknown) => record(record(record(response).data).attributes);
  const market = attrs(latestPool?.response);
  context.volumeUsd24h = decimal(record(market.volume_usd).h24);
  const transactions = record(record(market.transactions).h24);
  const count = (value: unknown) => typeof value === "number" && isInteger(value, 0, Number.MAX_SAFE_INTEGER) ? value : null;
  const buys = count(transactions.buys);
  const sells = count(transactions.sells);
  if (buys !== null && sells !== null) context.tradeCounts24h = { buys, sells, uniqueTraders: count(transactions.unique_traders) };
  const holderShare = decimal(record(record(attrs(info?.response).holders).distribution_percentage).top_10);
  if (holderShare !== null && Number(holderShare) <= 100) context.top10HolderPct = Number(holderShare);

  const candles = attrs(history?.response).ohlcv_list;
  if (Array.isArray(candles)) {
    const valid = candles.filter((row): row is number[] => Array.isArray(row) && row.length === 6 &&
      row.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0) &&
      row[0] * 1000 + 3_600_000 <= history!.source.requestedAt).sort((a, b) => a[0] - b[0]);
    if (valid.length) context.ohlcv = {
      candles: valid.length, openUsd: valid[0][1], closeUsd: valid[valid.length - 1][4],
      highUsd: Math.max(...valid.map(row => row[2])), lowUsd: Math.min(...valid.map(row => row[3])),
      volumeUsd: valid.reduce((total, row) => total + row[5], 0),
    };
  }
  const rows = record(trades?.response).data;
  if (Array.isArray(rows)) {
    const wallets = new Map<string, number>();
    for (const row of rows) {
      const address = record(record(row).attributes).tx_from_address;
      if (typeof address === "string" && isAddress(address)) wallets.set(address, (wallets.get(address) ?? 0) + 1);
    }
    context.sampledTradeCount = rows.length;
    if (rows.length && wallets.size) context.topWalletTradeSharePct = Math.max(...wallets.values()) * 100 / rows.length;
  }
  return context;
}
