// Client for the proof-of-depth escrow program on devnet or mainnet. Shared by the web app and the Node scripts.
// Build a client per cluster with `new Pod(CLUSTERS[name])`.
import { PublicKey, SystemProgram, TransactionInstruction, Connection } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction } from "@solana/spl-token";
import { sha256 } from "@noble/hashes/sha256";
import { CLUSTERS, type ClusterConfig } from "./clusters";

export { CLUSTERS, type ClusterConfig, type ClusterName } from "./clusters";
export const DEVNET_RPC = CLUSTERS.devnet.publicRpc;

const IX = { create: 0, settle: 1, expire: 2, version: 3, initFaucet: 4, faucet: 5 } as const;
export const OUTCOME = { NONE: 0, PASS: 1, FAIL: 2, INCONCLUSIVE: 3, EXPIRED: 4 } as const;
export const STATE = { FUNDED: 1, RELEASED: 2, REFUNDED: 3 } as const;
export const OUTCOME_NAME: Record<number, string> = { 0: "PENDING", 1: "PASS", 2: "FAIL", 3: "INCONCLUSIVE", 4: "EXPIRED" };
export const STATE_NAME: Record<number, string> = { 1: "FUNDED", 2: "RELEASED", 3: "REFUNDED" };
export const USDC_DECIMALS = 6;
/** Program-side limits (programs/proof-of-depth/src/lib.rs). */
export const MIN_SETTLE_PERIOD_SECS = 3_600;
export const MAX_DEADLINE_AHEAD_SECS = 366 * 86_400;

const enc = new TextEncoder();

function u64(v: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, v, true);
  return b;
}
function i64(v: bigint): Uint8Array {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigInt64(0, v, true);
  return b;
}
function concat(...parts: Uint8Array[]): Buffer {
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}

/** Canonical JSON (keys sorted by UTF-16 code units), identical to packages/evidence canonicalJson. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (typeof value === "object") {
    const o = value as Record<string, unknown>;
    return "{" + Object.keys(o).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(o[k])).join(",") + "}";
  }
  throw new TypeError("not JSON");
}
export function sha256Json(value: unknown): Uint8Array {
  return sha256(enc.encode(canonicalJson(value)));
}
export function hex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
export function fromHex(h: string): Uint8Array {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
}

export interface CreateArgs {
  issuer: PublicKey;
  id: bigint;
  provider: PublicKey;
  evaluator: PublicKey;
  pool: PublicKey;
  termsHash: Uint8Array;
  amount: bigint;
  windowStart: bigint;
  windowEnd: bigint;
  deadline: bigint;
}

/** Instruction builders and readers bound to one cluster's program id and escrow mint. */
export class Pod {
  readonly programId: PublicKey;
  readonly mint: PublicKey;
  constructor(readonly cfg: ClusterConfig) {
    this.programId = cfg.programId;
    this.mint = cfg.mint;
  }

  /** Devnet only: the program's test-USDC mint PDA. */
  testMint(): PublicKey {
    return PublicKey.findProgramAddressSync([enc.encode("test-usdc")], this.programId)[0];
  }
  mintAuthority(): PublicKey {
    return PublicKey.findProgramAddressSync([enc.encode("mint-authority")], this.programId)[0];
  }
  agreementPda(issuer: PublicKey, id: bigint): PublicKey {
    return PublicKey.findProgramAddressSync([enc.encode("agreement"), issuer.toBytes(), u64(id)], this.programId)[0];
  }
  vaultPda(agreement: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync([enc.encode("vault"), agreement.toBytes()], this.programId)[0];
  }
  ata(owner: PublicKey, mint = this.mint): PublicKey {
    return getAssociatedTokenAddressSync(mint, owner, true);
  }

