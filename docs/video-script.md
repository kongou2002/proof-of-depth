# Proof of Depth demo script

**Target runtime 2:46.** Record the real app at 1920×1080 with a visible cursor. Keep one lower caption on screen per beat. Use the same top-left chapter chip and progress bar throughout, and introduce a top-right receipt only when its evidence is visible. Use the terminal palette and a quiet continuous instrumental bed. Keep title and closing cards on a dark ground with a single yellow phrase. No voice is needed to explain the method.

Start with the decision and use the data source and recount to show how it was reached. Label the five-slot footage **historical replay** and the three-hour escrow footage **devnet settlement**. This distinguishes the historical PASS/FAIL examples from the separate funded agreements. The replay compares fixed token amounts that started near $1,000, with a declared fee assumption. The numbers below come from the published five-slot reports. Film the actual terminal output.

| t_start | Step | Screen action | Caption | Receipt |
|---|---|---|---|---|
| 0:00 | Title | Black card. Highlight “depth” in yellow. | Pay for depth. | |
| 0:04 | 1/7 · The decision | Open Overview on the replay pair. Point to outcomes. | Similar volume. Two different results. | **TA fails · TOWN passes** / five-slot CoinGecko replay |
| 0:11 | 1/7 · The decision | Pan to both volume values. Keep the pair names visible. | Token teams need a better test of liquidity than volume. | **$4.54M · $4.40M** / TA then TOWN · 24h pool volume |
| 0:18 | 2/7 · The rule | Frame the chart and trace the common 500 bps ceiling. | Both fixed sales started near one thousand dollars. | **500 bps** / agreed limit · 5% modeled shortfall |
| 0:25 | 2/7 · The rule | Highlight TA's marks above the line and TOWN's below it. | TA missed every valid sample. TOWN passed all four. | **563–579 vs 440–441 bps** / TA vs TOWN · valid replay samples |
| 0:33 | 2/7 · The rule | Point at a stale mark, then at the coverage count. | Four of five slots counted for each pool. | **80% coverage** / meets the minimum · one stale slot each |
| 0:40 | 3/7 · The source | Open a retained raw pool capture. Highlight endpoint, request time and balances. | CoinGecko supplies each pool’s token balances. | **60 seconds per slot** / pool composition · Pro API |
| 0:47 | 3/7 · The source | Highlight fixed input and fee fields on the evidence page. | We estimate shortfall with a fixed one-percent output haircut. | **1 − (1 − f) × R/(R + S)** / fixed fee assumption · no swap executed |
| 0:55 | 4/7 · The recount | Cut to terminal. Run the command below and stop at the first result. | The recount recalculates every sample from the raw tape. | **4 of 4 passed** / TOWN replay · one stale slot |
| 1:04 | 4/7 · The recount | Let both hash rows and `match` stay visible. | The recomputed report matches the published SHA-256. | **Hash matches** / locally recomputed vs published bytes |
| 1:13 | 5/7 · The escrow | Open Escrows on its two seeded rows. Show the funding signature or recorded vault footage. | These separate three-hour agreements commit to their terms on devnet. | **250 test USDC each** / recorded escrow funding |
| 1:22 | 5/7 · The escrow | Show the TOWN terms hash and named evaluator. | A named evaluator reports the result after the window closes. | **Terms committed** / SHA-256 stored on the escrow |
| 1:31 | 6/7 · The settlement | Refresh Escrows and show outcomes and transfer directions, with explorer links. | The escrow pays on pass and refunds otherwise. | **Released · refunded** / use only if both final outcomes show it |
| 1:40 | 6/7 · The settlement | Open a confirmed Solana devnet settlement transaction and show the transfer. | This devnet transaction settled the escrow once. | **Finalized on devnet** / actual transaction signature and slot |
| 1:51 | 6/7 · The settlement | Return to that escrow’s evidence panel and click Verify. | The browser checks both hashes against the devnet escrow. | **Terms match · evidence matches** / only after both checks pass |
| 2:02 | 6/7 · The settlement | Hold on the verified result and evaluator field. | Solana enforces payment. The named evaluator attests the measurement. | **Evaluator attestation** / recipient and timing enforced on devnet |
| 2:12 | 7/7 · Your pool | Open New agreement. Pick a supported pool and preview size, cap and window. | Set a pool, sell size, limit and window. | **PumpSwap** / fixed-size sale model |
| 2:21 | 7/7 · Your pool | Point to the test faucet and custom-flow notice. | Try custom funding with test funds on devnet. | **1,000 test USDC** / faucet amount · devnet SOL needed |
| 2:30 | 7/7 · Your pool | Show the custom-flow notice or return to the two demo escrows. | Scheduled evaluation covers the two featured agreements. | |
| 2:37 | End | Mark, wordmark, claim, deployed URL and attribution. Fade to black at 2:46. | Pay for depth, not volume. | **kongou2002.github.io/proof-of-depth** / Data by CoinGecko API · Solana devnet |

## Recording gates

- Terminal command from the repo root: `pnpm --filter @longtail/measure run recount town-demo`. The recount recalculates each observation and outcome. It retains the report’s separately collected descriptive context as a hash input. Keep the SHA rows at least 72 characters wide.
- Confirm the final capture, publish, settlement and deployed UI before filming Step 6. If a final outcome differs from the five-slot replay, show the actual outcome and edit the receipt. If only funded state is available, say “The funded escrow is awaiting its evaluator” and show the explorer funding transaction. Omit finality and evidence-match receipts in that cut.
- Never put an API key or request header on screen. Use the checked-in raw row instead of a live API response. Verify that the ending URL resolves to the intended deployed build.
