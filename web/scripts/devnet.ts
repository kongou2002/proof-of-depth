// Kept for the commands in the README and the submission: `npx tsx scripts/devnet.ts <command>` is the devnet form of
// the cluster-aware CLI in scripts/pod.ts (list | create | settle | settle-note | expire | init-faucet | faucet | demo).
if (process.argv.some((a) => a.includes("mainnet"))) {
  console.error("devnet.ts is devnet only; use scripts/pod.ts --cluster mainnet-beta");
  process.exit(1);
}
await import("./pod.ts");
export {};