  createIx(a: CreateArgs): TransactionInstruction {
    const agreement = this.agreementPda(a.issuer, a.id);
    const data = concat(
      new Uint8Array([IX.create]),
      u64(a.id),
      a.provider.toBytes(),
      a.evaluator.toBytes(),
      a.pool.toBytes(),
      a.termsHash,
      u64(a.amount),
      i64(a.windowStart),
      i64(a.windowEnd),
      i64(a.deadline),
    );
    return new TransactionInstruction({
      programId: this.programId,
      data,
      keys: [
        { pubkey: a.issuer, isSigner: true, isWritable: true },
        { pubkey: agreement, isSigner: false, isWritable: true },
        { pubkey: this.vaultPda(agreement), isSigner: false, isWritable: true },
        { pubkey: this.ata(a.issuer), isSigner: false, isWritable: true },
        { pubkey: this.mint, isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
    });
  }

  settleIx(evaluator: PublicKey, agreement: PublicKey, info: AgreementInfo, outcome: number, evidenceHash: Uint8Array): TransactionInstruction {
    return new TransactionInstruction({
      programId: this.programId,
      data: concat(new Uint8Array([IX.settle, outcome]), evidenceHash),
      keys: [
        { pubkey: evaluator, isSigner: true, isWritable: false },
        { pubkey: agreement, isSigner: false, isWritable: true },
        { pubkey: this.vaultPda(agreement), isSigner: false, isWritable: true },
        { pubkey: this.ata(info.provider, info.mint), isSigner: false, isWritable: true },
        { pubkey: this.ata(info.issuer, info.mint), isSigner: false, isWritable: true },
        { pubkey: info.issuer, isSigner: false, isWritable: true },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
    });
  }

  expireIx(caller: PublicKey, agreement: PublicKey, info: AgreementInfo): TransactionInstruction {
    return new TransactionInstruction({
      programId: this.programId,
      data: Buffer.from([IX.expire]),
      keys: [
        { pubkey: caller, isSigner: true, isWritable: false },
        { pubkey: agreement, isSigner: false, isWritable: true },
        { pubkey: this.vaultPda(agreement), isSigner: false, isWritable: true },
        { pubkey: this.ata(info.issuer, info.mint), isSigner: false, isWritable: true },
        { pubkey: info.issuer, isSigner: false, isWritable: true },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
    });
  }

  /** Logs "proof-of-depth vX cluster=…"; simulate it to check which build is deployed. */
  versionIx(): TransactionInstruction {
    return new TransactionInstruction({ programId: this.programId, data: Buffer.from([IX.version]), keys: [] });
  }

  private requireFaucet() {
    if (!this.cfg.faucet) throw new Error(`the ${this.cfg.name} build has no faucet`);
  }

  initFaucetIx(payer: PublicKey): TransactionInstruction {
    this.requireFaucet();
    return new TransactionInstruction({
      programId: this.programId,
      data: Buffer.from([IX.initFaucet]),
      keys: [
        { pubkey: payer, isSigner: true, isWritable: true },
        { pubkey: this.testMint(), isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      ],
    });
  }

  /** Devnet only: creates the caller's test-USDC account if needed and mints 1,000 test USDC into it. */
  faucetIxs(user: PublicKey): TransactionInstruction[] {
    this.requireFaucet();
    const mint = this.testMint();
    const dest = this.ata(user, mint);
    return [
      createAssociatedTokenAccountIdempotentInstruction(user, dest, user, mint),
      new TransactionInstruction({
        programId: this.programId,
        data: Buffer.from([IX.faucet]),
        keys: [
          { pubkey: user, isSigner: true, isWritable: false },
          { pubkey: mint, isSigner: false, isWritable: true },
          { pubkey: dest, isSigner: false, isWritable: true },
          { pubkey: this.mintAuthority(), isSigner: false, isWritable: false },
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        ],
      }),
    ];
  }

  /** Makes sure a party's escrow-mint account exists (payer pays its rent, ~0.00204 SOL, only if missing). */
  ensureAtaIx(payer: PublicKey, owner: PublicKey, mint = this.mint): TransactionInstruction {
    return createAssociatedTokenAccountIdempotentInstruction(payer, this.ata(owner, mint), owner, mint);
  }

  async fetchAgreements(conn: Connection): Promise<AgreementInfo[]> {
    const accs = await conn.getProgramAccounts(this.programId, { filters: [{ dataSize: AGREEMENT_LEN }] });
    return accs
      .map((a) => {
        try {
          return decodeAgreement(a.pubkey, a.account.data);
        } catch {
          return null;
        }
      })
      .filter((x): x is AgreementInfo => x !== null)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
}

/** The devnet client (the default cluster for the demo). */
export const devnet = new Pod(CLUSTERS.devnet);

export interface AgreementInfo {
  address: PublicKey;
  state: number;
  outcome: number;
  id: bigint;
  issuer: PublicKey;
  provider: PublicKey;
  evaluator: PublicKey;
  mint: PublicKey;
  pool: PublicKey;
  termsHash: string;
  evidenceHash: string;
  amount: bigint;
  windowStart: number;
  windowEnd: number;
  deadline: number;
  createdAt: number;
  settledAt: number;
}

export const AGREEMENT_LEN = 304;

export function decodeAgreement(address: PublicKey, d: Uint8Array): AgreementInfo {
  if (d.length !== AGREEMENT_LEN || d[0] !== 0xa6) throw new Error("not an agreement account");
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const key = (o: number) => new PublicKey(d.slice(o, o + 32));
  return {
    address,
    state: d[1],
    outcome: d[2],
    id: v.getBigUint64(8, true),
    issuer: key(16),
    provider: key(48),
    evaluator: key(80),
    mint: key(112),
    pool: key(144),
    termsHash: hex(d.slice(176, 208)),
    evidenceHash: hex(d.slice(208, 240)),
    amount: v.getBigUint64(240, true),
    windowStart: Number(v.getBigInt64(248, true)),
    windowEnd: Number(v.getBigInt64(256, true)),
    deadline: Number(v.getBigInt64(264, true)),
    createdAt: Number(v.getBigInt64(272, true)),
    settledAt: Number(v.getBigInt64(280, true)),
  };
}

export function fmtUsdc(v: bigint): string {
  const whole = v / 1_000_000n;
  const frac = (v % 1_000_000n).toString().padStart(6, "0").slice(0, 2);
  return `${whole.toLocaleString("en-US")}.${frac}`;
}
