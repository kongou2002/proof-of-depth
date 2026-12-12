import { useCallback, useEffect, useMemo, useState } from "react";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import * as pod from "./lib/pod";
import { CLUSTERS, explorer, type ClusterConfig } from "./lib/clusters";
import { connFor, podFor, useCluster } from "./lib/cluster-context";
import { DepthChart, chartDomain, type Point } from "./components/DepthChart";

// ---- published measurement data (web/public/data, written by packages/measure publish) ----
export interface FixtureIndex {
  fixture: string;
  label: string;
  poolAddress: string;
  baseSymbol: string;
  quoteSymbol: string;
  tvlUsd: number | null;
  volume24hUsd: number | null;
  sellSizeUi: number | string;
  outcome: "PASS" | "FAIL" | "INCONCLUSIVE";
  coveragePct: number;
  passRatePct: number | null;
  evidenceHash: string;
  termsHash: string;
  windowStart: number;
  windowEnd: number;
  updatedAt: number;
  provisional: boolean;
}

const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const short = (s: string, n = 4) => (s.length > 2 * n + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);
const usd = (v: number | null | undefined) =>
  v == null ? "—" : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(0)}`;
const ago = (ms: number) => {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  return s < 90 ? `${Math.round(s)}s ago` : s < 5400 ? `${Math.round(s / 60)}m ago` : `${(s / 3600).toFixed(1)}h ago`;
};
const qty = (v: number | string) => {
  const n = Number(v);
  return !isFinite(n) ? String(v) : n >= 1e9 ? `${+(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n.toLocaleString("en-US");
};
const outcomeClass = (o: string) => (o === "PASS" ? "pass" : o === "FAIL" ? "fail" : "pending");

function Attribution() {
  return (
    <span className="attr">
      Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>
    </span>
  );
}

function useJson<T>(url: string | null): { data: T | null; text: string | null; error: string | null } {
  const [state, set] = useState<{ data: T | null; text: string | null; error: string | null }>({ data: null, text: null, error: null });
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch(url, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        const text = await r.text();
        if (live) set({ data: JSON.parse(text), text, error: null });
      })
      .catch((e) => live && set({ data: null, text: null, error: String(e.message || e) }));
    return () => {
      live = false;
    };
  }, [url]);
  return state;
}

