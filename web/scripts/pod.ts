// Proof of Depth operator CLI, cluster-aware.
//
//   npx tsx scripts/pod.ts <command> [--cluster devnet|mainnet-beta] [--yes] [args]
//
// RPC: devnet uses DEVNET_RPC_URL, then SOLANA_RPC_URL, then the public devnet endpoint. Mainnet uses MAINNET_RPC_URL,
// then the public mainnet endpoint (fine for read-only calls; use your own provider to send). The CLI checks the RPC's
// genesis hash, so a devnet URL can never be used for a mainnet command or the other way round.
//
// Keys: devnet keys live in ../.keys/<name>.json; mainnet keys in ../.keys/mainnet/<name>.json (gitignored, mainnet
// only, never reused). Only public keys are ever printed.
//
// Mainnet safety: every mainnet command that would send a transaction first prints the plan (accounts, amounts, fee)
// and a simulation, and sends only with --yes. Nothing here runs on mainnet unless a person adds --yes.
//
// Commands
//   list                                   escrows of the cluster's program (read-only)
//   version                                simulate the version instruction: which build is deployed (read-only)
//   keygen                                 mainnet: create deployer/program/evaluator keys if missing, print pubkeys
//   pubkeys                                print the cluster's operator public keys and balances (read-only)
//   deploy-plan                            mainnet: program size, rent, buffer, fees, deployer to fund (read-only)
//   deploy                                 mainnet: plan, then `solana program deploy` with --yes
//   verify-deploy                          mainnet: deployed bytes == local mainnet build, authority, version log
//   set-upgrade-authority <new-pubkey>     mainnet: move upgrade authority (multisig / hardware wallet) with --yes
//   create <capture-dir> <id> <provider>   fund an escrow bound to a capture's terms (provider = key name or pubkey)
//          [--amount 250] [--settle-hours 48] [--issuer-keypair path]
//   settle <capture-dir>                   evaluator: verify evidence, settle the funded escrow with those terms
//   settle-note <agreement> <FAIL|INCONCLUSIVE> <note.json>
//   expire <agreement> [--payer-keypair path]
//   init-faucet | faucet                   devnet only
//   demo                                   devnet only: the original TA/TOWN demo escrows
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import * as pod from "../src/lib/pod.ts";
import { CLUSTERS, isCluster, type ClusterName } from "../src/lib/clusters.ts";

const ROOT = resolve(import.meta.dirname, "../..");
try {
  process.loadEnvFile(resolve(ROOT, ".env"));
} catch {
  /* no .env */
}

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    cluster: { type: "string", default: "devnet" },
    yes: { type: "boolean", default: false },
    amount: { type: "string" },
    "settle-hours": { type: "string", default: "48" },
    "issuer-keypair": { type: "string" },
    "payer-keypair": { type: "string" },
    "priority-micro-lamports": { type: "string", default: "0" },
  },
});
if (!isCluster(opt.cluster)) throw new Error(`--cluster must be devnet or mainnet-beta, got ${opt.cluster}`);
const CLUSTER: ClusterName = opt.cluster;
const cfg = CLUSTERS[CLUSTER];
const P = new pod.Pod(cfg);
const MAINNET = CLUSTER === "mainnet-beta";
const KEYS = MAINNET ? resolve(ROOT, ".keys/mainnet") : resolve(ROOT, ".keys");
const SO = resolve(ROOT, "programs/proof-of-depth/target", MAINNET ? "deploy-mainnet" : "deploy", "proof_of_depth.so");

function rpcUrl(): string {
  if (MAINNET) return process.env.MAINNET_RPC_URL || cfg.publicRpc;
  return process.env.DEVNET_RPC_URL || process.env.SOLANA_RPC_URL || cfg.publicRpc;
}
const RPC = rpcUrl();
const conn = new Connection(RPC, "confirmed");
const sol = (lamports: number | bigint) => `${(Number(lamports) / LAMPORTS_PER_SOL).toFixed(6)} SOL`;
const hostOf = (u: string) => {
  try {
    return new URL(u).host; // never print paths or query strings: provider URLs often carry an API key
  } catch {
    return "(invalid url)";
  }
};

