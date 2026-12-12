// Devnet operations for Proof of Depth.
//   npx tsx scripts/devnet.ts init-faucet
//   npx tsx scripts/devnet.ts demo                 # create the two demo agreements bound to the 180-minute captures
//   npx tsx scripts/devnet.ts settle <fixture-dir> # evaluator: verify evidence and settle the matching agreement
//   npx tsx scripts/devnet.ts list
// Keys live in ../.keys (gitignored). Nothing here touches mainnet.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction, LAMPORTS_PER_SOL } from "@solana/web3.js";
import * as pod from "../src/lib/pod.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const KEYS = resolve(ROOT, ".keys");
const conn = new Connection(process.env.SOLANA_RPC_URL || pod.DEVNET_RPC, "confirmed");

function loadKey(path: string): Keypair {
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
}
function key(name: string): Keypair {
  const p = resolve(KEYS, `${name}.json`);
  if (!existsSync(p)) {
    const k = Keypair.generate();
    writeFileSync(p, JSON.stringify(Array.from(k.secretKey)), { mode: 0o600 });
    console.log(`created ${name}: ${k.publicKey.toBase58()}`);
    return k;
  }
  return loadKey(p);
}
const funder = () => loadKey(process.env.FUNDER_KEYPAIR || resolve(ROOT, "../quantum-solana/.keys/deployer.json"));

async function send(ixs: any[], payer: Keypair, extra: Keypair[] = []): Promise<string> {
  const tx = new Transaction().add(...ixs);
  return sendAndConfirmTransaction(conn, tx, [payer, ...extra], { commitment: "confirmed" });
}

async function fund(to: PublicKey, sol: number) {
  const bal = await conn.getBalance(to);
  if (bal >= sol * LAMPORTS_PER_SOL * 0.5) return;
  const f = funder();
  await send([SystemProgram.transfer({ fromPubkey: f.publicKey, toPubkey: to, lamports: Math.round(sol * LAMPORTS_PER_SOL) })], f);
}

function evidence(dir: string): any {
  return JSON.parse(readFileSync(resolve(dir, "evidence.json"), "utf8"));
}