// ---- fixture detail: evidence, chart, verification ----
function FixtureDetail({ fx, onchain, domain, cfg = CLUSTERS.devnet }: { fx: FixtureIndex; onchain?: pod.AgreementInfo; domain?: [number, number]; cfg?: ClusterConfig }) {
  const EXPLORER = (kind: "tx" | "address", v: string) => explorer(cfg, kind, v);
  const P = podFor(cfg.name);
  const ev = useJson<any>(`./data/${fx.fixture}/evidence.json`);
  const series = useJson<{ points?: Point[] } | Point[]>(`./data/${fx.fixture}/series.json`);
  const points: Point[] = useMemo(() => {
    const s = series.data;
    if (Array.isArray(s)) return s;
    if (s && Array.isArray(s.points)) return s.points;
    if (ev.data?.observations) return ev.data.observations;
    return [];
  }, [series.data, ev.data]);
  const [verify, setVerify] = useState<{ terms: boolean; evidence: boolean | null; computed: string } | null>(null);
  useEffect(() => setVerify(null), [fx.fixture, onchain?.address.toBase58()]);
  const [settleSig, setSettleSig] = useState<string | null>(null);
  useEffect(() => {
    setSettleSig(null);
    if (!onchain || onchain.state === pod.STATE.FUNDED) return;
    connFor(cfg.name).getSignaturesForAddress(onchain.address, { limit: 5 }).then((s) => setSettleSig(s.find((x) => !x.err)?.signature ?? null), () => {});
  }, [onchain?.address.toBase58(), onchain?.state]);

  const runVerify = () => {
    if (!ev.data) return;
    const evidenceHash = pod.hex(pod.sha256Json(ev.data));
    const termsHash = pod.hex(pod.sha256Json(ev.data.agreement));
    setVerify({
      terms: onchain ? onchain.termsHash === termsHash : termsHash === fx.termsHash,
      evidence: onchain ? (onchain.state === pod.STATE.FUNDED ? null : onchain.evidenceHash === evidenceHash) : evidenceHash === fx.evidenceHash,
      computed: evidenceHash,
    });
  };

  const a = ev.data?.agreement;
  const s = ev.data?.summary;
  return (
    <div className="pane">
      <header>
        <h2>
          {fx.baseSymbol}/{fx.quoteSymbol}
        </h2>
        <span className="muted num">{short(fx.poolAddress, 6)}</span>
        <span className={`badge ${outcomeClass(fx.outcome)}`}>{fx.provisional ? `${fx.outcome} · provisional` : fx.outcome}</span>
        <span className="spacer" />
        <Attribution />
      </header>
      <div className="kpis">
        <div className="kpi">
          <div className="label">Sell size</div>
          <div className="v">
            {qty(fx.sellSizeUi)} <span className="muted" style={{ fontSize: 13 }}>{fx.baseSymbol}</span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">Impact ceiling</div>
          <div className="v">{a ? `${a.maxShortfallBps} bps` : "—"}</div>
        </div>
        <div className="kpi">
          <div className="label">Coverage · need {a?.minCoveragePct ?? "—"}%</div>
          <div className={`v ${s && a && s.coveragePct >= a.minCoveragePct ? "up" : "warn"}`}>{s ? `${s.coveragePct.toFixed(1)}%` : "—"}</div>
        </div>
        <div className="kpi">
          <div className="label">Under ceiling · need {a?.minPassRatePct ?? "—"}%</div>
          <div className={`v ${s?.passRatePct != null && a && s.passRatePct >= a.minPassRatePct ? "up" : "down"}`}>
            {s?.passRatePct != null ? `${s.passRatePct.toFixed(1)}%` : "—"}
          </div>
        </div>
      </div>
      <div className="body">
        <div className="label" style={{ marginBottom: 6 }}>
          Modeled price impact of selling {qty(fx.sellSizeUi)} {fx.baseSymbol} into this pool, every {a?.samplingIntervalSeconds ?? 60}s (bps)
        </div>
        <DepthChart points={points} maxBps={a?.maxShortfallBps ?? 500} domain={domain} />
        <div className="muted" style={{ marginTop: 6 }}>
          <span className="up">●</span> under ceiling &nbsp; <span className="down">■</span> over ceiling &nbsp; <span className="warn">▮</span> missing or stale (counts against
          coverage, line breaks) · shortfall = 1 − (1 − f)·R/(R+S), R = live input-token balance, S = sell size, f = declared {a?.feeModel?.bps ?? 100} bps fee ·
          no swap is executed · updated {ago(fx.updatedAt)}
        </div>
      </div>
      <div className="body" style={{ borderTop: "1px solid var(--hairline)" }}>
        <div className="kv">
          <div>Outcome rule</div>
          <div className="num">{s ? `${s.outcome} · ${s.rule} (${s.observed}/${s.expected} samples, ${s.passing} under ceiling)` : "—"}</div>
          <div>TVL · 24h volume</div>
          <div className="num">
            {usd(fx.tvlUsd)} · {usd(fx.volume24hUsd)} <span className="muted">(descriptive only)</span>
          </div>
          <div>Window</div>
          <div className="num">
            {new Date(fx.windowStart).toISOString().replace("T", " ").slice(0, 16)} → {new Date(fx.windowEnd).toISOString().replace("T", " ").slice(0, 16)} UTC
          </div>
          <div>Terms hash</div>
          <div className="hash">{fx.termsHash}</div>
          <div>Evidence hash</div>
          <div className="hash">{fx.evidenceHash}</div>
          {onchain && (
            <>
              <div>Escrow ({cfg.name})</div>
              <div>
                <a href={EXPLORER("address", onchain.address.toBase58())} target="_blank" rel="noreferrer" className="num">
                  {short(onchain.address.toBase58(), 6)}
                </a>{" "}
                · {pod.fmtUsdc(onchain.amount)} {cfg.tokenLabel} · <b>{pod.STATE_NAME[onchain.state]}</b>
                {onchain.state !== pod.STATE.FUNDED && <> · {pod.OUTCOME_NAME[onchain.outcome]}</>} ·{" "}
                <a href={EXPLORER("address", P.vaultPda(onchain.address).toBase58())} target="_blank" rel="noreferrer">
                  vault
                </a>
                {settleSig && (
                  <>
                    {" "}
                    · settlement tx{" "}
                    <a className="num" href={EXPLORER("tx", settleSig)} target="_blank" rel="noreferrer">
                      {short(settleSig, 6)}
                    </a>
                  </>
                )}
              </div>
            </>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
          <button className="btn" onClick={runVerify} disabled={!ev.data}>
            Verify in your browser
          </button>
          <a className="btn" href={`./data/${fx.fixture}/evidence.json`} target="_blank" rel="noreferrer">
            Raw evidence JSON
          </a>
          {verify && (
            <span>
              {onchain ? `vs ${cfg.name} escrow:` : "vs published index:"} terms {verify.terms ? <span className="verify-ok">match ✓</span> : <span className="verify-bad">mismatch ✗</span>} · evidence{" "}
              {verify.evidence === null ? (
                <span className="muted">no evidence attested yet (computed {short(verify.computed, 8)})</span>
              ) : verify.evidence ? (
                <span className="verify-ok">match ✓</span>
              ) : (
                <span className="verify-bad">mismatch ✗</span>
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function useDomain(fixtures: FixtureIndex[]): [number, number] | undefined {
  const [d, setD] = useState<[number, number] | undefined>();
  const key = fixtures.map((f) => f.fixture).join(",");
  useEffect(() => {
    Promise.all(fixtures.map((f) => fetch(`./data/${f.fixture}/series.json`).then((r) => r.json()).catch(() => [])))
      .then((all) => {
        const vals = all.flatMap((s: any) => (Array.isArray(s) ? s : s?.points ?? [])).map((p: Point) => p.shortfallBps).filter((v: any): v is number => v !== null);
        setD(chartDomain(vals, 500));
      });
  }, [key]);
  return d;
}

// ---- overview ----
function Overview({ index, agreements, go }: { index: FixtureIndex[]; agreements: pod.AgreementInfo[]; go: (t: string) => void }) {
  const byTerms = new Map(agreements.map((a) => [a.termsHash, a]));
  // The overview always shows the five-slot replay pair; the escrows' real outcomes are summarised from devnet.
  const shown = index.filter((f) => f.fixture.endsWith("-demo"));
  const released = agreements.filter((a) => a.state === pod.STATE.RELEASED).length;
  const refunded = agreements.filter((a) => a.state === pod.STATE.REFUNDED).length;
  const measuring = agreements.filter((a) => a.state === pod.STATE.FUNDED).length;
  const domain = useDomain(shown);
  return (
    <>
      <section className="hero">
        <h1>
          Stop paying market makers for volume. <em>Pay for depth</em> that CoinGecko can see.
        </h1>
        <p>
          Proof of Depth turns a liquidity deal into a contract. A token team escrows the provider's fee on Solana. During the window, the pool's live token balances
          from CoinGecko's onchain API are sampled every minute to model the price impact of an agreed sale. If it stayed under the agreed ceiling in enough
          samples, the escrow pays the provider; if not, the team gets its money back. Every sample, hash and settlement is public.
        </p>
      </section>
      <div className="pane">
        <div className="steps">
          <div className="step">
            <div className="n">01 · AGREE</div>Pool, sell size, impact ceiling, coverage and window are hashed into the escrow.
          </div>
          <div className="step">
            <div className="n">02 · FUND</div>The team locks the fee (test USDC on devnet) in a program-owned vault.
          </div>
          <div className="step">
            <div className="n">03 · MEASURE</div>CoinGecko pool composition is sampled every 60s; missing data counts against the provider.
          </div>
          <div className="step">
            <div className="n">04 · SETTLE</div>The evaluator posts the outcome and evidence hash: pay on PASS, refund on FAIL, once.
          </div>
        </div>
      </div>
      {shown.length > 0 && (
        <div className="note">
          Five-minute replay of live CoinGecko data: two SOL pools with similar TVL and 24h volume, each asked to absorb a sale worth about $1,000 when the
          terms were set. Modeled shortfall stayed under the 500 bps ceiling at sampled times in one pool and not the other.
          {agreements.length > 0 && (
            <>
              {" "}
              On devnet so far: {released} escrow{released === 1 ? "" : "s"} paid the provider, {refunded} refunded the team
              {measuring ? `, ${measuring} still open` : ""}. See Escrows.
            </>
          )}
        </div>
      )}
      <div className="grid2">
        {shown.map((fx) => (
          <FixtureDetail key={fx.fixture} fx={fx} onchain={byTerms.get(fx.termsHash)} domain={domain} />
        ))}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn primary" onClick={() => go("new")}>
          Create an agreement on devnet
        </button>
        <button className="btn" onClick={() => go("agreements")}>
          See all escrows
        </button>
      </div>
    </>
  );
}

// ---- on-chain agreements ----
function MainnetNotDeployed() {
  const { cfg, setCluster } = useCluster();
  return (
    <div className="note mainnet">
      <b>Mainnet is prepared but not deployed yet.</b> The mainnet build (no faucet, Circle USDC only) will live at program{" "}
      <span className="num">{cfg.programId.toBase58()}</span> once the owner runs the reviewed runbook (docs/mainnet-runbook.md) and signs the deploy. Nothing on
      this page can move real funds until then. The judged results are on devnet:{" "}
      <button className="btn" onClick={() => setCluster("devnet")}>
        Show devnet escrows
      </button>
    </div>
  );
}

function Agreements({ index, agreements, reload }: { index: FixtureIndex[]; agreements: pod.AgreementInfo[]; reload: () => void }) {
  const { cfg } = useCluster();
  const EXPLORER = (kind: "tx" | "address", v: string) => explorer(cfg, kind, v);
  const [sel, setSel] = useState<string | null>(null);
  const byTerms = new Map(index.map((f) => [f.termsHash, f]));
  const chosen = agreements.find((a) => a.address.toBase58() === sel) ?? agreements[0];
  const fx = chosen ? byTerms.get(chosen.termsHash) : undefined;
  const now = Date.now() / 1000;
  if (!cfg.deployed) return <MainnetNotDeployed />;
  return (
    <div className="grid3">
      <div className="pane">
        <header>
          <h2>Escrows on {cfg.name}</h2>
          <span className="muted">program</span>
          <a className="num" href={EXPLORER("address", cfg.programId.toBase58())} target="_blank" rel="noreferrer">
            {short(cfg.programId.toBase58(), 6)}
          </a>
          <span className="spacer" />
          <button className="btn" onClick={reload}>
            Refresh
          </button>
        </header>
        <table>
          <thead>
            <tr>
              <th>Escrow</th>
              <th>Pool</th>
              <th className="r">Fee</th>
              <th>Window ends</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {agreements.map((a) => {
              const f = byTerms.get(a.termsHash);
              const status = a.state === pod.STATE.FUNDED ? (now < a.windowEnd ? "MEASURING" : "AWAITING SETTLEMENT") : pod.OUTCOME_NAME[a.outcome];
              return (
                <tr key={a.address.toBase58()} className={`row ${chosen?.address.equals(a.address) ? "sel" : ""}`} onClick={() => setSel(a.address.toBase58())}>
                  <td className="num">{short(a.address.toBase58(), 5)}</td>
                  <td>{f ? `${f.baseSymbol}/${f.quoteSymbol}` : <span className="num muted">{short(a.pool.toBase58(), 5)}</span>}</td>
                  <td className="r num">{pod.fmtUsdc(a.amount)}</td>
                  <td className="num">{new Date(a.windowEnd * 1000).toISOString().replace("T", " ").slice(0, 16)}</td>
                  <td>
                    <span className={`badge ${status === "PASS" ? "pass" : status === "FAIL" || status === "EXPIRED" ? "fail" : "pending"}`}>{status}</span>
                  </td>
                </tr>
              );
            })}
            {agreements.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  {cfg.name === "devnet" ? "Loading escrows from devnet…" : "No escrows on mainnet yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
        {chosen && (
          <div className="pane">
            <header>
              <h2>Escrow {short(chosen.address.toBase58(), 5)}</h2>
            </header>
            <div className="body kv">
              <div>Issuer</div>
              <a className="num" href={EXPLORER("address", chosen.issuer.toBase58())} target="_blank" rel="noreferrer">
                {short(chosen.issuer.toBase58(), 6)}
              </a>
              <div>Provider</div>
              <a className="num" href={EXPLORER("address", chosen.provider.toBase58())} target="_blank" rel="noreferrer">
                {short(chosen.provider.toBase58(), 6)}
              </a>
              <div>Evaluator</div>
              <span className="num">{short(chosen.evaluator.toBase58(), 6)}</span>
              <div>Pool</div>
              <span className="num">{short(chosen.pool.toBase58(), 6)}</span>
              <div>Fee</div>
              <span className="num">
                {pod.fmtUsdc(chosen.amount)} {cfg.tokenLabel}
              </span>
              <div>Settle by</div>
              <span className="num">{new Date(chosen.deadline * 1000).toISOString().replace("T", " ").slice(0, 16)} UTC</span>
              <div>Terms hash</div>
              <span className="hash">{chosen.termsHash}</span>
              <div>Evidence hash</div>
              <span className="hash">{chosen.state === pod.STATE.FUNDED ? "—" : chosen.evidenceHash}</span>
            </div>
          </div>
        )}
      </div>
      {fx && chosen && (
        <div style={{ gridColumn: "1 / -1" }}>
          <FixtureDetail fx={fx} onchain={chosen} cfg={cfg} />
        </div>
      )}
    </div>
  );
}

// ---- create ----
interface PoolMeta {
  dex: string;
  baseMint: string;
  quoteMint: string;
  baseSymbol: string;
  quoteSymbol: string;
  baseDecimals: number;
  reserveUsd: number;
  basePriceUsd: number;
}

async function poolMeta(addr: string): Promise<PoolMeta> {
  // keyless GeckoTerminal (CoinGecko's onchain data) for the form preview; the evaluator measures with the Pro API
  const r = await fetch(`https://api.geckoterminal.com/api/v2/networks/solana/pools/${addr}?include=base_token,quote_token,dex`);
  if (!r.ok) throw new Error(`pool lookup failed (${r.status})`);
  const j = await r.json();
  const rel = j.data.relationships;
  const inc: any[] = j.included || [];
  const tok = (id: string) => inc.find((x) => x.id === id)?.attributes;
  const base = tok(rel.base_token.data.id);
  const quote = tok(rel.quote_token.data.id);
  return {
    dex: rel.dex.data.id,
    baseMint: base.address,
    quoteMint: quote.address,
    baseSymbol: base.symbol,
    quoteSymbol: quote.symbol,
    baseDecimals: base.decimals,
    reserveUsd: Number(j.data.attributes.reserve_in_usd),
    basePriceUsd: Number(j.data.attributes.base_token_price_usd),
  };
}

function CreateAgreement({ index, onCreated }: { index: FixtureIndex[]; onCreated: () => void }) {
  const { connection } = useConnection();
  const { cfg, pod: P } = useCluster();
  const EXPLORER = (kind: "tx" | "address", v: string) => explorer(cfg, kind, v);
  const mainnet = cfg.name === "mainnet-beta";
  const [realFunds, setRealFunds] = useState(false);
  const wallet = useWallet();
  const [pool, setPool] = useState(index.find((f) => f.outcome === "PASS")?.poolAddress ?? "");
  const [meta, setMeta] = useState<PoolMeta | null>(null);
  const [metaErr, setMetaErr] = useState<string | null>(null);
  const [sellUsd, setSellUsd] = useState(1000);
  const [maxBps, setMaxBps] = useState(500);
  const [minutes, setMinutes] = useState(60);
  const [fee, setFee] = useState(100);
  const [provider, setProvider] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<{ text: string; sig?: string; err?: boolean }[]>([]);
  const evaluator = cfg.evaluator;

  useEffect(() => {
    setMeta(null);
    setMetaErr(null);
    if (pool.length < 32) return;
    poolMeta(pool).then(setMeta, (e) => setMetaErr(String(e.message || e)));
  }, [pool]);

  const sendTx = useCallback(
    async (ixs: TransactionInstruction[], label: string) => {
      if (!wallet.publicKey || !wallet.sendTransaction) throw new Error("connect a wallet first");
      const tx = new Transaction().add(...ixs);
      const sig = await wallet.sendTransaction(tx, connection);
      const conf = await connection.confirmTransaction(sig, "confirmed");
      if (conf.value.err) throw new Error(`Transaction failed on ${cfg.name}: ${JSON.stringify(conf.value.err)}`);
      setLog((l) => [...l, { text: label, sig }]);
      return sig;
    },
    [wallet, connection, cfg.name],
  );

  const faucet = async () => {
    setBusy("faucet");
    try {
      await sendTx(P.faucetIxs(wallet.publicKey!), "Minted 1,000 test USDC to your wallet");
    } catch (e: any) {
      setLog((l) => [...l, { text: String(e.message || e), err: true }]);
    }
    setBusy(null);
  };

  const create = async () => {
    if (!meta || !wallet.publicKey) return;
    if (!cfg.deployed || (mainnet && !realFunds)) return;
    const ints = [sellUsd, maxBps, minutes, fee];
    if (!ints.every((v) => Number.isFinite(v) && v > 0) || ![maxBps, minutes, fee].every(Number.isInteger) || maxBps > 10_000) {
      setLog((l) => [...l, { text: "Use positive numbers; ceiling, window and fee must be whole numbers.", err: true }]);
      return;
    }
    setBusy("create");
    try {
      const issuer = wallet.publicKey;
      const id = BigInt(Date.now());
      const agreement = P.agreementPda(issuer, id);
      const now = Math.ceil(Date.now() / 60_000) * 60_000 + 60_000; // next whole minute + 1, so signing does not eat the first slot
      const sellBaseUnits = BigInt(Math.round((sellUsd / meta.basePriceUsd) * 10 ** meta.baseDecimals));
      const terms = {
        agreementId: agreement.toBase58(),
        poolAddress: pool,
        dex: meta.dex,
        baseMint: meta.baseMint,
        quoteMint: meta.quoteMint,
        orientation: "BASE_TO_QUOTE",
        sellSizeBaseUnits: sellBaseUnits.toString(),
        inputDecimals: meta.baseDecimals,
        feeModel: { kind: "FIXED_OUTPUT_HAIRCUT", bps: 100 },
        maxShortfallBps: maxBps,
        minCoveragePct: 80,
        minPassRatePct: 80,
        windowStart: now,
        windowEnd: now + minutes * 60_000,
        samplingIntervalSeconds: 60,
      };
      const providerKey = provider ? new PublicKey(provider) : issuer;
      const memo = new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from(`pod-terms:v1:${pod.canonicalJson(terms)}`) });
      const sig = await sendTx(
        [
          P.ensureAtaIx(issuer, providerKey),
          P.createIx({
            issuer,
            id,
            provider: providerKey,
            evaluator,
            pool: new PublicKey(pool),
            termsHash: pod.sha256Json(terms),
            amount: BigInt(fee) * 1_000_000n,
            windowStart: BigInt(Math.floor(now / 1000)),
            windowEnd: BigInt(Math.ceil(terms.windowEnd / 1000)),
            deadline: BigInt(Math.ceil(terms.windowEnd / 1000) + 86400),
          }),
        ],
        `Escrow ${short(agreement.toBase58(), 5)} funded with ${fee} ${cfg.tokenLabel} (sell size ${qty(Number(sellBaseUnits) / 10 ** meta.baseDecimals)} ${meta.baseSymbol})`,
      );
      // full terms in a second transaction (one transaction cannot hold both): anyone can recompute the stored terms hash
      if (sig) await sendTx([memo], "Terms published in a memo; their SHA-256 equals the escrow's terms hash");
      onCreated();
    } catch (e: any) {
      setLog((l) => [...l, { text: String(e.message || e), err: true }]);
    }
    setBusy(null);
  };

  if (!cfg.deployed) return <MainnetNotDeployed />;
  // rough: half of TVL as the input-side reserve, same fee formula as the evaluator; the evaluator uses live token balances
  const impact = meta ? (1 - 0.99 * (meta.reserveUsd / 2 / (meta.reserveUsd / 2 + sellUsd))) * 10_000 : null;
  return (
    <div className="grid3">
      <div className="pane">
        <header>
          <h2>New liquidity SLA</h2>
          <span className={`badge net ${mainnet ? "main" : ""}`}>{cfg.label}</span>
          <span className="spacer" />
          <WalletMultiButton />
        </header>
        <div className="body form">
          <label className="field" style={{ gridColumn: "1 / -1" }}>
            <span className="label">PumpSwap pool address · funding demo</span>
            <input value={pool} onChange={(e) => setPool(e.target.value.trim())} placeholder="pool address" />
          </label>
          <label className="field">
            <span className="label">Sell size (USD at today's price)</span>
            <input type="number" value={sellUsd} min={10} onChange={(e) => setSellUsd(Number(e.target.value))} />
          </label>
          <label className="field">
            <span className="label">Impact ceiling (bps)</span>
            <input type="number" value={maxBps} min={10} onChange={(e) => setMaxBps(Number(e.target.value))} />
          </label>
          <label className="field">
            <span className="label">Window (minutes)</span>
            <input type="number" value={minutes} min={10} onChange={(e) => setMinutes(Number(e.target.value))} />
          </label>
          <label className="field">
            <span className="label">Provider fee ({cfg.tokenLabel})</span>
            <input type="number" value={fee} min={1} onChange={(e) => setFee(Number(e.target.value))} />
          </label>
          <label className="field" style={{ gridColumn: "span 2" }}>
            <span className="label">Provider wallet (blank = yourself)</span>
            <input value={provider} onChange={(e) => setProvider(e.target.value.trim())} placeholder="provider address" />
          </label>
        </div>
        <div className="body" style={{ borderTop: "1px solid var(--hairline)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {cfg.faucet && (
            <button className="btn" onClick={faucet} disabled={!wallet.connected || !!busy}>
              {busy === "faucet" ? "Minting…" : "1 · Get 1,000 test USDC"}
            </button>
          )}
          {mainnet && cfg.deployed && (
            <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={realFunds} onChange={(e) => setRealFunds(e.target.checked)} />
              I understand this locks {fee} real USDC until the window ends and the evaluator settles.
            </label>
          )}
          <button
            className="btn primary"
            onClick={create}
            disabled={!cfg.deployed || (mainnet && !realFunds) || !wallet.connected || !meta || meta.dex !== "pumpswap" || !!busy}
          >
            {busy === "create" ? "Creating…" : cfg.faucet ? "2 · Fund escrow" : `Fund escrow with ${fee} USDC`}
          </button>
          <span className="muted">
            {mainnet ? "Mainnet: real SOL for fees and real USDC for the fee." : "Needs a little devnet SOL for fees (faucet.solana.com)."}
          </span>
        </div>
        {log.length > 0 && (
          <div className="body" style={{ borderTop: "1px solid var(--hairline)" }}>
            {log.map((l, i) => (
              <div key={i} className={l.err ? "down" : ""}>
                {l.text}{" "}
                {l.sig && (
                  <a href={EXPLORER("tx", l.sig)} target="_blank" rel="noreferrer" className="num">
                    {short(l.sig, 6)}
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="pane">
        <header>
          <h2>Pool preview</h2>
          <span className="spacer" />
          <Attribution />
        </header>
        <div className="body kv">
          {metaErr && <div className="down" style={{ gridColumn: "1 / -1" }}>{metaErr}</div>}
          {meta ? (
            <>
              <div>Pair</div>
              <div>
                {meta.baseSymbol}/{meta.quoteSymbol}
              </div>
              <div>DEX</div>
              <div className={meta.dex === "pumpswap" ? "" : "down"}>{meta.dex === "pumpswap" ? "PumpSwap (constant product)" : `${meta.dex}: not supported yet`}</div>
              <div>TVL</div>
              <div className="num">{usd(meta.reserveUsd)}</div>
              <div>Rough impact now</div>
              <div className="num">
                {impact != null ? `${impact.toFixed(0)} bps` : "—"} <span className="muted">(TVL estimate; the evaluator uses live token balances)</span>
              </div>
            </>
          ) : (
            !metaErr && <div className="muted" style={{ gridColumn: "1 / -1" }}>Paste a PumpSwap pool address.</div>
          )}
        </div>
        <div className="body note" style={{ margin: 12 }}>
          This form funds a custom test escrow and publishes its terms; the escrow stores only their hash. Automatic measurement and settlement run for the featured
          agreements. If the named evaluator never settles, anyone can refund the issuer after the deadline.
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const { name: cluster, cfg, setCluster } = useCluster();
  const [tab, setTab] = useState(() => (location.hash.replace("#", "") || "overview"));
  const idx = useJson<FixtureIndex[]>("./data/index.json");
  // devnet escrows are always loaded: the overview and the judged results stay visible on either cluster
  const [devnetAgreements, setDevnetAgreements] = useState<pod.AgreementInfo[]>([]);
  const [clusterAgreements, setClusterAgreements] = useState<pod.AgreementInfo[]>([]);
  const [rpcErr, setRpcErr] = useState<string | null>(null);
  const load = useCallback(() => {
    const fail = (e: any) => setRpcErr(`${cluster} RPC: ${String(e?.message || e)}`);
    setRpcErr(null);
    podFor("devnet")
      .fetchAgreements(connFor("devnet"))
      .then((a: pod.AgreementInfo[]) => {
        setDevnetAgreements(a);
        if (cluster === "devnet") setClusterAgreements(a);
      }, fail);
    if (cluster !== "devnet") {
      setClusterAgreements([]);
      if (cfg.deployed) podFor(cluster).fetchAgreements(connFor(cluster)).then(setClusterAgreements, fail);
    }
  }, [cluster, cfg.deployed]);
  useEffect(load, [load]);
  useEffect(() => {
    const on = () => setTab(location.hash.replace("#", "") || "overview");
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = (t: string) => {
    setTab(t);
    location.hash = t;
    window.scrollTo(0, 0);
  };
  const index = idx.data ?? [];
  return (
    <>
      <div className="topbar">
        <div className="brand">
          <img className="mark" src="./brand/mark.svg" width={22} height={22} alt="" />
          <b>Proof of Depth</b>
        </div>
        <span className="cluster-switch" role="group" aria-label="Solana cluster">
          <button className={cluster === "devnet" ? "on" : ""} onClick={() => setCluster("devnet")} title="Judged demo: test USDC">
            DEVNET
          </button>
          <button
            className={cluster === "mainnet-beta" ? "on main" : ""}
            onClick={() => setCluster("mainnet-beta")}
            title={CLUSTERS["mainnet-beta"].deployed ? "Real USDC" : "Prepared, not deployed yet"}
          >
            MAINNET{CLUSTERS["mainnet-beta"].deployed ? "" : " · not deployed"}
          </button>
        </span>
        <nav className="tabs">
          {[
            ["overview", "Overview"],
            ["agreements", "Escrows"],
            ["new", "New agreement"],
          ].map(([k, l]) => (
            <button key={k} className={`tab ${tab === k ? "on" : ""}`} onClick={() => go(k)}>
              {l}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <Attribution />
      </div>
      <main className="page">
        {idx.error && <div className="note down">Could not load measurement data: {idx.error}</div>}
        {rpcErr && <div className="note warn">{rpcErr}</div>}
        {tab === "overview" && <Overview index={index} agreements={devnetAgreements} go={go} />}
        {tab === "agreements" && <Agreements index={index} agreements={clusterAgreements} reload={load} />}
        {tab === "new" && <CreateAgreement index={index} onCreated={load} />}
      </main>
      <footer className="footer">
        <span>
          Liquidity SLAs measured with CoinGecko onchain data, settled by a Solana escrow.{" "}
          {cfg.name === "devnet" ? "Devnet: test funds only." : cfg.deployed ? "Mainnet: real USDC." : "Mainnet: not deployed yet."}
        </span>
        <a href="https://github.com/kongou2002/proof-of-depth" target="_blank" rel="noreferrer">
          Source
        </a>
        <span>Shortfall = 1 − (1 − f)·R/(R+S) on live pool balances, sampled every 60 s.</span>
        <Attribution />
      </footer>
    </>
  );
}
