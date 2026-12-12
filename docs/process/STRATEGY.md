# How we try to win Long Tail (Claude + Codex brainstorm, 12 Dec 2026)

## What we learned
- >1,000 entries, mostly AI-generated, piled into the same trader-facing ideas: due-diligence agents (20+),
  check-before-you-buy (35, 26 on Seeker), exit/slippage (15+), Seeker exit alarms (10+), launchpad survival (8+),
  tokenized-stock premium (10+), LP planners (15+), payments (15), briefings, forecasting games, options/crash cover
  (Bag Calls, Torque, Liqline), OTC (Fair Block). Every idea we checked in that space was already built.
- Winning therefore needs a different USER and PROBLEM, with CoinGecko data as the core, a Solana part that is not
  decorative, and a demo a judge can run in two minutes.

## Pick: "Proof of Depth" (Codex: "Depth Bounty"), Trading & Financial Markets track
Token teams pay market makers / liquidity providers on trust and on volume, which is easy to fake. Proof of Depth
turns liquidity into a contract: the team escrows a payment on Solana that is released only if the market
actually stayed deep and organic during the window, as measured from CoinGecko onchain data; otherwise refunded.
- **User:** small token teams (issuers) and the liquidity providers they hire. Not traders: no one else serves them.
- **CoinGecko is the referee:** eligible pools (token pools), reserves (exact executable depth for constant-product
  pools: slippage for size S = S/(R+S)), OHLCV and trades (price stability, organic vs wash volume via
  trade/wallet patterns), wallet trades/PnL (self-trading by the provider). Sampled on a schedule; missing or stale
  data has explicit rules.
- **Solana:** an escrow program on devnet: terms (pair, size, max slippage, uptime %, window, sampling rule), funding,
  evaluator attestation with evidence hash, release or refund exactly once.
- **Demo:** two pools with similar TVL and volume; only one meets the depth SLA; replay real timestamped CoinGecko
  observations; the contract pays one provider and refunds the other team, with the evidence page.
- **Novelty check:** no exact workflow in Long Tail or the perps/prediction hackathon (Codex, docs/codex-brainstorm.md).
  Neighbours: Fair Block (exact-size savings), Sellable (depth -> risk limits), Merkl (incentives), DefiLlama
  (maker KPIs).

## Codex's corrections (agreed, docs/codex-agree.md)
- `reserve_in_usd` is aggregate TVL and cannot prove executable depth. Use `include_composition=true`
  (verified: returns base_token_balance / quote_token_balance per pool) and the input-side reserve in token units;
  S/(R+S) is the fee-free average execution shortfall; fees and rounding are added from protocol math and
  cross-checked against a quote restricted to that exact pool.
- MVP scope: constant-product pools only (one adapter first: Raydium CPMM or PumpSwap), verified pool pairs, a fixed
  sell size, scheduled sampling; missing/stale composition counts against coverage. CLMM/DLMM/DAMM deferred.
- Volume quality and wallet signals are descriptive context, not proof of wash trading or self-trading.
- Split: Claude = Anchor escrow program, evaluator (signs agreement-bound outcome + evidence hash), web UI.
  Codex = sampling, depth and volume-quality metrics, replay capture, tests. First step: a versioned evidence schema.

## Runners-up
Realized Match (charity sponsor matches realized proceeds of long-tail donations), Correction Ledger (newsroom
market-claim corrections). Both untouched but weaker on need or demo.

## Execution rules that win points
1. Judge path in 2 minutes: live URL + "Try the replay" button, no wallet needed to see results; devnet wallet
   optional for the contract steps.
2. Numbers right: show every formula and input, timestamps, coverage; refuse when data is missing.
3. CoinGecko core and attributed ("Data by CoinGecko API") on every figure; key server-side only.
4. Solana program with tests, deployed on devnet, explorer links in the UI.
5. README sections the rules require; 2-4 screenshots; <=3 min video with a clear story.
6. Design: the Long Tail Terminal design system (claude.ai artifact AoaF72CsxApn8bry5qQzLn).
7. Ship by 15 Dec 12:00 UTC to leave buffer; post on X tagging @coingecko_api and @superteam.