const FIXTURES = [
  { name: "ta", dir: resolve(ROOT, "data/replay/ta-180m"), provider: "provider-ta", id: 1n },
  { name: "town", dir: resolve(ROOT, "data/replay/town-180m"), provider: "provider-town", id: 2n },
];

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "init-faucet") {
    const f = funder();
    if (await conn.getAccountInfo(pod.testMint())) return console.log("faucet already initialized:", pod.testMint().toBase58());
    console.log("init faucet", await send([pod.initFaucetIx(f.publicKey)], f), "mint", pod.testMint().toBase58());
    return;
  }
  if (cmd === "demo") {
    const issuer = key("demo-issuer");
    const evaluator = key("evaluator");
    await fund(issuer.publicKey, 0.5);
    await fund(evaluator.publicKey, 0.1);
    console.log("faucet", await send(pod.faucetIxs(issuer.publicKey), issuer));
    for (const fx of FIXTURES) {
      const provider = key(fx.provider);
      const ev = evidence(fx.dir);
      const a = ev.agreement;
      const agreement = pod.agreementPda(issuer.publicKey, fx.id);
      if (await conn.getAccountInfo(agreement)) {
        console.log(`${fx.name}: agreement exists ${agreement.toBase58()}`);
        continue;
      }
      const windowStart = BigInt(Math.floor(a.windowStart / 1000));
      const windowEnd = BigInt(Math.ceil(a.windowEnd / 1000));
      const sig = await send(
        [
          pod.ensureAtaIx(issuer.publicKey, provider.publicKey),
          pod.createIx({
            issuer: issuer.publicKey,
            id: fx.id,
            provider: provider.publicKey,
            evaluator: evaluator.publicKey,
            pool: new PublicKey(a.poolAddress),
            termsHash: pod.sha256Json(a),
            amount: 250_000_000n, // 250 test USDC
            windowStart,
            windowEnd,
            deadline: windowEnd + 2n * 86400n,
          }),
        ],
        issuer,
      );
      console.log(`${fx.name}: agreement ${agreement.toBase58()} funded, tx ${sig}`);
    }
    return;
  }
  if (cmd === "create") {
    // create one escrow for a running capture: devnet.ts create <capture-dir> <id> <provider-key-name>
    const [, dirArg, idArg, provName] = process.argv.slice(2);
    const issuer = key("demo-issuer");
    const evaluator = key("evaluator");
    const provider = key(provName || "provider-extra");
    await fund(issuer.publicKey, 0.3);
    const a = evidence(resolve(dirArg)).agreement;
    const id = BigInt(idArg);
    const agreement = pod.agreementPda(issuer.publicKey, id);
    const windowEnd = BigInt(Math.ceil(a.windowEnd / 1000));
    const sig = await send(
      [
        pod.ensureAtaIx(issuer.publicKey, provider.publicKey),
        pod.createIx({
          issuer: issuer.publicKey,
          id,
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
    );
    console.log(`agreement ${agreement.toBase58()} funded, terms ${pod.hex(pod.sha256Json(a))}, tx ${sig}`);
    return;
  }
  if (cmd === "settle") {
    const dir = resolve(arg);
    const ev = evidence(dir);
    const evaluator = key("evaluator");
    const termsHash = pod.hex(pod.sha256Json(ev.agreement));
    const all = await pod.fetchAgreements(conn);
    const target = all.find((x) => x.termsHash === termsHash && x.state === pod.STATE.FUNDED);
    if (!target) throw new Error(`no funded agreement commits to these terms (${termsHash})`);
    if (!target.evaluator.equals(evaluator.publicKey)) throw new Error("this evaluator is not named by the agreement");
    if (Date.now() / 1000 < target.windowEnd) throw new Error(`window still open until ${new Date(target.windowEnd * 1000).toISOString()}`);
    const outcome = { PASS: pod.OUTCOME.PASS, FAIL: pod.OUTCOME.FAIL, INCONCLUSIVE: pod.OUTCOME.INCONCLUSIVE }[ev.summary.outcome as string];
    if (!outcome) throw new Error(`bad outcome ${ev.summary.outcome}`);
    const evidenceHash = pod.sha256Json(ev);
    const sig = await send([pod.settleIx(evaluator.publicKey, target.address, target, outcome, evidenceHash)], evaluator);
    console.log(`settled ${target.address.toBase58()} ${ev.summary.outcome} evidence ${pod.hex(evidenceHash)} tx ${sig}`);
    return;
  }
  if (cmd === "settle-note") {
    // evaluator settles with a note instead of a measurement report: devnet.ts settle-note <agreement> <INCONCLUSIVE|FAIL> <note.json>
    const [, addr, outcomeName, notePath] = process.argv.slice(2);
    const evaluator = key("evaluator");
    const target = (await pod.fetchAgreements(conn)).find((x) => x.address.toBase58() === addr);
    if (!target || target.state !== pod.STATE.FUNDED) throw new Error("agreement not found or not funded");
    if (Date.now() / 1000 < target.windowEnd) throw new Error(`window open until ${new Date(target.windowEnd * 1000).toISOString()}`);
    const outcome = { FAIL: pod.OUTCOME.FAIL, INCONCLUSIVE: pod.OUTCOME.INCONCLUSIVE }[outcomeName as "FAIL"];
    const h = pod.sha256Json(JSON.parse(readFileSync(resolve(notePath), "utf8")));
    const sig = await send([pod.settleIx(evaluator.publicKey, target.address, target, outcome, h)], evaluator);
    console.log(`settled ${addr} ${outcomeName} note ${pod.hex(h)} tx ${sig}`);
    return;
  }
  if (cmd === "list") {
    for (const a of await pod.fetchAgreements(conn)) {
      console.log(a.address.toBase58(), pod.STATE_NAME[a.state], pod.OUTCOME_NAME[a.outcome], pod.fmtUsdc(a.amount), "pool", a.pool.toBase58(), "ends", new Date(a.windowEnd * 1000).toISOString());
    }
    return;
  }
  console.log("usage: init-faucet | demo | settle <dir> | list");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
