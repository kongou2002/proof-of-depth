# Long Tail competitor survey (12 Dec 2026)

Sources: all 68 repos in `competitor-repos.txt` (metadata, commit counts, release assets, READMEs read through `gh api`), plus about 30 `gh search repos/code` queries (created >= 2026-11-25). Those searches turned up about 67 more Seeker/Android entries and about 40 web entries that were not on the list. Seeker entries found: about 78 of the ~152 submitted, so the true counts are roughly double what is below. Nothing was cloned or run.

Warning about the counts: a large share of entries are keyword-stuffed template output with near-identical names and blurbs ("Native Kotlin + Jetpack Compose ... Seeker Connect ... powered by CoinGecko", for example the seekerpulse, seekershield and seekerguard clones; and kitchen-sink Trading/Analytics "terminals" from dicdoker-rgb, zhouc099, teylerboal-dev, thanhha-it, tran88487-art, LINMONY and others). They inflate the cluster counts but are weak competition. The real threats are the deep repos named in section 3.

## 1. Idea clusters (listed repos + extra search finds)

| Cluster | ~Count | Repos (sample) |
|---|---|---|
| Token due-diligence / sourced-memo agents | 20+ | maruthalabs/coingecko-dd-agent, regeee123/long-tail-scout, inunanba/receipts, achdhaw, melatim80186 (MCP), xdian648-max, singafaris, jeonja12, 9799lune-ux, gangda665-boop/solanascope, seras-ui/tokendetective, plus extras (briantrivo, dandysuper, kunala23, TranHoaiPhu, zainal-abidin, Theophilus20/provenance, ireoluwaadejumobi13) |
| Autonomous scouts / sentinels / signal bots | 12+ | 3074-boop/longtail-radar, profit44/gio (hash-chained record), anabrous1, vanmuse, s4ztz4bnf6, dyqdiandian/tailwatch, damifresh/watch-tower, sera0x/tailwatch (Telegram), elpablo61/tailsurge, dedih09/whale-radar-ai, atlasalpha001/solwatch |
| "Check before you buy" scanners (web + Seeker) | ~35 (26 Seeker) | Web: cabal-check, swapcheck, long-tail-rug-radar, solcheck. Seeker: see section 2 |
| Exit / slippage / sellable size | 15+ | psyto/sellable, neuralmint/tidepool, lopeselio/exit-value, doms99999/can-i-exit, stevef210/taildrop, xgbtxy, zhouc099/tailrisk-desk, dicdoker/sol-clmm-prism, plus Seeker bagcheck, steward, sonde, fair-exit-pocket, haul |
| Rug/liquidity alarms with one-tap exit (Seeker) | 10+ | redwing-381, hzsherlock/exit-alarm, sanjaysargam/exit-guard, ByKite/pocketguard, printernft/tailguard, Mattbusel/bagcheck, sailenceresw/steward, alerta-solana, Inova117/sonde, kibo |
| Launchpad survival / cohort odds | 8+ | bolingzzz, Dmancanjam, sieralabs/baserate, RaYYeR220/sellby, vignesh-chaturvedi/graduates, jekisihabudin launch radar, zhouc099/solpulse-digest, dicdoker ATLAS |
| Tokenized-stock premium / after-hours | 10+ | monday-open, pegwatch, xstock-premium-radar, nurettebayosa/xstock-premium, jonyKim/bamjang, kauqi418, mevlanayalcin/tailproof (basis), plus Seeker angler-pocket, fairmark, crumbs, payday, blip |
| Treasury-company mNAV | 6 | prot-delux/sol-treasury-mnav (after-hours mNAV from tokenized shares), jeffrey-graham/treasurywatch-sol, Basten1209, Mattbusel/breakeven, webinstudio solpulse-desk, monday-open |
| CLMM/DLMM LP planners and backtesters (web) | 15+ | Rachasumanth/lvr-shield, RECTOR-LABS/lpverdict, Divine572/binwise, ztc3660507/rangelens, doanh123491 and LINMONY solana-lp-lab, tranviet28/geckoflow, Kobflish1/tickproof, mennojohan zombie scanner |
| Payments / pay with any token / local fiat | 15 | tailpay, linklock, stableway, bahtroute, sides/dentro, nisab (zakat), sendrpay, solpay-any, clearswap, plus Seeker scanwise, naira-tap, tapguard, gecko-tap, Tapsettle, payday, crumbs |
| Briefings / dashboards / digests | 10+ | elpablo61/tailbrief, seras-ui/solanascope, solana-pulse, long-tail-reality-check, surveyors-map, regime-radar, longtailx, kris-2778 recap, jesterkeri/solbrief (Seeker, one push a day) |
| Narrative rotation | 4+ | achdhaw/solana-narrative-radar, Dmancanjam, zhouc099, Amazing824 |
| Consumer wallet / portfolio / education | 10+ | solpocket, sua-semana, sol-stake-pulse-bot, oshi-scout (anime character from data), paperswap, salary-or-gamble, geckocoach, what-if-simulator |
| Forecasting games | 6 | tailcast, cap-duel, graduates, ghost-wallet, monday-open (Blink calls), tailcast-like devnet agent (brief) |
| Squads/treasury agents, agent price-check | 4 | mevlanayalcin/squadguard, trantai2911/squadsentinel, mekusimeku/meku-sentinel, xgbtxy (x402) |
| Backtesters | 6+ | agnigw/longtail, tailproof, solquant-lab, tailback, soltape-pro, "graveyard" (brief) |

