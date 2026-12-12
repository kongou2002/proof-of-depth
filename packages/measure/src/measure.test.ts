import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalJson, evidenceHash } from "@longtail/evidence";
import { evaluate, observationFromRaw, poolEndpoint, shortfallBps, type Agreement, type RawSample } from "./index.js";

const agreement: Agreement = {
  agreementId: "test", poolAddress: "45YzTFoNHrkgvg2UDmCGGALhYcarVXutu3C3Y4bwBkWX", dex: "pumpswap",
  baseMint: "Hmonn6V5txqdG5sgjQs4nWLRFhqT3oySh1iC4j78urPU", quoteMint: "So11111111111111111111111111111111111111112",
  orientation: "BASE_TO_QUOTE", sellSizeBaseUnits: "1000000", inputDecimals: 6,
  feeModel: { kind: "FIXED_OUTPUT_HAIRCUT", bps: 100 }, maxShortfallBps: 500,
  minCoveragePct: 50, minPassRatePct: 80, windowStart: 1000, windowEnd: 5000, samplingIntervalSeconds: 1,
};

function raw(slotAt: number, base = "999", quote = "9", dex = "pumpswap"): RawSample {
  return {
    slotAt, source: { provider: "pro", endpoint: poolEndpoint(agreement.poolAddress), requestedAt: slotAt, receivedAt: slotAt + 500 },
    response: { data: {
      attributes: { address: agreement.poolAddress, base_token_balance: base, quote_token_balance: quote },
      relationships: {
        dex: { data: { id: dex } },
        base_token: { data: { id: "solana_" + agreement.baseMint } },
        quote_token: { data: { id: "solana_" + agreement.quoteMint } },
      },
    } },
  };
}

test("exact and conservatively rounded CPMM output shortfall", () => {
  assert.equal(shortfallBps("999", "1000000", 6, 0), 10);
  assert.equal(shortfallBps("999", "1000000", 6, 100), 110);
  assert.equal(shortfallBps("9.5", "500000", 6, 100), 595);
  assert.equal(shortfallBps("99", "1", 0, 0), 100);
  assert.throws(() => shortfallBps("0", "1", 0, 0));
});

test("input orientation and DEX/mint composition gate", () => {
  assert.equal(observationFromRaw(agreement, raw(1000)).pass, true);
  assert.equal(observationFromRaw({ ...agreement, orientation: "QUOTE_TO_BASE" }, raw(1000)).pass, false);
  assert.equal(observationFromRaw(agreement, raw(1000, "999", "9", "raydium")).reason, "POOL_MISMATCH");
  assert.equal(observationFromRaw(agreement, raw(1000, "0")).reason, "INVALID_COMPOSITION");
});

test("coverage precedes pass rate and the evaluator sorts by slot", () => {
  const usable = observationFromRaw(agreement, raw(1000));
  const passing = observationFromRaw(agreement, raw(2000));
  const failing = observationFromRaw(agreement, raw(2000, "9"));
  const delayed = raw(3000);
  delayed.source.receivedAt = 4000;
  const stale = observationFromRaw(agreement, delayed);
  assert.equal(stale.stale, true);
  assert.equal(stale.pass, null);
  const unavailable = observationFromRaw(agreement, { ...raw(4000), response: undefined, errorStatus: 429 });
  assert.equal(unavailable.reason, "HTTP_ERROR");
  assert.equal(evaluate(agreement, [usable, stale, unavailable]).summary.outcome, "INCONCLUSIVE");
  assert.equal(evaluate(agreement, [usable, failing]).summary.outcome, "FAIL");
  const pass = evaluate(agreement, [passing, usable]);
  assert.equal(pass.summary.outcome, "PASS");
  assert.equal(pass.summary.coveragePct, 50);
  assert.equal(evidenceHash(pass), evidenceHash(evaluate(agreement, [usable, passing])));
  assert.throws(() => evaluate(agreement, [usable, usable]));
  assert.throws(() => evaluate(agreement, [{ ...failing, pass: true }]));
});

test("canonical v1 JSON and hash exclude incidental key order", () => {
  assert.equal(canonicalJson({ z: [{ b: 3, a: null }], a: false }), '{"a":false,"z":[{"a":null,"b":3}]}');
  assert.throws(() => canonicalJson({ x: undefined }));
  assert.throws(() => canonicalJson([NaN]));
  assert.match(evidenceHash(evaluate(agreement, [])), /^[a-f0-9]{64}$/);
});
