# Proof of Depth: build, test and the mainnet runbook targets.
# Mainnet targets never sign or pay unless you pass ARGS=--yes yourself. See docs/mainnet-runbook.md.

SOLANA_BIN ?= $(HOME)/.local/share/solana/install/active_release/bin
export PATH := $(SOLANA_BIN):$(PATH)

PROGRAM := programs/proof-of-depth
SBF := cargo build-sbf --tools-version v1.57 --arch v3
CLI := cd web && npx tsx scripts/pod.ts
ARGS ?=

.PHONY: build build-devnet build-mainnet test web devnet-list devnet-version \
	mainnet-keygen mainnet-pubkeys mainnet-deploy-plan mainnet-deploy mainnet-verify mainnet-set-authority mainnet-list

## ---- build and test ------------------------------------------------------------------------------------------------
build: build-devnet build-mainnet

# devnet build (default features): faucet included, any classic SPL mint
build-devnet:
	cd $(PROGRAM) && $(SBF)

# mainnet build: --features mainnet removes the faucet and pins Circle USDC; separate output dir so it is never mixed up
build-mainnet:
	cd $(PROGRAM) && $(SBF) --features mainnet --sbf-out-dir target/deploy-mainnet
	@shasum -a 256 $(PROGRAM)/target/deploy-mainnet/proof_of_depth.so

# LiteSVM tests against both binaries (tests/escrow.rs = devnet build, tests/mainnet.rs = mainnet build)
test: build
	cd $(PROGRAM) && cargo test
	cd web && npx tsc --noEmit -p .

web:
	cd web && npm run build

## ---- devnet (test funds) -------------------------------------------------------------------------------------------
devnet-list:
	$(CLI) list --cluster devnet

devnet-version:
	$(CLI) version --cluster devnet

## ---- mainnet (read-only unless ARGS=--yes) -------------------------------------------------------------------------
# Creates .keys/mainnet/{deployer,program-keypair,evaluator}.json if missing; prints public keys only.
mainnet-keygen:
	$(CLI) keygen --cluster mainnet-beta

mainnet-pubkeys:
	$(CLI) pubkeys --cluster mainnet-beta

# Read-only: program size, rent from mainnet getMinimumBalanceForRentExemption, buffer, fees, deployer to fund.
mainnet-deploy-plan: build-mainnet
	$(CLI) deploy-plan --cluster mainnet-beta

# Prints the plan; deploys only with ARGS=--yes (you sign with .keys/mainnet/deployer.json and pay the rent).
mainnet-deploy: build-mainnet
	$(CLI) deploy --cluster mainnet-beta $(ARGS)

# Read-only: on-chain bytes == local mainnet build, upgrade authority, version log says cluster=mainnet-beta.
mainnet-verify: build-mainnet
	$(CLI) verify-deploy --cluster mainnet-beta

# Hand the upgrade authority to a Squads vault or a hardware wallet: make mainnet-set-authority NEW=<pubkey> ARGS=--yes
mainnet-set-authority:
	@test -n "$(NEW)" || (echo "usage: make mainnet-set-authority NEW=<pubkey> [ARGS=--yes]"; exit 2)
	$(CLI) set-upgrade-authority $(NEW) --cluster mainnet-beta $(ARGS)

mainnet-list:
	$(CLI) list --cluster mainnet-beta
