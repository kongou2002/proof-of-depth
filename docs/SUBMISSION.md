# Submission kit: Proof of Depth (Long Tail · CoinGecko API x Superteam)

- **Track:** Trading & Financial Markets
- **Live app:** https://kongou2002.github.io/proof-of-depth/
- **Repo:** https://github.com/kongou2002/proof-of-depth
- **Program (devnet):** 4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr
- **Mainnet (after submission, 2026-12-13):** release prepared and reviewed (docs/mainnet-review.md,
  docs/mainnet-runbook.md), **not deployed**. It goes live only when the owner funds and signs the deploy. Everything
  submitted above was on devnet.

## One-liner

Liquidity SLAs for long-tail Solana tokens: a team escrows a market maker's fee on Solana, CoinGecko onchain pool data
measures whether a ~$1,000 sale stayed within the agreed price impact, and the escrow pays or refunds on the evidence.

## Short description (Earn form)

Token teams pay liquidity providers for "support", then judge it by TVL and volume, which are easy to game and say
nothing about whether a holder can actually sell. Proof of Depth writes the real question into a contract: pool, sell
size, impact ceiling, coverage and window are hashed into a Solana escrow that holds the provider's fee. Every 60 s the
pool's live token balances from CoinGecko's onchain API (`include_composition=true`) model the shortfall of the agreed
sale; missing data counts against the provider. After the window the evaluator posts the outcome plus the SHA-256 of the
full evidence report on chain: PASS pays the provider, FAIL or INCONCLUSIVE refunds the team, once. Anyone can verify the
hashes in the browser. Demo: TA/SOL and TOWN/SOL had similar TVL and volume, yet in the replay one held a $1,000 sale
under 500 bps and the other did not. On devnet four escrows settled: a deep UOF/SOL pool passed 15/15 samples and its
provider was paid; TOWN held only 56.5% of a three-hour window and TA 0%, so both refunded; a capture with inconsistent
pool data was settled INCONCLUSIVE and refunded.

## Video

Final cut 1:58.8 (video/out/final-voice.mp4, script docs/video-script.md), recorded on the live site and uploaded
natively to the X post.

## X post (tag required accounts)

> Token teams pay market makers for "volume". Proof of Depth pays for depth: a Solana escrow pays only if a ~$1k sale stays under the modeled shortfall limit in enough samples, using @coingecko_api data.
>
> Devnet: 1 paid, 3 refunded.
>
> #LongTail @superteam
> kongou2002.github.io/proof-of-depth

## Before submitting

- [x] All devnet escrows settled; settlement tx links visible in Escrows and README
- [x] Video recorded (1:58.8) on the live site, reviewed with Codex
- [ ] X post published, link in the form
- [ ] Earn form: project name, one-liner, track, live URL, repo, video, X link, payout wallet

## Earn form answers (Long Tail: Trading & Financial Markets)

Listing: https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data
Video must be on YouTube, Loom or X → the demo is uploaded natively in the X post (≤ 2:20 for a standard X account),
and the same post is the Tweet Link.

- **Link to your submission:** https://kongou2002.github.io/proof-of-depth/
- **Tweet link:** (X post URL)
- **Public GitHub repository:** https://github.com/kongou2002/proof-of-depth
- **Demo video:** (same X post URL)
- **Project name and one-line pitch:** Proof of Depth: liquidity SLAs for long-tail Solana tokens. A team escrows a
  market maker's fee on Solana, and CoinGecko onchain pool data decides whether a fixed ~$1k sale stayed under the agreed
  price impact; PASS pays the provider, FAIL refunds the team. Four devnet escrows settled: 1 paid, 3 refunded.
- **What role does CoinGecko API play?** It is the measurement. Every 60 s the Pro onchain endpoint
  `/onchain/networks/solana/pools/{pool}?include_composition=true` gives each pool's token balances; we model the
  shortfall of the agreed sale, 1 − (1 − f)·R/(R + S), and missing or stale samples count against the provider. Token
  info supplies decimals; OHLCV, trades and holder info are shown as descriptive context only. Every raw response is kept,
  a `recount` CLI re-derives every sample and the evidence SHA-256, and the browser re-checks the hashes. "Data by
  CoinGecko API" is shown wherever the data appears.
- **How does your project use Solana?** A native pinocchio program on devnet (4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr)
  holds the fee in a program-owned SPL vault, stores the terms hash, lets only the named evaluator settle once after the
  window (pay on PASS, refund on FAIL/INCONCLUSIVE, evidence hash recorded on chain), lets anyone refund after the
  deadline, and mints test USDC from its own faucet. The web app reads escrows from devnet and lets a wallet fund a new one.
  LiteSVM tests cover pay, refund, expiry, bad terms and the faucet.
- **Team members' X handles:** @Kongou68875600
- **Feedback on building with CoinGecko API:** `include_composition=true` is what made a depth SLA possible: per-token
  pool balances from one call. Two wishes: the venue fee (`pool_fee_percentage`) is null for PumpSwap pools, so we had to
  declare a fixed fee haircut; and a block/slot reference on pool responses would let evaluators prove exactly which
  state a sample saw.
- **Anything else:** Track lens "are the numbers right?": docs/methodology.md has the formula, rules and limits; the
  raw CoinGecko tapes are in data/replay; `pnpm --filter @longtail/measure run recount town-demo` recomputes the
  published hash. Devnet only, test USDC, no real funds.

- **Payout wallet (Earn profile):** 2W5AEN4v5kzhVThs3r7JCSEA3Q8MBS73beGcTDVDeoPX
