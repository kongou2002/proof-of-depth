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
