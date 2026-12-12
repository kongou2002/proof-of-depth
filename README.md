# Proof of Depth

![Proof of Depth: pay for depth, not volume](docs/screenshots/social-card.png)

**Liquidity SLAs for long-tail Solana tokens: measured with CoinGecko onchain data, paid out by a Solana escrow.**

Token teams pay market makers and liquidity providers to "support" their pool, and today they mostly judge the work by
TVL and volume. Both are easy to fake and neither says what a holder actually needs to know: *can I sell $1,000 of this
token without moving the price more than X%?*

Proof of Depth turns that question into a contract:

1. **Agree.** The team and the provider fix a pool, a sell size, a price-impact ceiling, a minimum coverage and a window.
   The terms are hashed into a Solana escrow.
2. **Fund.** The team locks the provider's fee (test USDC on devnet) in a vault owned by the program.
3. **Measure.** Every 60 seconds the pool's live token balances are read from the CoinGecko onchain API and the price
   impact of the agreed sale is modeled (no swap is executed). Missing or stale samples count against the provider.
4. **Settle.** After the window, the named evaluator posts the outcome and the hash of the full evidence report. PASS
   pays the provider; FAIL or INCONCLUSIVE refunds the team. Settlement happens once, and if the evaluator never
   settles, anyone can return the money to the team after the deadline.

The demo pair shows why this matters: **TA/SOL and TOWN/SOL had similar TVL (~$38k vs ~$56k) and similar 24h volume
(~$4.5M vs ~$4.4M).** A sale worth about $1,000 when the terms were set had a modeled shortfall of ~565 bps in TA and
~440 bps in TOWN. Against a 500 bps ceiling, the TOWN replay passes and the TA replay fails. TVL and volume alone do not
separate them.

### Results on devnet (all settled)