async function checkCluster() {
  const g = await conn.getGenesisHash();
  if (g !== cfg.genesisHash) throw new Error(`RPC ${hostOf(RPC)} is not ${CLUSTER} (genesis ${g}); fix ${MAINNET ? "MAINNET_RPC_URL" : "DEVNET_RPC_URL/SOLANA_RPC_URL"}`);
}

// ---- keys --------------------------------------------------------------------------------------------------------
function loadKey(path: string): Keypair {
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
}
function keyPath(name: string) {
  return resolve(KEYS, `${name}.json`);
}
/** Devnet: created on first use. Mainnet: must exist (run `keygen`); never auto-created by a spending command. */
function key(name: string): Keypair {
  const p = keyPath(name);
  if (!existsSync(p)) {
    if (MAINNET) throw new Error(`missing ${p}; run: npx tsx scripts/pod.ts keygen --cluster mainnet-beta`);
    const k = Keypair.generate();
    writeFileSync(p, JSON.stringify(Array.from(k.secretKey)), { mode: 0o600, flag: "wx" });
    console.log(`created ${name}: ${k.publicKey.toBase58()}`);
    return k;
  }
  return loadKey(p);
}
function pubkeyOrKey(v: string): PublicKey {
  try {
    if (v.length >= 32 && v.length <= 44) return new PublicKey(v);
  } catch {
    /* key name */
  }
  return key(v).publicKey;
}
const devnetFunder = () => loadKey(process.env.FUNDER_KEYPAIR || resolve(ROOT, "../quantum-solana/.keys/deployer.json"));

// ---- sending -----------------------------------------------------------------------------------------------------
function describeIxs(ixs: TransactionInstruction[]) {
  for (const ix of ixs) {
    console.log(`  program ${ix.programId.toBase58()}`);
    for (const k of ix.keys) console.log(`    ${k.isSigner ? "s" : "-"}${k.isWritable ? "w" : "-"} ${k.pubkey.toBase58()}`);
  }
}

/** Devnet: sends. Mainnet: prints the plan, fee and simulation; sends only with --yes. */
async function send(ixs: TransactionInstruction[], payer: Keypair, summary: string[], extra: Keypair[] = []): Promise<string | null> {
  const tx = new Transaction().add(...ixs);
  if (MAINNET) {
    const { blockhash } = await conn.getLatestBlockhash();
    tx.recentBlockhash = blockhash;
    tx.feePayer = payer.publicKey;
    const fee = await conn.getFeeForMessage(tx.compileMessage());
    const sim = await conn.simulateTransaction(tx, undefined, false).catch((e) => ({ value: { err: String(e.message || e), logs: [] as string[] } }));
    console.log(`\n=== MAINNET transaction plan (${hostOf(RPC)}) ===`);
    for (const line of summary) console.log(`  ${line}`);
    console.log(`  fee payer ${payer.publicKey.toBase58()} (balance ${sol(await conn.getBalance(payer.publicKey))})`);
    console.log(`  network fee ${fee.value == null ? "unknown" : sol(fee.value)}`);
    describeIxs(ixs);
    console.log(`  simulation: ${sim.value.err ? `FAILS ${JSON.stringify(sim.value.err)}` : "ok"}`);
    for (const l of sim.value.logs ?? []) console.log(`    | ${l}`);
    if (!opt.yes) {
      console.log("\nNot sent. Re-run with --yes to sign and send this transaction on MAINNET.");
      return null;
    }
    if (sim.value.err) throw new Error("simulation failed; refusing to send");
  }
  const sig = await sendAndConfirmTransaction(conn, tx, [payer, ...extra], { commitment: "confirmed" });
  return sig;
}

