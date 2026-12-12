# Proof of Depth demo script

**Target runtime 2:12, maximum 2:15.** Record the real app at 1920×1080 with a visible cursor. Keep one lower caption on screen per beat. Use the same top-left chapter chip and progress bar throughout, and introduce a top-right receipt only when its evidence is visible. Use the terminal palette and a quiet continuous instrumental bed. Keep title and closing cards on a dark ground with a single yellow phrase.

Pin the first two chapters to the five-slot **historical replay**. The fixed token amounts started near $1,000 and use a declared fee assumption. Film the actual terminal output, then label the three separate measurements and payments **devnet settlement**.

| t_start | Step | Screen action | Caption | Receipt |
|---|---|---|---|---|
| 0:00 | Title | Black card. Highlight “depth” in yellow. | Pay for depth. | |
| 0:04 | 1/7 · The decision | Open Overview on the replay pair. Point to outcomes. | Similar volume. Two different results. | **TA fails · TOWN passes** / five-slot CoinGecko replay |
| 0:11 | 1/7 · The decision | Pan to both volume values. Keep the pair names visible. | Token teams need a better test of liquidity than volume. | **$4.54M · $4.40M** / TA then TOWN · 24h pool volume |
| 0:18 | 2/7 · The rule | Frame the chart and trace the common 500 bps ceiling. | Both fixed sales started near one thousand dollars. | **500 bps** / agreed limit · 5% modeled shortfall |
| 0:25 | 2/7 · The rule | Highlight TA's marks above the line and TOWN's below it. | TA failed four samples. TOWN passed four. | **563–579 vs 440–441 bps** / TA vs TOWN · valid replay samples |
| 0:33 | 2/7 · The rule | Point at a stale mark, then at the coverage count. | Four of five slots counted for each pool. | **80% coverage** / meets the minimum · one stale slot each |
| 0:40 | 3/7 · The source | Open a retained raw pool capture. Highlight endpoint, request time and balances. | CoinGecko supplies each pool’s token balances. | **60 seconds per slot** / pool composition · Pro API |
| 0:47 | 3/7 · The source | Highlight fixed input and fee fields on the evidence page. | We estimate shortfall with a fixed one-percent output haircut. | **1 − (1 − f) × R/(R + S)** / fixed fee assumption · no swap executed |
| 0:55 | 4/7 · The recount | Cut to terminal. Run the command below and stop at the first result. | The recount recalculates every sample from the raw tape. | **4 of 4 passed** / TOWN replay · one stale slot |
| 1:04 | 4/7 · The recount | Let both hash rows and `match` stay visible. | The recomputed report matches the published SHA-256. | **Hash matches** / locally recomputed vs published bytes |
| 1:11 | 5/7 · The escrow | Open Escrows. Highlight TA, TOWN and UOF. Keep the aborted BEAT diagnostic out of the featured comparison. | Three devnet escrows commit to their measurement terms. | **3 agreements** / two three-hour windows · one fifteen-minute window |
| 1:18 | 6/7 · The settlement | Open TOWN’s three-hour evidence. Show the chart and passing count. | TOWN passed 56.5% of valid samples over three hours. | **100/177 passed** / TOWN · 80% required |
| 1:26 | 6/7 · The settlement | Show TA and TOWN as REFUNDED. Frame the escrow states. | Both three-hour escrows refunded the issuers. | **TA refunded · TOWN refunded** / TA 0/178 · TOWN 100/177 |
| 1:33 | 6/7 · The settlement | Open the final UOF fifteen-minute evidence and show valid samples and escrow state. | UOF passed its fifteen-minute window. Its provider was paid. | **15/15 passed · released** / UOF · 118 bps every slot · 100% coverage |
| 1:41 | 6/7 · The settlement | Open the UOF settlement transaction in Explorer. Show success and provider transfer. | This finalized devnet transaction released the test funds. | **Finalized on devnet** / verified UOF settlement signature and slot |
| 1:50 | 6/7 · The settlement | Return to the UOF evidence panel, click Verify, and hold both matches. | The browser matches both hashes against the UOF escrow. | **Terms match · evidence matches** / show only after both checks pass |
| 2:00 | 7/7 · Your pool | Show the supported pool form and custom-funding notice in one shot. | Preview the terms and try custom funding on devnet. | **PumpSwap** / fixed-size sale model · test funds |
| 2:06 | End | Mark, wordmark, claim, deployed URL and attribution. Fade to black at 2:12. | Pay for depth, not volume. | **kongou2002.github.io/proof-of-depth** / Data by CoinGecko API · Solana devnet |

## Recording gates

- Terminal command from the repo root: `pnpm --filter @longtail/measure run recount town-demo`. The recount recalculates each observation and outcome. It retains the report’s separately collected descriptive context as a hash input. Keep the SHA rows at least 72 characters wide.
- Show the TA and TOWN refunds as observed. The completed UOF measurement passed all 15 slots at 118 bps. Use the UOF captions at 1:33, 1:41 and 1:50 only after final publication, the verified UOF release, transaction finality and matching browser hashes. If UOF settles differently, use the actual outcome and transfer direction. If it is still funded, say “The UOF escrow is still funded” and omit the release and evidence-match beats.
- Never put an API key or request header on screen. Use the checked-in raw row instead of a live API response. Verify that the ending URL resolves to the intended deployed build.