| Escrow | Pool | Window | Samples under 500 bps | Coverage | Outcome | Fee (250 test USDC) |
|---|---|---|---|---|---|---|
| [`829qeb…`](https://explorer.solana.com/address/829qebN4aTGXpRoSbp1CKozCBCagr9SobtpsYdnDafZh?cluster=devnet) | UOF/SOL (~$1.1M TVL) | 15 min | 15/15 (118 bps) | 100% | **PASS** | [paid to provider](https://explorer.solana.com/tx/cUdeLx1Z9hCEcQY26aQPhFTXw5bMrcUjY3TXWQtULFYLRrCr4L24wAbeJc9YDeaFbgzC4fauuQXjAZfgSvJ7Pqj?cluster=devnet) |
| [`BsSPoa…`](https://explorer.solana.com/address/BsSPoaX5mAoxg9L9NZbcVAVC4dJX1Uj2EX6YjVssaysv?cluster=devnet) | TOWN/SOL | 3 h | 100/177 (56.5%, needs 80%) | 98.3% | FAIL | [refunded to team](https://explorer.solana.com/tx/465pGELFYfQhzTeHrKN3JjbBd9KNJnuXFJqQkDQXNe9FdGrgFxJhJE92z3YfKCkMgRGLmf3XgUB2DZeRciXh2yEC?cluster=devnet) |
| [`BzjkX9…`](https://explorer.solana.com/address/BzjkX9PS5pWpjgBQPBKBSYr57qCV7zP3on4PVyjK2bV1?cluster=devnet) | TA/SOL | 3 h | 0/178 | 98.9% | FAIL | [refunded to team](https://explorer.solana.com/tx/SLp8NwTVBeTbCJDRuyST62f4f4P5YCkdKB4NPUmZ4RaXdPoF2dzVkwkQn31ugHFRwtUYVc74euGd5zrDbHNbfVy?cluster=devnet) |
| [`5VoDJr…`](https://explorer.solana.com/address/5VoDJrWRoeJg2cLh96kohVbRFrFWy5a8AJA7BCyxqQ1Q?cluster=devnet) | BEAT/SOL | aborted | — | — | INCONCLUSIVE | [refunded to team](https://explorer.solana.com/tx/3VikNFxfnoLVDG893frxwDySdifSiKFyu5ntUZMJj9iqPmjDyt5AuCF8pgk65eCCVSnn51A7mT1cFswg4nsEh3y3?cluster=devnet) |

TOWN held in the five-minute replay but thinned over three hours, so its provider was not paid: depth has to last the
whole window. The BEAT capture was stopped at the first sample because CoinGecko returned a composition inconsistent with
the reported reserve; the evaluator refunded instead of attesting a number it did not trust
([note](data/replay/beat-aborted/note.json), its SHA-256 is the evidence hash on chain).

- **Live app:** https://kongou2002.github.io/proof-of-depth/ (static site; reads devnet and the published evidence)
- **Source:** https://github.com/kongou2002/proof-of-depth
- **Program (devnet):** [`4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr`](https://explorer.solana.com/address/4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr?cluster=devnet)
- **Test USDC mint (program faucet):** [`EFro9X1hsDcxiGkefaUKZraSDdSXwQP77Yn42aTSrTgS`](https://explorer.solana.com/address/EFro9X1hsDcxiGkefaUKZraSDdSXwQP77Yn42aTSrTgS?cluster=devnet)
- **Track:** Trading & Financial Markets

![Overview](docs/screenshots/overview.jpg)

## Try it in two minutes

1. Open the live app. The **Overview** shows the TA/SOL vs TOWN/SOL replay: chart of every sample against the ceiling,
   coverage, pass rate, terms hash and evidence hash.
2. Click **Verify in your browser**. The page recomputes the canonical-JSON SHA-256 of the evidence report and of its
   terms. On the overview replay it compares them with the published index; on an escrow it compares them with the
   terms hash and evidence hash stored in the devnet account.
3. Open **Escrows**. These are real devnet escrows read straight from the program, each matched to its measurement by
   terms hash, with explorer links for issuer, provider, vault and the settlement transaction.
4. Optional: open **New agreement**, connect a devnet wallet (Phantom, Solflare, Backpack), press **Get 1,000 test USDC**
   (the program's own faucet), paste a PumpSwap pool and **Fund escrow**. This demonstrates funding; the terms are
   published in a memo transaction right after. Automatic measurement and settlement run for the featured agreements.

## How the CoinGecko API is used

All market data comes from the CoinGecko **onchain (GeckoTerminal) Pro API** (`https://pro-api.coingecko.com/api/v3`,
header `x-cg-pro-api-key`). The key is used only by the measurement side (CLI and GitHub Actions secret), never in the
browser. Every page that shows market data carries "Data by CoinGecko API".

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/pools/{pool}?include_composition=true` | **The measurement itself:** per-token pool balances (`base_token_balance`, `quote_token_balance`), DEX, mints, reserve and volume. Sampled every 60 s. |
| `/onchain/networks/solana/tokens/{mint}` | Token decimals for converting the agreed sell size. |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | 48 h price context on the evidence page (descriptive). |
| `/onchain/networks/solana/pools/{pool}/trades` | Descriptive check of how concentrated recent trading is in a few wallets. |
| `/onchain/networks/solana/tokens/{mint}/info` | Descriptive top-10 holder share. |
| `/onchain/networks/solana/dexes/pumpswap/pools` | Finding candidate long-tail PumpSwap pools for the demo. |

The **New agreement** form previews a pool with the keyless public GeckoTerminal endpoint
`api.geckoterminal.com/api/v2/networks/solana/pools/{pool}` (CoinGecko's onchain data), so the browser never needs a key.

The modeled shortfall of selling `S` input tokens into a constant-product pool with input-side balance `R` is
`1 − (1 − f) · R / (R + S)`, with a declared output fee haircut `f` = 100 bps (the API does not report the venue fee).
A sample passes if the shortfall is at or below the agreed ceiling; the agreement passes if coverage and the share of
passing samples both reach their minimums (80% each in the demo). Volume, holders and wallet
activity are shown as context and never decide the outcome. Full method, rules and limits:
[docs/methodology.md](docs/methodology.md). Evidence format: [docs/evidence-schema.md](docs/evidence-schema.md),
[packages/evidence/schema.json](packages/evidence/schema.json).

Every raw pool response used in the demo is kept in `data/replay/*.raw.ndjson` (request time, endpoint, response; no
credentials), so anyone can re-derive the observations offline without a key, and verify the full digest from the
canonical evidence JSON.

## How Solana is used

A native Solana program written with [pinocchio](https://github.com/anza-xyz/pinocchio) (no Anchor), deployed to
**devnet**:

- `create`: the issuer funds an agreement PDA `["agreement", issuer, id]` and its SPL token vault `["vault", agreement]`
  with the fee. The agreement stores provider, evaluator, pool, mint, the **terms hash**, amount, window and deadline.
  It refuses empty amounts, windows already over and deadlines before the window end.
- `settle`: only the named evaluator, only after the window and before the deadline, only once. It records the outcome
  and the **evidence hash**, then pays the provider on PASS or refunds the issuer on FAIL/INCONCLUSIVE, and closes the
  vault.
- `expire`: anyone can refund the issuer after the deadline if nobody settled.
- `faucet`: a program-owned test-USDC mint so judges can try the flow with only devnet SOL.

The program is tested with [LiteSVM](https://github.com/LiteSVM/litesvm) (`cargo test`): pass pays once, fail and
inconclusive refund, unsettled agreements expire, bad terms and duplicate ids are refused, and the faucet mints.

## Repository

```
programs/proof-of-depth   Solana escrow program (Rust, pinocchio) + LiteSVM tests
packages/cg               CoinGecko client (Pro → Demo → keyless fallback, rate limit, cache, 429 backoff)
packages/measure          Sampler, CPMM impact math, deterministic evaluator, capture + publish CLIs, tests
packages/evidence         Evidence report v1 types, JSON Schema, canonical JSON + SHA-256
web                       React app (Vite), devnet client (src/lib/pod.ts), operator scripts (scripts/devnet.ts)
data/replay               Raw CoinGecko captures and derived evidence for the demo pools
.github/workflows         15-minute measurement refresh and GitHub Pages deploy
```

## Run it locally

Requirements: Node 20+, pnpm, Rust stable, Solana CLI (for the program).

```sh
cp .env.example .env            # add COINGECKO_PRO_API_KEY (or a Demo key); never commit it
pnpm install
pnpm --filter @longtail/measure test

# measure a pool for 10 minutes and write evidence
pnpm --filter @longtail/measure capture --pool 4QNPHRToed63LdB5WzM1uBcZvPpsTXKj7wJ3ohgmV9Rb --minutes 10 --size-base-units 460000000000000
pnpm --filter @longtail/measure run publish   # writes web/public/data

# web app
cd web && npm ci && npm run dev

# program
cd programs/proof-of-depth && cargo test
cargo build-sbf --tools-version v1.57 --arch v3

# devnet operator (keys in .keys/, gitignored)
cd web && npx tsx scripts/devnet.ts list
npx tsx scripts/devnet.ts settle ../data/replay/town-180m
```

## Limits and honesty

- Devnet only; the fee is test USDC with no value. Market data is live mainnet data from CoinGecko.
- MVP supports constant-product pools (PumpSwap). Concentrated-liquidity venues need a tick-aware model.
- The evaluator is a named key and it chooses the on-chain outcome. The program limits what it can do: only it can
  settle, only after the window and before the deadline, only once, and only to the provider's or issuer's token
  account. The evidence hash on chain lets anyone compare the report it used; it does not prove CoinGecko served it.
- `create` stores a hash of the terms; the program does not check what the terms say.
- Composition is a snapshot from an indexer, not a block-exact read; the method treats missing or stale data as a
  failure for the provider, not as a pass.

Data by [CoinGecko API](https://www.coingecko.com/en/api).
