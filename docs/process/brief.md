# Long Tail hackathon (Superteam x CoinGecko API, Solana) — brief

Deadline: 15 Dec 2026 23:59 UTC (today is 12 Dec). Results 22 Dec. Goal: 5 projects, one per track
(rule: "One project, one track. A team may enter several tracks with different projects and win once per track").

## Tracks (5 winners each)
1. Analytics, Data & Media (~468 subs). Lens: "is the insight original and accurate, and would people share it?"
   Must submit the tool, not a one-off article; sample output expected. Ideas: launchpad survival study, narrative
   rotation tracker, live chart embeds for writers, treasury company risk tracker, daily recap generator.
2. AI Agents (~601 subs). Lens: "does it act reliably on its own, and are its answers grounded in data?"
   Ideas: token due-diligence agent, "why did it move?", Squads treasury agent, new-pool scout, price check for agent trades.
3. Consumer Apps (~367 subs). Lens: "could someone new to crypto use it without help?" Web apps, extensions,
   bots, Blinks, widgets. Ideas: pre-swap token check, pay with any token (Solana Pay), weekly wallet digest, tax tool, RWA app.
4. Trading & Financial Markets (~399 subs). Lens: "are the numbers right, and is the risk handled?" Paper trading ok,
   devnet ok. Ideas: survivorship-bias-free DEX backtester, LP position planner, funding/basis monitor,
   execution-quality report, tokenized-asset premium tracker.
5. Seeker Mobile Apps (~152 subs, smallest field). NATIVE Android only (no PWA/wrapped web), start from
   `npx solana-mobile@latest create`, working Mobile Wallet Adapter connect+sign flow judges test by installing the APK,
   devnet or mainnet. Lens: "does it only make sense on a phone?" Bonus: SKR, Seeker Genesis Token, dApp Store readiness.

## Shared requirements
Live link (or repo if no UI), public GitHub repo, <=3 min demo video, README (setup, .env.example,
"How CoinGecko API is used", "How Solana is used", 2-4 screenshots). CoinGecko data must be core and attributed
("Data by CoinGecko API"). Judges run it from the README. Not considered: mock-ups, template reskins, Builder Kit recipe
reskins, leaked keys (API key must stay server-side / out of APK), fabricated results.
Judging: usefulness, CoinGecko data at work, execution, Solana integration, design & demo.

CoinGecko: Analyst plan (REST + WebSocket), pro-api.coingecko.com, header x-cg-pro-api-key. Onchain (GeckoTerminal)
endpoints under /onchain/networks/solana/... : pools, new_pools, trending_pools, token info (security/GT score),
top holders, token top pools, trades, OHLCV, wallet PnL/trades (Analyst), megafilter, simple token_price. MCP server
and coingecko/skills exist. Until the key arrives, build against the free demo API (api.coingecko.com, x-cg-demo-api-key)
behind one proxy so swapping keys is a config change.

Existing public entries we should not clone: calibrated long-tail prediction agent pre-registered on devnet;
"Gecko Daily" trending explainer; dead-token rent reclaimer; survivorship-free backtester "graveyard".

## Team / build constraints
One builder plus Claude Code and Codex, ~3.5 days, 5 deliverables. Must share as much as possible: one monorepo,
one CoinGecko proxy/client, one design system, separate apps/repos at submission.
Tooling available: Node 20/pnpm, Rust + Solana CLI, Android SDK + adb (no global gradle), Claude API.

## UI direction (user's reference designs)
Dense dark trading-terminal style: near-black background, hairline borders, compact tables, green/red for P&L,
a single bright accent (yellow) plus blue for selection, orange heatmaps, monospace numerals, charts first.

## Claude's draft slate (critique this)
- Trading: "ExitCheck" — how much of a long-tail token can you buy and still get out? Uses pool liquidity, recent
  trades, OHLCV, holder concentration to estimate exit slippage and max safe size; Jupiter quotes as a cross-check;
  paper positions recorded on devnet. Risk made visible.
- AI Agents: "Why did it move?" agent with tool use over CoinGecko onchain data; every claim cites the data it used;
  runs on a schedule over trending Solana pools and publishes digests; verdict hashes anchored on devnet.
- Consumer: "Check before you ape" — paste a mint / open a Blink: plain-language safety card (age, liquidity,
  holders, GT score, honeypot flags) then swap via Jupiter only after the user reads it. Solana Action/Blink.
- Analytics: "Launchpad survival study" — survival curves of tokens by launchpad (pump.fun, Meteora, etc.), live,
  with embeddable charts and a shareable weekly report.
- Seeker: native Android app (solana-mobile template, React Native) — phone-first long-tail watchlist with push
  alerts and one-tap MWA swap/sign; Seeker extras (SKR display, Genesis Token check).
