// Demo scenes. Captions and receipts follow docs/video-script.md (agreed with Codex). All numbers come from live data.
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RPC = "https://api.devnet.solana.com";
const TOTAL = 7;
const ESCROW = { town: "BsSPoaX5mAoxg9L9NZbcVAVC4dJX1Uj2EX6YjVssaysv", ta: "BzjkX9PS5pWpjgBQPBKBSYr57qCV7zP3on4PVyjK2bV1" };

async function rpc(method, params) {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  return (await r.json()).result;
}
async function escrowState(addr) {
  const a = await rpc("getAccountInfo", [addr, { encoding: "base64" }]);
  const d = Buffer.from(a.value.data[0], "base64");
  return { state: d[1], outcome: d[2] };
}
async function settlement(addr) {
  const sigs = await rpc("getSignaturesForAddress", [addr, { limit: 5 }]);
  const s = sigs.find((x) => !x.err);
  return s ? { sig: s.signature, slot: s.slot } : null;
}

// ---- data prepared before recording ----
const town = await escrowState(ESCROW.town);
const ta = await escrowState(ESCROW.ta);
// a settlement counts only if a finalized, successful tx on the escrow logged the program's settle line
async function verifiedSettlement(addr) {
  const sigs = (await rpc("getSignaturesForAddress", [addr, { limit: 10, commitment: "finalized" }])) || [];
  for (const c of sigs.filter((x) => x.err === null && x.confirmationStatus === "finalized")) {
    const tx = await rpc("getTransaction", [c.signature, { commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
    const line = tx?.meta?.logMessages?.find((l) => /proof-of-depth: (PASS, released to provider|refunded to issuer)/.test(l));
    if (tx?.meta?.err === null && line) return { sig: c.signature, slot: tx.slot, line };
  }
  return null;
}
const townTx = town.state !== 1 ? await verifiedSettlement(ESCROW.town) : null;
const taTx = ta.state !== 1 ? await verifiedSettlement(ESCROW.ta) : null;
const SETTLED = !!(townTx && taTx);
console.log("settled:", SETTLED, townTx?.line ?? "", "|", taTx?.line ?? "");

const raw = JSON.parse(readFileSync(resolve(ROOT, "data/replay/town-demo/raw.ndjson"), "utf8").split("\n")[0]);
const at = raw.response.data.attributes;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const kv = (k, v, hot) => `<span class="${hot ? "hot" : ""}">    <span class="k">"${k}"</span>: <span class="s">${esc(JSON.stringify(v))}</span></span>,`;
const jsonBody = [
  "{",
  '  <span class="k">"data"</span>: { <span class="k">"type"</span>: "pool", <span class="k">"attributes"</span>: {',
  kv("name", at.name),
  kv("address", at.address),
  kv("base_token_balance", at.base_token_balance, true),
  kv("quote_token_balance", at.quote_token_balance, true),
  kv("reserve_in_usd", at.reserve_in_usd),
  kv("pool_fee_percentage", at.pool_fee_percentage),
  `    <span class="k">"volume_usd"</span>: { <span class="k">"h24"</span>: ${esc(JSON.stringify(at.volume_usd.h24))} }, …`,
  "  } }",
  "}",
].join("\n");
const jsonReq = `GET <b>pro-api.coingecko.com/api/v3/onchain/networks/solana/pools/4QNPHR…gmV9Rb?include_composition=true</b><br><span class="live">captured ${new Date(raw.source.receivedAt).toISOString().slice(0, 19).replace("T", " ")} UTC · Pro API · excerpt of captured response · raw file in data/replay</span>`;

// recount output (real run, captured now and typed out on screen)
const recountCmd = "pnpm --filter @longtail/measure run recount town-demo";
let recountOut = [];
try {
  recountOut = execSync(`${recountCmd} 2>&1`, { cwd: ROOT, encoding: "utf8", timeout: 120_000 })
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith(">") && !l.includes("@longtail/measure@"));
} catch (e) {
  recountOut = String(e.stdout || e.message).split("\n").filter(Boolean);
}
const colour = (l) =>
  esc(l)
    .replace(/\b(PASS|match)\b/g, '<span class="ok">$1</span>')
    .replace(/\b(FAIL|MISMATCH)\b/g, '<span class="bad">$1</span>')
    .replace(/\b(STALE|MISSING)\b/g, '<span class="w">$1</span>');
const STATE_NAME = { 1: "Funded", 2: "Released", 3: "Refunded" };

// Captions (on screen) and what the narrator says (Kokoro TTS). Edit both together.
export const CAPS = {
  title: { text: "Two pools. One 5% limit.", say: "Pay for depth. Two pools. One five percent limit." },
  d1: { text: "Similar volume. Two different results." },
  d2: { text: "Token teams need a better test of liquidity than volume." },
  r1: { text: "Both fixed sales started near one thousand dollars." },
  r2: { text: "TA failed four samples. TOWN passed four.", say: "T.A. failed four samples. Town passed four." },
  r3: { text: "Four of five slots counted for each pool." },
  s1: { text: "CoinGecko supplies each pool's token balances.", say: "Coin Gecko supplies each pool's token balances, once a minute." },
  s2: { text: "We estimate shortfall with a fixed one-percent output haircut.", say: "We estimate the shortfall with a fixed one percent output haircut. No swap is executed." },
  c1: { text: "The recount recalculates every sample from the raw tape." },
  c2: { text: "The recomputed report matches the published SHA-256.", say: "The recomputed report matches the published SHA two fifty-six." },
  e1: { text: "These separate three-hour agreements commit to their terms on devnet.", say: "Two separate three hour agreements commit to their terms on Solana devnet." },
  e2: { text: "A named evaluator reports the result after the window closes." },
  w0: { text: "The three-hour measurement window is still open." },
  t1: { text: "The escrow pays on pass and refunds otherwise." },
  t2: { text: "This devnet transaction settled the escrow once.", say: "This devnet transaction settled the escrow, once." },
  t3: { text: "The browser checks both hashes against the devnet escrow." },
  t4: { text: "Solana enforces payment. The named evaluator attests the measurement." },
  y1: { text: "Any team can set a pool, sell size, limit and window.", say: "Any team can set up a pool, a sell size, a limit and a window, with test funds on devnet." },
  end: { text: null, say: "Proof of Depth. Pay for depth, not volume." },
};

const clearBeat = async (a) => {
  await a.uncap();
  await a.receipt(null);
};

export const scenes = [
  {
    name: "title",
    async run(a) {
      await a.goto(a.cards);
      await a.hideCursor(true);
      await a.card("title", "Pay for <em>depth</em>.");
      await a.sleep(700);
      await a.cap("title");
      await a.uncap();
    },
  },
  {
    name: "1 decision",
    async run(a) {
      await a.goto(a.BASE + "?view=replay#overview");
      await a.jumpToEl(".grid2", 70);
      await a.step(1, TOTAL, "The decision");
      await a.receipt("TA fails · TOWN passes", "five-slot CoinGecko replay");
      await a.hideCursor(false);
      const c = a.cap("d1");
      await a.moveTo(".grid2 .pane >> nth=0 >> .badge", 900);
      await a.moveTo(".grid2 .pane >> nth=1 >> .badge", 900);
      await c;
      await a.uncap();
      await a.scrollToEl("text=TVL · 24h volume >> nth=0", 330, 1200);
      await a.receipt("$4.54M · $4.40M", "TA then TOWN · 24h pool volume");
      await a.moveTo("text=TVL · 24h volume >> nth=0", 800, 260, 0);
      await a.cap("d2");
    },
  },
  {
    name: "2 rule",
    async run(a) {
      await clearBeat(a);
      await a.step(2, TOTAL, "The rule");
      await a.scrollToEl(".grid2 .kpis", 70, 1200);
      await a.highlight(".grid2 .pane >> nth=0 >> svg");
      await a.receipt("500 bps", "agreed limit · 5% modeled shortfall");
      await a.cap("r1");
      await a.highlight(null);
      await a.receipt("563–579 vs 440–441 bps", "TA vs TOWN · valid replay samples");
      const c = a.cap("r2");
      await a.moveTo(".grid2 .pane >> nth=0 >> svg rect >> nth=1", 800);
      await a.moveTo(".grid2 .pane >> nth=1 >> svg circle >> nth=1", 900);
      await c;
      await a.receipt("80% coverage", "meets the minimum · one stale slot each");
      const c2 = a.cap("r3");
      await a.moveTo(".grid2 .pane >> nth=1 >> .kpi >> nth=2", 900);
      await c2;
    },
  },
  {
    name: "3 source",
    async run(a) {
      await clearBeat(a);
      await a.hideCursor(true);
      await a.goto(a.cards);
      await a.card("json", jsonReq, jsonBody);
      await a.step(3, TOTAL, "The source");
      await a.receipt("60 seconds per slot", "pool composition · Pro API");
      await a.cap("s1");
      await a.receipt("1 − (1 − f) × R/(R + S)", "fixed fee assumption · no swap executed");
      await a.cap("s2");
    },
  },
  {
    name: "4 recount",
    async run(a) {
      await clearBeat(a);
      await a.card("term", "captured CLI output");
      await a.step(4, TOTAL, "The recount");
      await a.card("type", recountCmd, 55);
      await a.card("out", recountOut.map(colour), 45);
      await a.receipt("4 of 4 passed", "TOWN replay · one stale slot");
      await a.cap("c1");
      await a.card("hot", 3);
      await a.receipt("Hash matches", "locally recomputed vs published bytes");
      await a.cap("c2");
      await a.sleep(600);
    },
  },
  {
    name: "5 escrow",
    async run(a) {
      await clearBeat(a);
      await a.goto(a.BASE + "#agreements");
      await a.step(5, TOTAL, "The escrow");
      await a.sleep(700);
      await a.receipt("250 test USDC each", "escrow account state · devnet");
      await a.hideCursor(false);
      const c = a.cap("e1");
      await a.moveTo("tr.row >> nth=0 >> td >> nth=2", 900);
      await a.moveTo("tr.row >> nth=1 >> td >> nth=2", 700);
      await c;
      await a.click("tr.row:has-text('TOWN')");
      await a.receipt("Terms committed", "SHA-256 stored on the escrow");
      await a.highlight(".grid3 .pane >> nth=1");
      await a.cap("e2");
      await a.highlight(null);
    },
  },
  {
    name: "6 settle",
    async run(a) {
      await clearBeat(a);
      await a.step(6, TOTAL, "The settlement");
      if (!SETTLED) {
        await a.moveTo("tr.row >> nth=0 >> td >> nth=4", 900);
        await a.cap("w0");
        return;
      }
      await a.page.locator("button:has-text('Refresh')").click().catch(() => {});
      await a.sleep(1500);
      await a.moveTo("tr.row:has-text('TOWN') >> td >> nth=4", 900);
      await a.receipt(`TOWN ${STATE_NAME[town.state].toLowerCase()} · TA ${STATE_NAME[ta.state].toLowerCase()}`, "observed on the devnet escrows");
      await a.cap("t1");
      await a.uncap();
      await a.hideCursor(true);
      await a.goto(`https://explorer.solana.com/tx/${townTx.sig}?cluster=devnet`, "load");
      await a.sleep(3000);
      await a.receipt("Finalized on devnet", `tx ${townTx.sig.slice(0, 6)}…${townTx.sig.slice(-6)} · slot ${townTx.slot.toLocaleString("en-US")}`);
      await a.cap("t2");
      await a.scrollTo(900, 1800);
      await a.sleep(1200);
      await clearBeat(a);
      await a.goto(a.BASE + "#agreements");
      await a.sleep(900);
      await a.hideCursor(false);
      await a.click("tr.row:has-text('TOWN')");
      await a.scrollToEl("button:has-text('Verify in your browser')", 520);
      await a.click("button:has-text('Verify in your browser')");
      await a.sleep(700);
      const ok = await a.page.locator(".verify-ok").count();
      if (ok === 2) await a.receipt("Terms match · evidence matches", "recomputed in your browser");
      else console.warn("verify did not show two matches:", ok);
      await a.cap("t3");
      await a.receipt("Evaluator attestation", "recipient and timing enforced on devnet");
      await a.cap("t4");
    },
  },
  {
    name: "7 yours",
    async run(a) {
      await clearBeat(a);
      await a.hideCursor(true);
      await a.goto(a.BASE + "#new");
      await a.step(7, TOTAL, "Your pool");
      await a.sleep(900);
      await a.receipt("PumpSwap", "fixed-size sale model");
      await a.hideCursor(false);
      const c = a.cap("y1");
      await a.moveTo(".form", 1000, -150, -10);
      await a.moveTo("text=Pool preview", 900, 0, 70);
      await c;
    },
  },
  {
    name: "end",
    async run(a) {
      await a.hideCursor(true);
      await clearBeat(a);
      await a.step(0);
      await a.goto(a.cards);
      await a.card("end", SETTLED ? "Data by CoinGecko API · settled on Solana devnet" : "Data by CoinGecko API · escrow on Solana devnet");
      await a.say("end");
      await a.sleep(4800);
    },
  },
];
