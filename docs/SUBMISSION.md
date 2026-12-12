# Submission kit: Proof of Depth (Long Tail · CoinGecko API x Superteam)

- **Track:** Trading & Financial Markets
- **Live app:** https://kongou2002.github.io/proof-of-depth/
- **Repo:** https://github.com/kongou2002/proof-of-depth
- **Program (devnet):** 4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr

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
hashes in the browser. Demo: TA/SOL and TOWN/SOL had similar TVL and volume, yet one held a $1,000 sale under 500 bps and
the other did not.

## Video script (≤ 3:00)

| Time | Screen | Say |
|---|---|---|
| 0:00–0:20 | Overview hero | "Long-tail token teams pay market makers to support their pool, and check the work with TVL and volume. Those are easy to fake, and they don't answer the holder's question: can I sell a thousand dollars without wrecking the price?" |
| 0:20–0:55 | Two charts side by side | "These two SOL pools look the same on TVL and 24-hour volume. Proof of Depth samples each pool's live token balances from the CoinGecko onchain API every minute and models selling the same ~$1,000. TOWN stays under the 500 bps ceiling. TA doesn't. A TVL deal pays both; this one pays only the provider who delivered depth." |
| 0:55–1:20 | Formula line, missing marks, Raw evidence JSON | "The math is public: shortfall is one minus (1 − fee) × R over R plus S on the constant-product pool. Missing or stale samples break the line and count against the provider. Every raw CoinGecko response is kept, so anyone can recompute it." |
| 1:20–1:55 | Escrows tab → escrow → explorer | "The deal itself lives on Solana devnet. The team escrows the fee in a program-owned vault; the escrow stores the hash of the terms. After the window, the named evaluator settles once with the outcome and the hash of the evidence. Here TOWN's provider was paid, and TA's fee went back to the team. Settlement tx on the explorer." |
| 1:55–2:15 | Verify in your browser | "Verify recomputes both hashes in your browser and matches them against the account on chain." |
| 2:15–2:45 | New agreement: faucet, pool preview, fund | "Any team can set one up: grab test USDC from the program's faucet, paste a PumpSwap pool, set size, ceiling and window, fund. If the evaluator never settles, anyone can refund the team after the deadline." |
| 2:45–3:00 | Overview, attribution | "Proof of Depth: pay for depth, not volume. Data by CoinGecko API, settled on Solana." |

## X post (tag required accounts)

> Long-tail tokens pay market makers for "volume". We built Proof of Depth: a Solana escrow that pays only if a ~$1k
> sale stayed under the agreed price impact, measured every minute from @coingecko_api onchain pool data. Two pools,
> same TVL and volume: one passed, one refunded. Built for @superteam #LongTail
> https://kongou2002.github.io/proof-of-depth/

## Before submitting

- [ ] Both 180m escrows settled on devnet; settlement tx links visible in Escrows
- [ ] README screenshot refreshed after settlement
- [ ] Video recorded (≤ 3 min) and uploaded (YouTube unlisted or Loom), link added here and to README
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
  price impact; PASS pays the provider, FAIL refunds the team.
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
