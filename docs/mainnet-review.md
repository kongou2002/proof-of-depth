# Mainnet safety review: proof-of-depth program v0.2.0

Scope: `programs/proof-of-depth/src/lib.rs` (pinocchio, no Anchor), reviewed 2026-12-13 before a mainnet deployment.
Status: **not deployed on mainnet.** The devnet program `4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr` was
upgraded to the v0.2.0 devnet build (tx `63upKsnrGAsM8HX1Q9rbJs3M5AKCD3UwMwKY11LSCcBJTPJfews1rjjCnQbGV5ehuPhssXmtGsx7PCmdGw5oKbqv`; on-chain bytes equal the local build, sha256 `c003d5be…cf65`). Account layout is unchanged, so every existing devnet escrow still reads the same.

## Cluster builds

| | devnet build (default features) | mainnet build (`--features mainnet`) |
|---|---|---|
| Output | `target/deploy/proof_of_depth.so` | `target/deploy-mainnet/proof_of_depth.so` |
| Faucet (`init_faucet` = 4, `faucet` = 5) | present | **not compiled in**. Tags 4 and 5 fail with `InvalidInstructionData`, and the binary contains no faucet code or strings |
| Escrow mint | any classic SPL Token mint | **only `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`** (Circle USDC); anything else fails with `WRONG_MINT` (16) |
| `version` (tag 3) log | `proof-of-depth v0.2.0 cluster=devnet` | `proof-of-depth v0.2.0 cluster=mainnet-beta` |
| Program id | `4h1gg4…SwCr` | `8LSKFqAdb4V54pZiqUTD8a79NP2FZ81GmYJWwNS3pons` (new key in `.keys/mainnet/`, never used on devnet) |

The mainnet deploy script will not deploy a binary unless it contains `cluster=mainnet-beta` and no `faucet`
string. `make mainnet-verify` checks that the on-chain bytes equal the local build and that the deployed program
logs `cluster=mainnet-beta`.

## What was checked

| Area | Finding |
|---|---|
| **Signers** | `create`: issuer must sign; it also authorizes the SPL transfer out of its own account. `settle`: the evaluator must sign (tested by stripping the signer flag: `NOT_SIGNER`). `expire`: caller must sign. Signing isn't strictly needed there, but it costs nothing and blocks nothing. |
| **Owner checks** | Agreement: `owned_by(program_id)`, exact length 304, discriminator `0xA6` (a foreign account gives `WRONG_OWNER`). Token accounts: owned by the classic Token program, then mint and owner bytes checked. Mint: owned by the Token program, and `token_program` must be the classic id, so Token-2022 is not accepted. USDC is classic SPL Token. |
| **PDA seeds** | Agreement `["agreement", issuer, id_le]`, vault `["vault", agreement]`, both canonical bumps from `find_program_address`, stored and re-derived with `create_program_address` at payout. A substituted vault gives `WRONG_VAULT` (tested). Seeds include the issuer, so one issuer cannot squat another's ids. |
| **Account creation griefing** | `create_pda` handles a PDA pre-funded with lamports (top up, then allocate and assign). It refuses any address that is not system-owned or has data (`ALREADY_INITIALIZED`). |
| **Settlement authority** | No admin or global authority exists. Each agreement stores its own evaluator, chosen by the issuer and visible to the provider before work starts. The evaluator can settle only after `window_end`, only up to `deadline`, only once, and pays only to a provider-owned (PASS) or issuer-owned (FAIL/INCONCLUSIVE) account of the agreement's mint. It can never redirect funds to itself. |
| **Replay / double settle** | State moves `FUNDED → RELEASED/REFUNDED` in the same instruction that drains and closes the vault. `settle` and `expire` require `FUNDED`. Tested: settle twice, and expire after a settlement (`NOT_FUNDED`); a late settle after the deadline gets `PAST_DEADLINE`. The agreement account is never closed, so its PDA (and thus the id) cannot be re-created and re-used. |
| **Deadline boundary** | `settle` allows `now <= deadline`, `expire` needs `now > deadline`. They never overlap (tested at exactly `deadline`). |
| **Closing accounts / rent** | The vault (165 bytes, about 0.00204 SOL) is closed at settlement or expiry, and its rent goes to the **issuer**: the `issuer` account must equal the stored issuer (tested: redirecting rent to the evaluator gives `WRONG_OWNER`). The agreement account (304 bytes, about 0.00301 SOL, paid by the issuer) is kept on purpose as the public receipt (terms hash, evidence hash, outcome). This is documented as a per-escrow cost. |
| **Amounts** | `amount > 0`. Payout moves the whole vault balance, so tokens donated to the vault go to the same recipient. There is no arithmetic on amounts besides SPL's own. |
| **CPI targets** | The program calls the System and Token programs by constant id, never a caller-supplied program id. |
| **Freeze risk (USDC)** | Circle can freeze USDC accounts. If the recipient's account is frozen, `settle` fails, and after the deadline `expire` refunds the issuer (or also fails if the issuer is frozen). Funds stay in the vault until one path succeeds. This is accepted and documented. |
| **Trust model** | The evaluator chooses the outcome. The evidence hash on chain lets anyone check the report it used; it does not prove what CoinGecko served. The same limit is stated in the README. |

