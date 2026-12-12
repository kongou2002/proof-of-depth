# Long Tail submission recommendation

**Pick Seeker with Exit Bell.** Get a lock-screen alert when liquidity for a Solana token you hold drops below your threshold, then open a fresh sell quote and approve it in your mobile wallet. The target user is a Seeker owner holding thinly traded tokens who cannot watch pool dashboards all day. The draft watchlist and one-tap swap could sit in any trading app. A background alert that opens the exact liquidity event and carries through to a native wallet approval gives the phone a specific job.

Seeker has roughly 5 prizes for 152 entries versus 5 for 399 in Trading. Those figures describe field size. The practical advantage depends on shipping a tested APK and a complete lock-screen-to-wallet demo by 15 Dec at 23:59 UTC. Spend the first half-day proving both Android signing and background delivery.

**Runner-up is Trading with ExitCheck.** Show how the same token’s quoted round-trip loss changes across three order sizes, alongside its CoinGecko pool liquidity and recent trades. Jupiter mainnet quotes supply real route evidence without requiring a wallet or any execution. Label the two legs as sequential estimates, include fees where available, and mark unavailable routes explicitly. This is easier to finish and more defensible than deriving “safe size” from TVL. The larger field and the prevalence of quote tools make the demo less distinctive. If the Android gate fails on day one, switch to this project and submit it alone.

## Exit Bell product

| Screen | What the user does |
|---|---|
| Watch | Connect via Mobile Wallet Adapter (MWA), select an eligible token from wallet holdings, and set a liquidity floor in dollars. Use one monitored token per device for the MVP. |
| Alert detail | Tap an Android notification to see the recorded before/after liquidity, timestamps, and which tracked pools account for the change. Show links to the Solana pools and a “Preview sell” button. |
| Sell review and receipt | Choose a token amount, see an expiring USDC quote, expected and minimum received, and fees shown by the route. Approve in the wallet, then see confirmation and the Solana transaction link. |

**Three-minute demo.** At 0:00, connect a funded demo wallet, pick a held token, explain the threshold, and lock the phone. At 0:40, run a clearly labeled replay of timestamped, genuine CoinGecko snapshots through the production evaluator and push path. Tap the resulting lock-screen alert and show which tracked pools changed. At 1:40, refresh a **live** quote for a tiny sale of that same mint, approve via MWA, and show the confirmed transaction and updated balance. At 2:40, show the judge where to install the APK and run the replay. Pick and fund the demo mint early, capture the replay payloads with provenance, and verify that the mint still has a live route before filming.

### Data and transaction contracts

All CoinGecko requests are GETs on `https://pro-api.coingecko.com/api/v3` with the server-side `x-cg-pro-api-key`.

| Exact path | Use |
|---|---|
| `/onchain/networks/solana/tokens/{mint}/pools` | Discover and label up to three tracked pools for the mint. Freeze that set per alert rule so rank changes cannot manufacture crossings. |
| `/onchain/networks/solana/pools/multi/{addresses}` | Poll the comma-separated pool addresses and sum their `reserve_in_usd`. Preserve per-pool values and collection times for the alert receipt. |

CoinGecko’s onchain pool index and normalized reserves drive discovery and every trigger. An aggregate token-price feed cannot show which venue lost liquidity. Label the sum “tracked pool liquidity” and make clear that USD reserve changes can reflect repricing as well as withdrawals. Require two fresh readings below the floor after an above-floor reading. Suppress alerts if any tracked pool is missing or stale, and dedupe by crossing. Reset after recovery above the floor. [Token pools](https://docs.coingecko.com/reference/top-pools-contract-address) · [Batch pool data](https://docs.coingecko.com/reference/pools-addresses)

Solana RPC reads the connected wallet’s token balances and confirms the final transaction. The server obtains a Jupiter `GET /swap/v2/order` with the wallet as taker. MWA signs the returned transaction, then the server sends it to `POST /swap/v2/execute`. Only a fresh quote reviewed by the user leads to signing. Recheck balance and refresh expired quotes before approval. Show an explicit route-unavailable state and stop there. The wallet and trade turn the alert into a user-controlled response. [Jupiter Swap API](https://developers.jup.ag/docs/swap) · [Mobile Wallet Adapter](https://github.com/solana-mobile/mobile-wallet-adapter)

**Riskiest part.** A cleanly installed APK must receive a notification from the background, restore the event after a cold launch, and complete MWA approval and confirmation. Prove this on physical hardware with a compatible wallet and a tiny mainnet trade. The next risk is thin tokens losing their routes. Rehearse with a pre-funded mint and allow judges to inspect alerts and quotes without spending funds.

## Architecture and ownership

Use one pnpm workspace with `apps/android` scaffolded via `npx solana-mobile@latest create`, `apps/server` for typed HTTP routes and a polling loop, and `packages/core` for schemas, integer amount handling, alert rules and theme tokens. Keep native UI and MWA in Android. Keep CoinGecko/Jupiter credentials, Expo push credentials, and provider adapters server-side. Use keyless `https://api.geckoterminal.com/api/v2` for supported dev calls, schema-check both providers, and verify live Analyst responses before submission.

Run a paid Render Node service with SQLite on an attached persistent disk. Serve the install page and API from the same host. Poll shared pools once per minute, batch by provider limits, cache discovery for 10 minutes, coalesce identical requests, enforce a plan-configured upstream budget and per-device quotas, and back off on 429s. Stale observations can display with timestamps but cannot trigger alerts. Store rules, snapshots and delivery state durably. Use Expo Notifications with FCM and opaque event IDs for cold-open deep links. Host the signed APK in a public GitHub Release. [Render disks](https://render.com/docs/disks) · [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/)

| Day | Builder | Claude | Codex |
|---|---|---|---|
| 12 Dec | Provision wallet, Android signing and FCM. Decide at the half-day gate. | Scaffold APK and prove MWA approval on device. | Deploy API skeleton, validate provider payloads, and send a push that opens a cold app. |
| 13 Dec | Capture genuine snapshots and rehearse the core flow. | Build native screens, deep link, quote review and receipt. | Implement pooled polling, threshold state, durable dedupe, push and replay. |
| 14 Dec | Run clean-device install, fund demo wallet and record ≤3 minutes. | Fix Android lifecycle and permission states, then freeze release APK. | Verify stale/missing pools and quote failures. Publish install page, README and release checks. |
| 15 Dec | Leave time for a fresh judge-path walkthrough and submit before 23:59 UTC. | Fix release-blocking Android issues. | Verify public links, attribution and deployment. |

README starts with a two-minute path to the APK, hosted service and one-tap labeled replay, plus wallet and funding requirements for the live trade. Include Node 20/pnpm and Android setup, `.env.example`, 2–4 screenshots, and the required CoinGecko and Solana sections. Put “Data by CoinGecko API” beside the liquidity evidence.

## UI

Keep the terminal’s dark surfaces and tabular numbers. On a phone, lead with one sentence, one liquidity change and one action. Put compact pool evidence behind an expansion. Skip ticker tape and heatmaps. Pair color with words and directional icons.

- Canvas `#0D1015`, surface `#171C25`, border `#343E50`, text `#F4F6FA`, muted `#AAB4C4`.
- Primary `#F6CE57` with dark text, focus `#80ADFF`, risk `#FF928C`, confirmation `#63DBA9`.
- Android system sans, 14/20 supporting, 16/24 body, 20/28 headings, 32/40 key figures with tabular numerals. Spacing 4/8/12/16/24/32 dp, radii 8/12/16 dp, minimum 48 dp tap targets.
