// Cluster configuration shared by the web app and the operator CLI (scripts/pod.ts).
// Devnet is the judged demo and stays the default. Mainnet is prepared but NOT deployed until the user runs the
// runbook (docs/mainnet-runbook.md) and flips `deployed` below.
import { PublicKey } from "@solana/web3.js";

export type ClusterName = "devnet" | "mainnet-beta";

export interface ClusterConfig {
  name: ClusterName;
  /** Short label for badges. */
  label: string;
  programId: PublicKey;
  /** False until the program is actually deployed on this cluster; the app then shows a notice instead of reading. */
  deployed: boolean;
  /** Public RPC used when no RPC URL is configured. */
  publicRpc: string;
  /** getGenesisHash() of the cluster; the CLI refuses an RPC that answers for another cluster. */
  genesisHash: string;
  /** Escrow mint: the program's test-USDC PDA on devnet, Circle USDC on mainnet. */
  mint: PublicKey;
  tokenLabel: string;
  /** The devnet build has a test-USDC faucet; the mainnet build does not. */
  faucet: boolean;
  /** Evaluator named by agreements created in the web app. */
  evaluator: PublicKey;
  /** Explorer query suffix. */
  explorerSuffix: string;
}

export const USDC_MAINNET = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

const DEVNET_PROGRAM = new PublicKey("4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr");

// ---- mainnet placeholder -------------------------------------------------------------------------------------------
// Program id = public key of .keys/mainnet/program-keypair.json (gitignored, generated for mainnet only).
// Evaluator = public key of .keys/mainnet/evaluator.json. Neither key is used on devnet.
// Set MAINNET.deployed = true only after `make mainnet-verify` passes on the deployed program.
export const MAINNET = {
  programId: "8LSKFqAdb4V54pZiqUTD8a79NP2FZ81GmYJWwNS3pons",
  evaluator: "JDSWR9TESCNy3a4Sj2qWaXin6xKg6pzrF2B1YznrfwK2",
  deployed: false,
};

export const CLUSTERS: Record<ClusterName, ClusterConfig> = {
  devnet: {
    name: "devnet",
    label: "DEVNET",
    programId: DEVNET_PROGRAM,
    deployed: true,
    publicRpc: "https://api.devnet.solana.com",
    genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
    mint: PublicKey.findProgramAddressSync([new TextEncoder().encode("test-usdc")], DEVNET_PROGRAM)[0],
    tokenLabel: "test USDC",
    faucet: true,
    evaluator: new PublicKey("7qRbWncQgCQKdHnUsr6JeRu3aQU1q3KZu9hFHs4KiKkH"),
    explorerSuffix: "?cluster=devnet",
  },
  "mainnet-beta": {
    name: "mainnet-beta",
    label: "MAINNET",
    programId: new PublicKey(MAINNET.programId),
    deployed: MAINNET.deployed,
    publicRpc: "https://api.mainnet-beta.solana.com",
    genesisHash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
    mint: USDC_MAINNET,
    tokenLabel: "USDC",
    faucet: false,
    evaluator: new PublicKey(MAINNET.evaluator),
    explorerSuffix: "",
  },
};

export function isCluster(v: unknown): v is ClusterName {
  return v === "devnet" || v === "mainnet-beta";
}

export function explorer(cfg: ClusterConfig, kind: "tx" | "address", v: string): string {
  return `https://explorer.solana.com/${kind}/${v}${cfg.explorerSuffix}`;
}
