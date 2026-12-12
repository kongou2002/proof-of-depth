# Mainnet runbook: Proof of Depth

**Status: not deployed on mainnet.** Everything below is prepared and reviewed, but nothing has been sent to mainnet.
You (the owner) run these steps and sign them. Agents never add `--yes` to a mainnet command.

Every mainnet command prints its plan first: accounts, amounts, rent, fees and a simulation. It only signs and sends
when you add `--yes` (`make … ARGS=--yes`). Read the plan before you add it.

Costs below come from `make mainnet-deploy-plan`, which read `getMinimumBalanceForRentExemption` on mainnet on
2026-12-13 for the 25,232-byte mainnet build (sha256 `b09b5b24827106321dd4407262578b0e71b195022cd7bf8c20d678d9b24349a6`).
Re-run it on the day; rent only changes if the binary changes.

## Keys (all new, mainnet-only, in gitignored `.keys/mainnet/`)

| Key file | Public key | Role | Fund with |
|---|---|---|---|
| `deployer.json` | `3wuZXFxHoqKXctH5Q34onXK5UMidRcn3EjuPohzfXkSU` | pays the deploy, first upgrade authority (hot, for minutes) | **0.152 SOL** |
| `program-keypair.json` | `8LSKFqAdb4V54pZiqUTD8a79NP2FZ81GmYJWwNS3pons` | the mainnet program id (signs the first deploy only) | nothing |
| `evaluator.json` | `JDSWR9TESCNy3a4Sj2qWaXin6xKg6pzrF2B1YznrfwK2` | settles mainnet escrows (named by the web app) | **0.02 SOL** |

None of these keys is used on devnet, and no devnet key is used on mainnet. Back up `.keys/mainnet/` offline: losing
`evaluator.json` means open escrows can only be refunded after their deadline. Print public keys with
`make mainnet-pubkeys`; this never prints secret bytes.

## 0. Prerequisites (on your machine)

```sh
cd longtail
export MAINNET_RPC_URL='https://<your provider>/…'   # Helius/Triton/QuickNode etc.; the public endpoint rate-limits
make test                                            # builds both binaries, 14 LiteSVM tests + typecheck
```

`make` puts the Agave CLI (`~/.local/share/solana/install/active_release/bin`, tested with solana-cli 4.1.2) on
PATH. The CLI checks that `MAINNET_RPC_URL` really is mainnet (genesis hash) before doing anything. Note: your
global `solana config` points at mainnet-beta, so always pass `-u` explicitly when you run `solana` by hand.

## 1. Review the plan (read-only, free)

```sh
make mainnet-deploy-plan
```

| Item | Size | SOL | Notes |
|---|---|---|---|
| ProgramData rent | 25,277 B | 0.065418 | stays locked while the program exists; recoverable with `solana program close` |
| Program account rent | 36 B | 0.000422 | |
| Buffer rent | 25,269 B | 0.065397 | temporary: the loader drains it back to the deployer when the deploy completes |
| Fees | ~29 tx | ~0.000145 | 5,000 lamports each, no priority fee |
| **Net cost** | | **0.065985** | |
| **Peak needed** | | 0.131382 | buffer and programdata briefly coexist |
| **Fund the deployer with** | | **0.151382** | peak + 0.02 SOL margin for priority fees or one retry |

## 2. Fund the keys (you send real SOL)

From your own wallet:

- **0.152 SOL** to the deployer `3wuZXFxHoqKXctH5Q34onXK5UMidRcn3EjuPohzfXkSU`
- **0.02 SOL** to the evaluator `JDSWR9TESCNy3a4Sj2qWaXin6xKg6pzrF2B1YznrfwK2`

Check with `make mainnet-pubkeys`.

## 3. Deploy (you sign; costs ~0.066 SOL net)

```sh
make mainnet-deploy                 # plan again + "Not deployed"
make mainnet-deploy ARGS=--yes      # signs with .keys/mainnet/deployer.json and .keys/mainnet/program-keypair.json
```

This runs:

```
solana program deploy --url $MAINNET_RPC_URL --keypair .keys/mainnet/deployer.json \
  --program-id .keys/mainnet/program-keypair.json --upgrade-authority .keys/mainnet/deployer.json \
  programs/proof-of-depth/target/deploy-mainnet/proof_of_depth.so
```

