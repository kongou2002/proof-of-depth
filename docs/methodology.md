# How Proof of Depth measures a pool

Proof of Depth checks how much a sale of a fixed size would move the price in one PumpSwap pool. The agreement sets the pool, sell mint and amount, fee assumption, observation window, sampling interval, maximum shortfall, minimum coverage and minimum pass rate. It makes a payment contingent on measured pool performance. It cannot attribute liquidity to a particular market maker.

## Price impact

CoinGecko supplies both token balances through pool composition. We use the mint relationships and trade orientation to identify the input reserve **R**. The fixed sell amount **S** is in atomic units and is converted using input-token decimals. For a base-to-quote sale, R is the base-token balance. For the reverse trade, R is the quote-token balance. Both balances must be positive. Total USD reserves are shown for comparison and are never substituted for R.

With constant product and zero fees, the modeled average execution price falls short of the starting pool spot price by **S / (R + S)**. We apply a fixed output haircut **f** to model fees, so shortfall is **1 − (1 − f) × R / (R + S)**. We round the result up to a whole basis point and count equal-to-cap observations as passes. The replay assumes 100 bps because CoinGecko returned a null pool fee. Actual execution can differ because of dynamic fees, vault accounting, rounding, token extensions, and concurrent trades. This is a model of price impact at the observed balance, not an executable quote. Concentrated and bin-based pools require different math.

## Sampling and results

We sample on a fixed grid beginning at the window start and ending before its exclusive end. Duplicate or off-grid observations cannot inflate counts. Both request and receipt must fall within the assigned slot. If composition is missing or invalid, the pool identity differs, a request fails, or it falls outside its slot, the slot stays uncovered. CoinGecko does not report an authoritative timestamp for underlying reserve state. Our stale flag detects timing of collection, with the possibility that the provider's underlying data is older.

Coverage is valid samples divided by expected slots. Pass rate is passing samples divided by valid samples. The result is **INCONCLUSIVE** when coverage misses the minimum or there are no valid samples. With adequate coverage, it is **PASS** or **FAIL** according to the minimum pass rate. A report from an open window is provisional. Missing slots between polls, brief liquidity changes, and liquidity that appears only at scheduled observations remain limitations.

Pool volume, buy/sell counts, hourly candles, top-ten holder share and repeated wallet frequency add context. They do not participate in payout. A bounded trade sample cannot prove organic volume. A repeated wallet may be a router or market maker, and address concentration does not identify ownership or self-trading. Published charts cover completed hours within the preceding 48 hours relative to the fixture cutoff. Hours without source candles are omitted.

## CoinGecko and devnet evidence

Requests use the CoinGecko Pro API at `https://pro-api.coingecko.com/api/v3`. The key is read on the capture/publish side only.

| GET path | Purpose |
|---|---|
| `/onchain/networks/solana/pools/{pool}?include_composition=true` | Pool address, DEX and mint relationships, per-token balances, USD reserves, volume and transaction counts |
| `/onchain/networks/solana/tokens/{mint}` | Input decimals when they are omitted from capture arguments |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=usd&limit=24&token={mint}` | Context summary of available completed hourly candles |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour?currency=usd&token={baseMint}&limit=49&before_timestamp={seconds}` | Published chart, filtered by the 48-hour window and completed candle time |
| `/onchain/networks/solana/pools/{pool}/trades` | Descriptive wallet frequency in the returned sample |
| `/onchain/networks/solana/tokens/{mint}/info` | Descriptive top-ten holder share |

Data by CoinGecko API. The replay uses genuine observations. Escrow effects are on Solana devnet. An evaluator attests the rule outcome. The evidence hash lets a reader check the attested bytes, while the terms hash binds the agreement included in that report. The hash alone does not authenticate the upstream response. See [Evidence v1](evidence-schema.md) for its serialization rules.

From the repository root, `pnpm --filter @longtail/measure run publish` refreshes public data. The explicit `run` selects the local script because pnpm reserves bare `publish` for registry publishing. On GitHub, select GitHub Actions as the Pages source and set the repository secret named `COINGECKO_PRO_API_KEY`. Scheduled refresh publishes each newly observed three-minute window on a 15-minute cadence.