async function fundDevnet(to: PublicKey, solAmount: number) {
  if (MAINNET) throw new Error("no automatic funding on mainnet");
  const bal = await conn.getBalance(to);
  if (bal >= solAmount * LAMPORTS_PER_SOL * 0.5) return;
  const f = devnetFunder();
  await send([SystemProgram.transfer({ fromPubkey: f.publicKey, toPubkey: to, lamports: Math.round(solAmount * LAMPORTS_PER_SOL) })], f, []);
}

function evidence(dir: string): any {
  return JSON.parse(readFileSync(resolve(dir, "evidence.json"), "utf8"));
}

function devnetOnly(cmd: string) {
  if (MAINNET) throw new Error(`${cmd} is devnet only (the mainnet build has no faucet)`);
}
function mainnetOnly(cmd: string) {
  if (!MAINNET) throw new Error(`${cmd} needs --cluster mainnet-beta`);
}

// ---- program deployment (mainnet) ----------------------------------------------------------------------------------
const PROGRAMDATA_HEADER = 45; // UpgradeableLoaderState::ProgramData metadata
const BUFFER_HEADER = 37; // UpgradeableLoaderState::Buffer metadata
const PROGRAM_ACCOUNT = 36; // UpgradeableLoaderState::Program
const BPF_UPGRADEABLE_LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