The script refuses a binary that is not the mainnet build (it must contain `cluster=mainnet-beta` and no faucet), a
program keypair that does not match `web/src/lib/clusters.ts`, and an underfunded deployer. During congestion add a
priority fee: `ARGS="--yes --priority-micro-lamports 20000"`. If the deploy fails halfway, reclaim the buffer rent:
`solana program close --buffers -u "$MAINNET_RPC_URL" -k .keys/mainnet/deployer.json`.

## 4. Verify (read-only, free)

```sh
make mainnet-verify
```

This checks: the on-chain bytes are identical to the local mainnet build, the upgrade authority (still the deployer
at this point), and that a simulated `version` instruction logs `proof-of-depth v0.2.0 cluster=mainnet-beta`.

## 5. Hand off the upgrade authority (you sign; ~0.000005 SOL)

Do this right after verification, so the hot deployer key holds no authority.

```sh
make mainnet-set-authority NEW=<squads-vault-or-ledger-pubkey>             # plan only
make mainnet-set-authority NEW=<squads-vault-or-ledger-pubkey> ARGS=--yes  # signs with the deployer
```

Recommended: a Squads v4 multisig vault. Minimum: your hardware wallet. The command skips the new-authority signer
check (a multisig cannot co-sign), so paste the address carefully. It cannot be undone from the deployer's side.
Run `make mainnet-verify` again to see the new authority. Then sweep the deployer's leftover SOL (about 0.085 SOL)
back to your wallet:
`solana transfer -u "$MAINNET_RPC_URL" -k .keys/mainnet/deployer.json <your-wallet> ALL --allow-unfunded-recipient`.
Optional and irreversible later: `solana program set-upgrade-authority 8LSK… --final`.

## 6. Switch the app on (a code change, no SOL)

In `web/src/lib/clusters.ts`, set `MAINNET.deployed = true`. Optionally build with `VITE_MAINNET_RPC_URL=<provider
url>` (this URL ends up in the public bundle, so use a domain-restricted key). Push, and Pages rebuilds. The topbar's
**MAINNET** switch then reads mainnet escrows; **New agreement** funds real USDC behind an explicit "I understand"
checkbox. Devnet stays the default and keeps the judged results.

## 7. First real escrow (optional smoke test, real USDC)

Use a small amount (for example 1 USDC) between two wallets you control. In the app, or with the CLI against a fresh
capture:

```sh
pnpm --filter @longtail/measure capture --pool <pumpswap pool> --minutes 15 --size-base-units <n> --out "$PWD/data/live/mainnet-smoke"
cd web
npx tsx scripts/pod.ts create ../data/live/mainnet-smoke 1 <provider-pubkey> --amount 1 \
  --issuer-keypair <your issuer keypair.json> --cluster mainnet-beta            # plan
npx tsx scripts/pod.ts create … --cluster mainnet-beta --yes                    # issuer signs, 1 USDC moves
# after the window:
npx tsx scripts/pod.ts settle ../data/live/mainnet-smoke --cluster mainnet-beta          # plan
npx tsx scripts/pod.ts settle ../data/live/mainnet-smoke --cluster mainnet-beta --yes    # evaluator signs
```

Per-escrow costs on mainnet: agreement receipt rent **0.00300672 SOL** (304 B, paid by the issuer, kept as the
public record). Vault rent **0.00203928 SOL** (paid by the issuer, refunded to the issuer at settlement). A
provider USDC account, if missing, **0.00203928 SOL**. Fees about 0.000005 SOL per transaction.

## What you sign, summarized

| Step | Signer(s) | Moves |
|---|---|---|
| 2 fund | your wallet | 0.152 SOL → deployer, 0.02 SOL → evaluator |
| 3 deploy | deployer + program keypair | ~0.066 SOL locked as program rent; buffer refunded |
| 5 hand-off | deployer | ~0.000005 SOL fee; upgrade authority → your multisig/Ledger |
| 5 sweep | deployer | leftover SOL → your wallet |
| 7 create | issuer (team) | USDC → vault, ~0.005 SOL rent |
| 7 settle | evaluator | USDC vault → provider (PASS) or issuer (FAIL/INCONCLUSIVE) |

Total SOL to get mainnet live: **about 0.17 SOL sent, of which about 0.066 SOL stays locked as program rent**. The
rest is returned or remains on keys you control.