## 2. Seeker/Android entries

Clusters among the ~78 found: scanners 26, exit/rug alarms 10, discovery radars 8, payments 9, tokenized stocks 6, games 5, wallet recap/PnL/permissions 7, perps/prediction markets 3, other 4. The full one-line-per-entry table is in the appendix.

## 3. Strongest-looking entries overall

1. **psyto/sellable** (Trading; Rust, 75 commits, live site, 2 videos). Turns sellable-at-5%-loss into perp margins and LTVs, publishes an on-chain feed for a Percolator matcher, and keeps a public track record (75 calls measured 72 hours later). Most rigorous entry, and it kills the novelty of ExitCheck.
2. **sieralabs/baserate** (Trading; 58 commits). Registry of 732k pools recorded at birth, held-out Brier scores, Wilson CIs, Blinks, USDC-metered API. Serious survivorship-free statistics.
3. **sieralabs/haul** (Seeker; Kotlin, 52 commits, 7 APKs, video). Inbox for incoming tokens. Keeps market mark, pool depth and Jupiter exact-size quote as three separate numbers, locks Sell when no route exists, verifies SGT on-chain through Token-2022, protects SKR, polls with WorkManager.
4. **Magurin/sniff** (Seeker; 249 commits, 9 APKs). Catches any token address that lands on the phone (notification, share sheet, screenshot, selected text, QR) and shows a heads-up verdict built from 18 CoinGecko endpoints. Best "only on a phone" scanner.
5. **Angler-Network/angler-pocket** (Seeker; 158 commits, 12 APKs, E2E tests). After-hours tokenized stocks: move since the close, news, lock-screen and widget, one-tap trade.
6. **redwing-381/long-tail-seeker** ("Exit Alarm", Seeker; 62 commits). CoinGecko WebSocket `OnchainTrade` stream, dev-sell and whale-dump rules, FCM push to a locked phone, incident timeline, Jupiter exit signed through MWA, mainnet. This is Exit Bell, already built.
7. **GTU-Blockchain/tailpay** (Seeker; 126 commits). Pays any Solana Pay request with any token: atomic swap plus exact-USDC payment, splits across 2–3 coins, SKR locked by default.
8. **KaranSinghBisht/no-cap** and **0xCoope/cap-duel** (Seeker). No Cap reads your Telegram call groups on the device and grades every call with CoinGecko prices (very shareable). Cap Duel is already live on the dApp Store, with a demo filmed on a Seeker.

Honourable mentions: profit44/gio (85 commits, video), Wilivms/tailcast (Brier scoring, SGT, .skr), testarossawhite/overnight (measures what "stop watching for 8 hours" cost), lopeselio/exit-value, neuralmint/tidepool, fairmarktrade/fairmark (on the dApp Store, mainnet).

