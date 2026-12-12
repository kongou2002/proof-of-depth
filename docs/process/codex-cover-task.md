New candidate to red-team (user constraints: devnet only for anything on-chain, no physical phone confirmed, so a web
app is fine). GitHub searches for insurance / hedge / options / cover / underwrite / put / parametric among Long Tail
entries returned nothing, and docs/competitor-survey.md has no such cluster. The user's UI references are an
"Onchain options trading screen" (choose asset, confirm trade, trade details, vaults, vault detail, create vault,
my vault, tournament, wallet) and a dense trading terminal.

"Rug Cover" (Trading & Financial Markets track): crash protection for Solana long-tail tokens.
- Buyer picks a token (mint) and buys cover: pay premium P (devnet USDC) for payout N if the token's price falls
  below a barrier (e.g. -50%) at any CoinGecko observation within the window (24h / 7d).
- Pricing engine calibrated on CoinGecko onchain data: pool OHLCV (realized vol, jump frequency), liquidity,
  age, top-holder concentration, recent trades; empirical crash base rates from a cohort of comparable Solana pools.
  Quote shows the breakdown (probability of hit, expected loss, loading, capital charge).
- Underwriters deposit devnet USDC into vaults with risk limits (max exposure per token, per cohort); vault pages show
  open interest, utilization, premium income, worst-case loss.
- Settlement: keeper posts CoinGecko observations on-chain (signed, with source receipt); program pays out when the
  barrier is crossed or expires the policy. Disputes window / staleness rules.
- Proof of rigor: walk-forward backtest — quoted hit probabilities vs realized crash rates on held-out pools
  (calibration chart, Brier score), vault PnL under historical replay.
- Tournament: paper competition among underwriters/hedgers (optional).

Do (under ~800 words, to docs/codex-cover.md, edit nothing else):
1. Novelty: search GitHub (gh, created >= 2026-11-25) and the Superteam perps/prediction hackathon for crash/rug
   insurance, barrier/binary options, hedging on long-tail Solana tokens; list overlaps; note real products outside.
2. Is the product sound? Adverse selection (insiders buy cover before rugging), oracle manipulation of thin pools,
   barrier observation frequency, capital adequacy. Propose concrete guardrails that a judge would respect.
3. Feasibility in ~3 days (Anchor program on devnet + keeper + pricing/backtest + web UI): the minimal cut, the
   riskiest parts, and the 3-minute demo story.
4. Verdict vs the LP Guardian option (docs/codex-lp.md) given devnet-only.