## Issues found and fixed (all in both builds, all tested)

1. **Faucet on mainnet** (would mint a worthless "test USDC" from the mainnet program, which confuses users and
   indexers). Fixed: compiled out with `--features mainnet`. Test: `mainnet.rs::faucet_instructions_do_not_exist`.
2. **Any mint on mainnet** (an issuer could escrow a look-alike token and present it as USDC). Fixed: the mainnet
   build pins Circle USDC. Test: `mainnet.rs::only_usdc_can_be_escrowed`, plus the full PASS/FAIL/expire flow
   against a USDC mint planted at the real address.
3. **Millisecond timestamps lock funds for good.** A client that passes `Date.now()` instead of seconds would make
   `window_end` and `deadline` about 50,000 years out, so neither settle nor expire could ever run. Fixed:
   `deadline - now <= 366 days` (`BAD_TERMS`). Test: `escrow.rs::unsafe_terms_are_refused`.
4. **Tight deadline lets the issuer dodge a PASS.** With `deadline = window_end + 1 s` the evaluator effectively
   cannot settle, and anyone can then refund the issuer. Fixed: `deadline - window_end >= 1 h`. The app and CLI use
   24 to 48 h.
5. **Zero provider or zero evaluator** (an unpayable PASS, or an agreement nobody can settle). Fixed: both must be
   non-zero (`BAD_TERMS`).
6. **Settlement without evidence.** `settle` accepted an all-zero evidence hash, which looks the same as an expiry.
   Fixed: `EMPTY_EVIDENCE` (17). The zero hash is now reserved for `expire`.

Not changed, by design: there is no cancel-before-window instruction (the issuer's funds are committed for the
provider). There is no close instruction for the agreement receipt. The evaluator is a single key per agreement (see
the operational notes).

## Tests

`make test` builds both binaries and runs `cargo test` (LiteSVM 0.18) plus a TypeScript typecheck:

- `tests/escrow.rs` (devnet build, 9 tests): pass pays once; fail and inconclusive refund; unsettled expires; bad
  terms and duplicate ids; faucet mints; version log; **unsafe terms** (zero parties, a settle period under 1 h,
  millisecond timestamps, amount 0, a window already over, boundaries accepted); **settlement needs evidence and the
  right accounts** (zero hash, unknown outcomes, an account of another mint, rent redirection, a substituted vault, a
  foreign agreement account, a missing signer, then a correct settle refunds the vault rent to the issuer and blocks
  expire); **no settle/expire overlap at the deadline**.
- `tests/mainnet.rs` (mainnet build, 5 tests): version says `cluster=mainnet-beta`; faucet tags 4 and 5 are
  `InvalidInstructionData` and no test mint appears; a non-USDC mint gets `WRONG_MINT`; USDC PASS pays once; USDC
  FAIL refunds and an unsettled escrow expires.

Result on 2026-12-13: 14 passed, 0 failed.

## Upgrade authority plan

1. `make mainnet-deploy ARGS=--yes` deploys with `.keys/mainnet/deployer.json` as payer **and** first upgrade
   authority. That is a hot file key, acceptable for minutes only.
2. Right after `make mainnet-verify` passes, move the authority off the hot key:
   - **Recommended:** a Squads v4 multisig vault (for example 2-of-3 across the owner's hardware wallet and two other
     devices). `make mainnet-set-authority NEW=<squads-vault-pubkey> ARGS=--yes`.
   - **Minimum:** the owner's hardware wallet (Ledger) pubkey, same command.
   The CLI passes `--skip-new-upgrade-authority-signer-check` because a multisig vault cannot co-sign, so double-check
   the address. It refuses the zero address and the deployer itself.
3. Once the program has run unchanged for a while, consider `solana program set-upgrade-authority --final` so it can
   never change again. That is irreversible; it is also the strongest guarantee for escrowed funds.
4. After the hand-off the deployer key holds no authority. Sweep its leftover SOL to the owner's wallet.

## Operational notes for mainnet

- **Evaluator key**: `.keys/mainnet/evaluator.json` (`JDSWR9TESCNy3a4Sj2qWaXin6xKg6pzrF2B1YznrfwK2`). It is new and
  mainnet-only. The web app names it in every mainnet agreement it creates. It needs about 0.02 SOL for fees, plus
  about 0.00204 SOL per recipient token account it has to create at settlement. Whoever holds it decides outcomes,
  so keep it off shared machines. Later, move it to a dedicated signer or rotate it per agreement; each agreement
  stores its evaluator, so rotation needs no program change.
- **Measurement**: settlement still depends on the operator running the CoinGecko capture for the window and
  settling before the deadline. If the operator does nothing, the issuer is refunded after the deadline. That is the
  safe failure.
- **RPC**: set `MAINNET_RPC_URL` (a provider URL). The public endpoint works for read-only calls but rate-limits and
  may block some clients. The CLI checks the genesis hash, so a devnet URL is refused for mainnet commands and the
  reverse.