## 4. Gaps and breakthrough candidates

**Our current candidates are crowded:**
- **Exit Bell: drop it.** There are at least 10 Seeker alarm-plus-one-tap-exit apps. redwing-381 matches the concept exactly (WebSocket stream, locked-phone push, Jupiter exit through MWA). ByKite/pocketguard (lock-screen widget, 1-tap USDC exit, 5 APKs, video), hzsherlock/exit-alarm (widget, video), sanjaysargam/exit-guard, tailguard, bagcheck and steward cover the rest.
- **ExitCheck: drop it or fold it into something else.** sellable, tidepool, exit-value, can-i-exit, taildrop, PRISM and tailrisk-desk already exist on the web, and bagcheck, steward and sonde on Seeker. sellable alone outclasses a 3-day build.
- Other brief ideas that are crowded: check-before-you-ape (~35), DD agent (20+), launchpad survival (8+), Seeker watchlist+push+swap, tokenized-stock premium (10+), treasury mNAV (6). "Why did it move?" is moderately crowded (mulaidariawal, cisc13c, zhouc099, blip).

**Underused CoinGecko capabilities:** the WebSocket stream (only about 7 repos reference `stream.coingecko.com`), the wallet PnL and top-traders endpoints, megafilter (about 4), holder-history charts, and the RWA categories beyond xStocks.

**Top 3 breakthrough candidates**

1. **Seeker: LP Guardian for long-tail DLMM/CLMM positions.** I found no Seeker entry that watches *live* liquidity positions. The Trading track has 15+ web planners and backtesters, all used before opening a position. Meme/SOL DLMM farming on Meteora is a real, phone-heavy, long-tail activity. The app would read the user's Meteora DLMM (later Orca) positions from RPC. It would use CoinGecko WebSocket `OnchainOHLCV`/trades to see price leaving the bin range, pool OHLCV and volume to estimate fees earned against IL, and token security and holders for the risky side of the pair. On the phone: an out-of-range or rug-risk push on the lock screen, a widget with the range bar, and one-tap "claim and withdraw" (the server builds an unsigned tx, MWA signs). It passes "only makes sense on a phone", uses CoinGecko deeply, and has real Solana integration. Risk: tx building. Limit scope to Meteora DLMM read plus withdraw.
2. **Counterparty X-ray ("who is selling to you").** Share a token to the app (Seeker share sheet), or call it as an agent tool. It streams `OnchainTrade` and joins each seller with top-traders and wallet-PnL data: are profitable early wallets or the dev exiting into current buyers, and how fast? The output is one sentence with receipts. Adjacent work exists (exit-value "holders ahead of you", cabal-check wallet frequency, trenchr top-trader retention, sniff-long-tail top-trader pings), but none makes realized-PnL flow the product, and almost nobody uses wallet PnL. Fits Seeker or AI Agents.
3. **Seeker: "One Seeker, one vote" jury.** The Seeker Genesis Token is non-transferable and one per device, so it gives sybil-resistant crowd signal that no web app can have. Owners flag long-tail tokens (legit/rug) with an MWA signature. The app shows the crowd's verdict next to CoinGecko data and scores the crowd and each juror against what CoinGecko data shows later (liquidity survival). Graduates (league check) and Tailcast (SGT profile) are scored games, not a shared safety signal. Risk: a judge alone sees an empty crowd. Mitigate by seeding it with your own team's signed calls and a visible track record.

Honourable mention: a camera "markup checker" for crypto ATMs and FX/OTC boards, which nobody has done. It is phone-only, but the long-tail angle is weak (chenh does this for Vietnamese gold).

## Appendix: Seeker/Android entries (c = commits; APK/vid = release assets or links)

