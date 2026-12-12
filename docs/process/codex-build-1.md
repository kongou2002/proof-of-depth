GO: the user approved "Proof of Depth" (docs/STRATEGY.md, docs/codex-agree.md). Build your part now in
/Users/admin/code/hackathon/longtail (pnpm workspace, Node 20, TypeScript ESM). CoinGecko client already exists:
packages/cg (CoinGecko.fromEnv(), reads COINGECKO_PRO_API_KEY from .env — never print or commit the key; Node's fetch
ignores the sandbox proxy, so network runs may need to go outside the sandbox).

Deliverables (you own these paths only: packages/evidence/**, packages/measure/**, data/replay/**, docs/evidence-schema.md):
1. packages/evidence: versioned evidence schema v1 (TypeScript types + a JSON Schema + canonical JSON serialization
   and sha256 `evidenceHash`). Content: agreement terms reference (agreement id, pool address, dex, base/quote mints,
   orientation, sell size in base units, max shortfall bps, min coverage %, window start/end, sampling interval),
   observations (ts, source = coingecko endpoint + request time, base/quote balances from include_composition,
   computed shortfall bps incl. fee model, pass/fail, stale/missing flags), descriptive context (OHLCV summary,
   volume, trade counts, top-holder concentration — labelled descriptive), summary (samples expected/observed,
   coverage %, pass rate, outcome PASS | FAIL | INCONCLUSIVE with the rule that produced it). Document it in
   docs/evidence-schema.md. Freeze v1 early and tell Claude (worker_done note or ask) because the evaluator and the
   Anchor program bind to `evidenceHash` and the outcome enum.
2. packages/measure: the CPMM adapter (start with PumpSwap if composition + fees are reliable, else Raydium CPMM;
   verify the pool's program/dex via CoinGecko `relationships.dex`), shortfall math with fees, a sampler
   (`sample(agreement)` -> observation), an evaluator `evaluate(agreement, observations)` -> evidence report that is
   deterministic for the same inputs, and a CLI: `pnpm --filter @longtail/measure capture --pool <addr> --minutes N`.
   Unit tests (node:test or vitest) for the math, orientation, coverage and outcome rules.
3. data/replay: start capturing NOW real timestamped observations for a pair of comparable pools (similar TVL and
   24h volume, one deep and one shallow at the chosen size) every 1-2 minutes for several hours, so the demo replays
   genuine data; save raw CoinGecko responses + derived observations; note provenance in data/replay/README.md.
Report with worker_done listing the schema version, commands, test results and the chosen pools.