function localBuild() {
  if (!existsSync(SO)) throw new Error(`missing ${SO}; run: make build-mainnet`);
  const bytes = readFileSync(SO);
  const text = bytes.toString("latin1");
  const marker = `cluster=${CLUSTER}`;
  if (!text.includes(marker)) throw new Error(`${SO} is not a ${CLUSTER} build (no "${marker}" marker); run make build-mainnet`);
  if (MAINNET && text.includes("faucet")) throw new Error(`${SO} still contains the faucet; refusing`);
  return { bytes, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}

function programKeypair(): Keypair {
  const k = key("program-keypair");
  if (!k.publicKey.equals(cfg.programId)) {
    throw new Error(`.keys/mainnet/program-keypair.json is ${k.publicKey.toBase58()} but clusters.ts says ${cfg.programId.toBase58()}`);
  }
  return k;
}

async function deployPlan(): Promise<{ recommended: number; deployer: PublicKey; balance: number }> {
  mainnetOnly("deploy-plan");
  await checkCluster();
  const b = localBuild();
  const deployer = key("deployer").publicKey;
  const program = programKeypair().publicKey;
  const evaluator = key("evaluator").publicKey;
  const [rentData, rentBuffer, rentProgram, balance, existing, evalBalance] = await Promise.all([
    conn.getMinimumBalanceForRentExemption(b.size + PROGRAMDATA_HEADER),
    conn.getMinimumBalanceForRentExemption(b.size + BUFFER_HEADER),
    conn.getMinimumBalanceForRentExemption(PROGRAM_ACCOUNT),
    conn.getBalance(deployer),
    conn.getAccountInfo(program),
    conn.getBalance(evaluator),
  ]);
  // The CLI writes the binary into a buffer in ~1 KB chunks (one signature each), then deploys from it.
  const writeTxs = Math.ceil(b.size / 1000);
  const txs = writeTxs + 3; // create buffer, write chunks, deploy (creates program + programdata), slack
  const fees = txs * 5000;
  const net = rentData + rentProgram + fees;
  const peak = rentData + rentBuffer + rentProgram + fees;
  const margin = 0.02 * LAMPORTS_PER_SOL;
  const recommended = peak + margin;
  console.log(`=== Proof of Depth mainnet deploy plan (read-only; RPC ${hostOf(RPC)}) ===`);
  console.log(`binary            ${SO}`);
  console.log(`  size            ${b.size} bytes, sha256 ${b.sha256}`);
  console.log(`  build           cluster=mainnet-beta, no faucet, mint pinned to ${pod.CLUSTERS["mainnet-beta"].mint.toBase58()}`);
  console.log(`program id        ${program.toBase58()} (${existing ? "ALREADY EXISTS on mainnet" : "free"})`);
  console.log(`deployer (payer and first upgrade authority)  ${deployer.toBase58()}`);
  console.log(`  balance now     ${sol(balance)}`);
  console.log(`rent (getMinimumBalanceForRentExemption on mainnet)`);
  console.log(`  programdata     ${sol(rentData)}  (${b.size + PROGRAMDATA_HEADER} bytes, locked while the program exists)`);
  console.log(`  program account ${sol(rentProgram)}  (${PROGRAM_ACCOUNT} bytes)`);
  console.log(`  buffer          ${sol(rentBuffer)}  (${b.size + BUFFER_HEADER} bytes, temporary: refunded when the deploy completes)`);
  console.log(`fees              ~${sol(fees)}  (${txs} transactions x 5000 lamports, no priority fee)`);
  console.log(`net cost          ${sol(net)}  (programdata + program rent + fees; rent is recoverable with \`solana program close\`)`);
  console.log(`peak needed       ${sol(peak)}  (buffer and programdata briefly coexist)`);
  console.log(`FUND DEPLOYER     ${sol(recommended)}  (peak + 0.02 SOL margin for priority fees / a retry)`);
  console.log(`  to send         ${balance >= recommended ? "nothing, already funded" : sol(recommended - balance)} -> ${deployer.toBase58()}`);
  console.log(`evaluator         ${evaluator.toBase58()} (balance ${sol(evalBalance)}; fund ~0.02 SOL for settlement fees and provider token accounts)`);
  console.log(`\nDeploy command (run by you, after review):  make mainnet-deploy ARGS=--yes`);
  console.log(`  = solana program deploy --url <MAINNET_RPC_URL> --keypair .keys/mainnet/deployer.json \\`);
  console.log(`      --program-id .keys/mainnet/program-keypair.json --upgrade-authority .keys/mainnet/deployer.json \\`);
  console.log(`      ${SO}`);
  return { recommended, deployer, balance };
}

async function deploy() {
  const plan = await deployPlan();
  if (plan.balance < plan.recommended) {
    console.log(`\nDeployer is underfunded: send ${sol(plan.recommended - plan.balance)} to ${plan.deployer.toBase58()} first.`);
    if (opt.yes) process.exit(2);
  }
  const args = [
    "program",
    "deploy",
    "--url",
    RPC,
    "--keypair",
    keyPath("deployer"),
    "--program-id",
    keyPath("program-keypair"),
    "--upgrade-authority",
    keyPath("deployer"),
    ...(opt["priority-micro-lamports"] !== "0" ? ["--with-compute-unit-price", opt["priority-micro-lamports"]!] : []),
    SO,
  ];
  if (!opt.yes) {
    console.log("\nNot deployed. Re-run with --yes (make mainnet-deploy ARGS=--yes) to sign and pay on MAINNET.");
    return;
  }
  console.log("\nDeploying to MAINNET…");
  const r = spawnSync("solana", args, { stdio: "inherit" });
  if (r.status !== 0) {
    console.log("Deploy failed. Recover the buffer rent with: solana program close --buffers --url <MAINNET_RPC_URL> --keypair .keys/mainnet/deployer.json");
    process.exit(r.status ?? 1);
  }
  console.log("Deployed. Next: make mainnet-verify, then set MAINNET.deployed = true in web/src/lib/clusters.ts.");
}

async function verifyDeploy() {
  mainnetOnly("verify-deploy");
  await checkCluster();
  const b = localBuild();
  const program = await conn.getAccountInfo(cfg.programId);
  if (!program) throw new Error(`program ${cfg.programId.toBase58()} is not deployed on mainnet`);
  if (!program.owner.equals(BPF_UPGRADEABLE_LOADER) || !program.executable) throw new Error("program account is not an upgradeable program");
  const programData = new PublicKey(program.data.subarray(4, 36));
  const pd = await conn.getAccountInfo(programData);
  if (!pd) throw new Error("programdata account missing");
  const hasAuthority = pd.data[12] === 1;
  const authority = hasAuthority ? new PublicKey(pd.data.subarray(13, 45)).toBase58() : "none (immutable)";
  const onchain = pd.data.subarray(PROGRAMDATA_HEADER, PROGRAMDATA_HEADER + b.size);
  const rest = pd.data.subarray(PROGRAMDATA_HEADER + b.size);
  const same = Buffer.compare(onchain, b.bytes) === 0 && rest.every((x) => x === 0);
  console.log(`program       ${cfg.programId.toBase58()}`);
  console.log(`programdata   ${programData.toBase58()} (${pd.data.length} bytes)`);
  console.log(`authority     ${authority}`);
  console.log(`bytes match   ${same ? "yes" : "NO"} (local sha256 ${b.sha256})`);
  const tx = new Transaction().add(P.versionIx());
  tx.feePayer = key("deployer").publicKey;
  tx.recentBlockhash = (await conn.getLatestBlockhash()).blockhash;
  const sim = await conn.simulateTransaction(tx, undefined, false);
  const ver = (sim.value.logs ?? []).find((l) => l.includes("proof-of-depth v"));
  console.log(`version log   ${ver ?? `(none) ${JSON.stringify(sim.value.err)}`}`);
  if (!same || !ver?.includes("cluster=mainnet-beta")) process.exit(1);
}

async function setUpgradeAuthority(newAuthority: string) {
  mainnetOnly("set-upgrade-authority");
  await checkCluster();
  const target = new PublicKey(newAuthority);
  if (target.equals(PublicKey.default) || target.equals(key("deployer").publicKey)) {
    throw new Error("refusing: the new authority must be a different, real address (Squads vault or your wallet)");
  }
  const args = [
    "program",
    "set-upgrade-authority",
    cfg.programId.toBase58(),
    "--url",
    RPC,
    "--keypair",
    keyPath("deployer"),
    "--upgrade-authority",
    keyPath("deployer"),
    "--new-upgrade-authority",
    target.toBase58(),
    // the new authority (a Squads vault or a Ledger) does not sign here; double-check the address
    "--skip-new-upgrade-authority-signer-check",
  ];
  console.log(`=== MAINNET: move upgrade authority of ${cfg.programId.toBase58()} ===`);
  console.log(`  from ${key("deployer").publicKey.toBase58()} (.keys/mainnet/deployer.json)`);
  console.log(`  to   ${target.toBase58()}`);
  console.log(`  fee  ~0.000005 SOL, paid by the deployer`);
  console.log(`  This is irreversible from the deployer's side: only the new authority can upgrade afterwards.`);
  if (!opt.yes) return console.log("\nNot sent. Re-run with --yes to sign on MAINNET.");
  const r = spawnSync("solana", args, { stdio: "inherit" });
  process.exit(r.status ?? 1);
}

// ---- escrow operations -------------------------------------------------------------------------------------------
async function create(dirArg: string, idArg: string, providerArg: string) {
  const issuer = opt["issuer-keypair"] ? loadKey(resolve(opt["issuer-keypair"])) : key(MAINNET ? "issuer" : "demo-issuer");
  const evaluator = MAINNET ? cfg.evaluator : key("evaluator").publicKey;
  const provider = pubkeyOrKey(providerArg || "provider-extra");
  if (!MAINNET) await fundDevnet(issuer.publicKey, 0.3);
  const a = evidence(resolve(dirArg)).agreement;
  const id = BigInt(idArg);
  const agreement = P.agreementPda(issuer.publicKey, id);
  const windowEnd = BigInt(Math.ceil(a.windowEnd / 1000));
  const settleHours = Number(opt["settle-hours"]);
  const amountUi = Number(opt.amount ?? (MAINNET ? NaN : 250));
  if (!Number.isFinite(amountUi) || amountUi <= 0) throw new Error("--amount <USDC> is required on mainnet");
  const amount = BigInt(Math.round(amountUi * 1_000_000));
  const termsHash = pod.sha256Json(a);
  const sig = await send(
    [
      P.ensureAtaIx(issuer.publicKey, provider),
      P.createIx({
        issuer: issuer.publicKey,
        id,
        provider,
        evaluator,
        pool: new PublicKey(a.poolAddress),
        termsHash,
        amount,
        windowStart: BigInt(Math.floor(a.windowStart / 1000)),
        windowEnd,
        deadline: windowEnd + BigInt(Math.round(settleHours * 3600)),
      }),
    ],
    issuer,
    [
      `create escrow ${agreement.toBase58()} (id ${id})`,
      `moves ${pod.fmtUsdc(amount)} ${cfg.tokenLabel} from ${P.ata(issuer.publicKey).toBase58()} into vault ${P.vaultPda(agreement).toBase58()}`,
      `provider ${provider.toBase58()}, evaluator ${evaluator.toBase58()}`,
      `window ends ${new Date(Number(windowEnd) * 1000).toISOString()}, settle within ${settleHours} h`,
      `terms hash ${pod.hex(termsHash)}`,
      `rent paid by issuer: agreement ~0.0030 SOL (kept as the receipt), vault ~0.0020 SOL (refunded at settlement)`,
    ],
  );
  if (sig) console.log(`agreement ${agreement.toBase58()} funded, terms ${pod.hex(termsHash)}, tx ${sig}`);
}

async function settle(dirArg: string) {
  const ev = evidence(resolve(dirArg));
  const evaluator = key("evaluator");
  const termsHash = pod.hex(pod.sha256Json(ev.agreement));
  const target = (await P.fetchAgreements(conn)).find((x) => x.termsHash === termsHash && x.state === pod.STATE.FUNDED);
  if (!target) throw new Error(`no funded agreement commits to these terms (${termsHash})`);
  if (!target.evaluator.equals(evaluator.publicKey)) throw new Error("this evaluator is not named by the agreement");
  if (Date.now() / 1000 < target.windowEnd) throw new Error(`window still open until ${new Date(target.windowEnd * 1000).toISOString()}`);
  const outcome = { PASS: pod.OUTCOME.PASS, FAIL: pod.OUTCOME.FAIL, INCONCLUSIVE: pod.OUTCOME.INCONCLUSIVE }[ev.summary.outcome as string];
  if (!outcome) throw new Error(`bad outcome ${ev.summary.outcome}`);
  const evidenceHash = pod.sha256Json(ev);
  const dest = outcome === pod.OUTCOME.PASS ? target.provider : target.issuer;
  const sig = await send(
    [P.ensureAtaIx(evaluator.publicKey, dest, target.mint), P.settleIx(evaluator.publicKey, target.address, target, outcome, evidenceHash)],
    evaluator,
    [
      `settle ${target.address.toBase58()} as ${ev.summary.outcome}`,
      `pays ${pod.fmtUsdc(target.amount)} ${cfg.tokenLabel} to ${outcome === pod.OUTCOME.PASS ? "provider" : "issuer"} ${dest.toBase58()}`,
      `evidence hash ${pod.hex(evidenceHash)}`,
      `the evaluator pays ~0.00204 SOL rent only if the recipient's ${cfg.tokenLabel} account does not exist yet`,
    ],
  );
  if (sig) console.log(`settled ${target.address.toBase58()} ${ev.summary.outcome} evidence ${pod.hex(evidenceHash)} tx ${sig}`);
}

async function settleNote(addr: string, outcomeName: string, notePath: string) {
  const evaluator = key("evaluator");
  const target = (await P.fetchAgreements(conn)).find((x) => x.address.toBase58() === addr);
  if (!target || target.state !== pod.STATE.FUNDED) throw new Error("agreement not found or not funded");
  if (Date.now() / 1000 < target.windowEnd) throw new Error(`window open until ${new Date(target.windowEnd * 1000).toISOString()}`);
  const outcome = { FAIL: pod.OUTCOME.FAIL, INCONCLUSIVE: pod.OUTCOME.INCONCLUSIVE }[outcomeName as "FAIL"];
  if (!outcome) throw new Error("outcome must be FAIL or INCONCLUSIVE");
  const h = pod.sha256Json(JSON.parse(readFileSync(resolve(notePath), "utf8")));
  const sig = await send([P.settleIx(evaluator.publicKey, target.address, target, outcome, h)], evaluator, [
    `settle ${addr} as ${outcomeName} (refund ${pod.fmtUsdc(target.amount)} ${cfg.tokenLabel} to issuer ${target.issuer.toBase58()})`,
    `note hash ${pod.hex(h)}`,
  ]);
  if (sig) console.log(`settled ${addr} ${outcomeName} note ${pod.hex(h)} tx ${sig}`);
}

async function expire(addr: string) {
  const payer = opt["payer-keypair"] ? loadKey(resolve(opt["payer-keypair"])) : key(MAINNET ? "evaluator" : "demo-issuer");
  const target = (await P.fetchAgreements(conn)).find((x) => x.address.toBase58() === addr);
  if (!target || target.state !== pod.STATE.FUNDED) throw new Error("agreement not found or not funded");
  if (Date.now() / 1000 <= target.deadline) throw new Error(`not expired before ${new Date(target.deadline * 1000).toISOString()}`);
  const sig = await send([P.expireIx(payer.publicKey, target.address, target)], payer, [
    `expire ${addr}: refund ${pod.fmtUsdc(target.amount)} ${cfg.tokenLabel} to issuer ${target.issuer.toBase58()}`,
  ]);
  if (sig) console.log(`expired ${addr} tx ${sig}`);
}

async function list() {
  if (!cfg.deployed) {
    const info = await conn.getAccountInfo(cfg.programId);
    if (!info) return console.log(`${CLUSTER}: program ${cfg.programId.toBase58()} is not deployed yet`);
  }
  for (const a of await P.fetchAgreements(conn)) {
    console.log(
      a.address.toBase58(),
      pod.STATE_NAME[a.state],
      pod.OUTCOME_NAME[a.outcome],
      pod.fmtUsdc(a.amount),
      cfg.tokenLabel,
      "pool",
      a.pool.toBase58(),
      "ends",
      new Date(a.windowEnd * 1000).toISOString(),
    );
  }
}

async function version() {
  const payer = MAINNET ? key("deployer").publicKey : key("evaluator").publicKey;
  const tx = new Transaction().add(P.versionIx());
  tx.feePayer = payer;
  tx.recentBlockhash = (await conn.getLatestBlockhash()).blockhash;
  const sim = await conn.simulateTransaction(tx, undefined, false);
  console.log((sim.value.logs ?? []).find((l) => l.includes("proof-of-depth v")) ?? `no version log: ${JSON.stringify(sim.value.err)}`);
}

function keygen() {
  mainnetOnly("keygen");
  mkdirSync(KEYS, { recursive: true, mode: 0o700 });
  for (const name of ["deployer", "program-keypair", "evaluator"]) {
    const p = keyPath(name);
    if (existsSync(p)) {
      console.log(`${name.padEnd(16)} ${loadKey(p).publicKey.toBase58()} (exists)`);
      continue;
    }
    const k = Keypair.generate();
    writeFileSync(p, JSON.stringify(Array.from(k.secretKey)), { mode: 0o600, flag: "wx" });
    console.log(`${name.padEnd(16)} ${k.publicKey.toBase58()} (new)`);
  }
}

async function pubkeys() {
  const names = MAINNET ? ["deployer", "program-keypair", "evaluator"] : ["demo-issuer", "evaluator"];
  for (const n of names) {
    if (!existsSync(keyPath(n))) {
      console.log(`${n.padEnd(16)} (missing)`);
      continue;
    }
    const pk = loadKey(keyPath(n)).publicKey;
    console.log(`${n.padEnd(16)} ${pk.toBase58()} ${sol(await conn.getBalance(pk))}`);
  }
}

// ---- devnet-only demo helpers ------------------------------------------------------------------------------------
const FIXTURES = [
  { name: "ta", dir: resolve(ROOT, "data/replay/ta-180m"), provider: "provider-ta", id: 1n },
  { name: "town", dir: resolve(ROOT, "data/replay/town-180m"), provider: "provider-town", id: 2n },
];

async function demo() {
  devnetOnly("demo");
  const issuer = key("demo-issuer");
  const evaluator = key("evaluator");
  await fundDevnet(issuer.publicKey, 0.5);
  await fundDevnet(evaluator.publicKey, 0.1);
  console.log("faucet", await send(P.faucetIxs(issuer.publicKey), issuer, []));
  for (const fx of FIXTURES) {
    const provider = key(fx.provider);
    const a = evidence(fx.dir).agreement;
    const agreement = P.agreementPda(issuer.publicKey, fx.id);
    if (await conn.getAccountInfo(agreement)) {
      console.log(`${fx.name}: agreement exists ${agreement.toBase58()}`);
      continue;
    }
    const windowEnd = BigInt(Math.ceil(a.windowEnd / 1000));
    const sig = await send(
      [
        P.ensureAtaIx(issuer.publicKey, provider.publicKey),
        P.createIx({
          issuer: issuer.publicKey,
          id: fx.id,
          provider: provider.publicKey,
          evaluator: evaluator.publicKey,
          pool: new PublicKey(a.poolAddress),
          termsHash: pod.sha256Json(a),
          amount: 250_000_000n,
          windowStart: BigInt(Math.floor(a.windowStart / 1000)),
          windowEnd,
          deadline: windowEnd + 2n * 86400n,
        }),
      ],
      issuer,
      [],
    );
    console.log(`${fx.name}: agreement ${agreement.toBase58()} funded, tx ${sig}`);
  }
}

async function main() {
  const [cmd, a1, a2, a3] = positionals;
  console.error(`[${CLUSTER}] program ${cfg.programId.toBase58()} via ${hostOf(RPC)}`);
  if (cmd === "keygen") return keygen();
  await checkCluster();
  switch (cmd) {
    case "list":
      return list();
    case "version":
      return version();
    case "pubkeys":
      return pubkeys();
    case "deploy-plan":
      await deployPlan();
      return;
    case "deploy":
      return deploy();
    case "verify-deploy":
      return verifyDeploy();
    case "set-upgrade-authority":
      return setUpgradeAuthority(a1);
    case "create":
      return create(a1, a2, a3);
    case "settle":
      return settle(a1);
    case "settle-note":
      return settleNote(a1, a2, a3);
    case "expire":
      return expire(a1);
    case "init-faucet": {
      devnetOnly(cmd);
      const f = devnetFunder();
      if (await conn.getAccountInfo(P.testMint())) return console.log("faucet already initialized:", P.testMint().toBase58());
      console.log("init faucet", await send([P.initFaucetIx(f.publicKey)], f, []), "mint", P.testMint().toBase58());
      return;
    }
    case "faucet": {
      devnetOnly(cmd);
      const who = key(a1 || "demo-issuer");
      console.log("faucet", await send(P.faucetIxs(who.publicKey), who, []));
      return;
    }
    case "demo":
      return demo();
    default:
      console.log("usage: see the header of scripts/pod.ts (list | version | keygen | pubkeys | deploy-plan | deploy | verify-deploy |");
      console.log("       set-upgrade-authority | create | settle | settle-note | expire | init-faucet | faucet | demo) [--cluster …] [--yes]");
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