**Scanners (scan/share/paste, then verdict):**
- metopq/seeker-lens: camera QR scan to verdict; 2c, APK, YT short, WorkManager
- akuraposo/geiger-seeker: QR/deep-link risk scan; 5c, APK; SGT, SKR
- bchuazw/tailcheck: share-sheet check, then keeps watching; 39c, 4 APKs, video; widget, WorkManager
- corruptors/tailcheck-seeker: paste-to-score 0–100; 54c, 80MB, no APK release
- cbx100/seeker-token-scout: QR scan, report recorded on devnet; 6c, no APK
- Hanseunggi1971/scansafe: camera scan; 11c, 3 APKs
- gemarizkyu/solana-seeker-scan: camera scan; 1c
- hasnaints73-png/seekerscan: QR+NFC scanner, WorkManager alerts; 4c, APK (template-like)
- ztc3660507/scanguard-seeker: QR scan, push; 32c, 24 APKs
- muhammadkashan00/pocketscout: QR scan plus price push; 8c, APK, mp4
- Nughair/sift: scan, then Jupiter buy; 8c, 3 APKs, mp4; SGT badge, SKR pay, widget
- OxToF/preflight: share a post, get a verdict, buy in 1 tap; 30c, 12 APKs; Telegram bot too
- Magurin/sniff: catches addresses from notifications, share sheet, screenshots; 249c, 9 APKs; widget, WorkManager (strong)
- thejamesnick/sniff-long-tail: memecoin checks plus top-trader buy pings via WebSocket; 3c, APK
- gifarz/intercept-seeker: share-sheet triage HUD; 6c, APK
- Otniel959/seekershield-solana-mobile: QR, NFC pay, widget; 2c (template-like)
- z121245017-ai/seekershield: QR guard; 5c, APK, mp4 (template-like)
- jeffrey-graham/seekerguard-android: QR shield, xStocks pulse, SKR verify, widget; 12c, APK, mp4 (template-like)
- khanglvm/seeker-pulse: QR/Solana Pay risk plus MWA swap; 8c, APK, video
- jesseforex42-a11y/seekerpulse: risk radar; 7c, APK; SGT (template-like)
- Sealkeeper/seekerpulse-android: risk radar; 4c, APK (template-like)
- ngominhtam1998/seekerpulse: radar, QR, NFC POS, widget; 2c, APK, video (template-like)
- waleedbutt085/hatch-longtail: pre-trade brief plus signed decision; 3c, 2 APKs
- kirrumbaua/trenchr: camera/screenshot to chart, top-trader retention, alerts, swap; 24c, 2 APKs; widget, SGT
- CraftCamp1/seeker-longtail-radar: anomaly radar, QR scanner; 4c, APK
- dinhhungnoracom/pocket-sense: token lens, bill split, rug pulse; 17c, APK, YT
- RaYYeR220/sellby: share a new token, see how long the 100 most similar tokens lasted (WebSocket + FCM); 55c, 2 APKs, widget
- PRAVIN-952006/ruglens-seeker: uses WebSocket; 4.6MB, no description (unread)

**Exit/rug alarms:**
- redwing-381/long-tail-seeker ("Exit Alarm"): WebSocket OnchainTrade, dev-sell/whale rules, FCM push to locked phone, Jupiter exit; 62c, no APK release yet
- hzsherlock/exit-alarm: wallet-wide rug score, Cloudflare cron, 1-tap USDC exit; 14c, APK, video; Kotlin widget, SGT
- sanjaysargam/exit-guard (RugRadar): wallet triage, push, one-tap exit; 13c, APK built; FCM, SGT
- ByKite/pocketguard-seeker: pool-drain/whale-sell alerts, 1-tap Jupiter USDC exit; 8c, 5 APKs, video; lock-screen widget, SGT, SKR monitoring
- printernft/tailguard: guard holdings, phone buzzes on liquidity pull; 14c, 9 APKs
- Mattbusel/bagcheck: exit verdict, real wallet value, exit alerts, signed answers; 1c
- sailenceresw/steward: exit cost, sell in tranches, reminders to sign; 473c, 8 APKs
- luisrobat36-dotcom/alerta-solana: price/liquidity/volume alerts; 2c
- Inova117/sonde-seeker: exit-value check, Token-2022 sentinel; 29c, APK
- uiriamuzu/fair-exit-pocket: real dump value plus sealed-bid exit auction; 7c, 5 APKs

**Discovery / terminals:**
- ava-works/tailscope: discover feed, dust scan, alerts; 11c, APK, mp4
- briantrivo/seekerradar-solana-mobile: breakout score, signed receipt; 5c, APK
- Bluechip-Labs/seeker-trending (SolSeeker): trending plus Jupiter swap; 17c, 8 APKs
- nurettebayosa/flick: swipe trending tokens; 4c, 2 APKs, mp4
- doms99999/longtail-radar: RWA plus small-token terminal, Jupiter; 12c
- XYZyrAI/seekertail-mobile: radar; 1c, APK
- bambini-tech/dido-mobile: multi-chain terminal; 83c, 2 APKs; widget
- dedih09/whale-radar-ai: whale tracker; 5c

**Payments:**
- GTU-Blockchain/tailpay: any token to exact USDC, atomic; 126c; SKR lock
- GGGODLIN/linklock: intercepts `solana:` links, offline rate lock; 11c, APK, video
- DmitriyTopka/scanwise: real value check before paying a Solana Pay QR; 10c, 3 APKs, video
- 91xingod/tapguard-seeker: Solana Pay shield; 10c, APK, mp4
- ronaldobp223/gecko-tap: QR/NFC shield; 5c
- G-ojies/naira-tap: merchant sets price in naira, customer pays in any token; 10c, APK
- connex123/Tapsettle-seeker: WebSocket user; unread
- tomcode1000/payday: client pays, 90% USDC and 10% stock token; 65c, mainnet tx
- Fianko-codes/crumbs: round-ups into the company you just paid; 19c, APK

**Tokenized stocks:**
- Angler-Network/angler-pocket: after-hours moves, news, 1-tap trade; 158c, 12 APKs; lock screen, widget
- fairmarktrade/fairmark: best-mint execution; 92c, APK, dApp Store; widget, SGT
- wanesurf/blip: news priced-in check plus entry/stop; 9c, APK; FCM
- lunko-app/lunko: encrypted chat plus stocks; 96c, 3 APKs

**Games / social:**
- Wilivms/tailcast: daily higher/lower calls, Brier score, signed memo; 14c, 2 APKs, video; SGT, .skr
- 0xCoope/cap-duel: guess the bigger market cap; 30c, on dApp Store, video
- vignesh-chaturvedi/graduates: survive-or-rug calls on launchpad graduates, devnet ledger; 25c, push, Seeker league
- openai-lover/ghost-wallet-seeker: two paper rules race; 9c, APK, 2 videos
- KaranSinghBisht/no-cap: grades Telegram call channels; 32c, 4 APKs, video

**Wallet / other:**
- sieralabs/haul: inbound token inbox, SGT guard, rent reclaim; 52c, 7 APKs, video
- allibaba112/openguard-hands-off: dollar value others can freeze or take, revoke approvals; 14c, 7 APKs, mp4; WorkManager
- NetrovertHQ/netro-pocket: wallet PnL; 19c, 10 APKs
- dafox22/purrfolio-recap: year-on-Solana story; 131c, work in progress
- musknguyen-dev/kibo-seeker: 3D pet, NFC pay, camera scan, widget, WorkManager; 3c, APK
- rajarendahann/paycycle: freelancer income buckets; 15c, 6 APKs
- usezigs/zigs-seeker-submission: private neobank, 2-of-3 approvals; 10c, APKs, video
- seekdaseek/acervus: capped-price DCA signed once in Seed Vault; 50c, 6 APKs
- testarossawhite/overnight: how safe it is to stop watching a coin overnight; 24c, APK; widget, WorkManager
- duongnq2798/chenh: camera on gold-shop price boards vs world gold, signed on Solana; 60c, 3 APKs
- boowenchen/poolhandover-seeker: pool migration verification; 2c, APK, mp4; widget
- Charchitkumawat04/tradefolio.fi: rule triggers plus paper trading; 306c, APK
- plainapitools/liq-alarm: Jupiter Perps liquidation alarm, 1-tap close; 17c, 4 APKs, video
- JackelRoot404/iris-hackathon: perps what-if, read-only; 10c, APK
- Darius123/crada-mobile: prediction-market terminal; 20c, 5 APKs, dApp Store
- Anshv784/blackout-native: Godot battle royale, work in progress (likely not CoinGecko)
- jesterkeri/solbrief: one push a day; 1c, no README
