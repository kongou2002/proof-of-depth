Video round: agree the demo-video script with Claude, then (after Claude records) review the cut. Report with worker_done.

Reference concept (user wants the same style): docs/process/video/sheet_1..3.jpg are contact sheets (one frame / 6 s)
of a 3:23 1920x1080 demo. Grammar: opening black title card with one accent word ("One real trade."); real app screen
recording with a visible cursor; top-left chip "STEP n / 9" + chapter title + progress bar; top-right "RECEIPT" card with
one big verified number + a mono sub-line ("+$39.03 on paper", "15 = 15", "23,779 swaps / min", "Final on Solana");
one short bottom-center caption per beat, plain declarative sentences; a terminal segment where "a separate script
recounts the raw tape" and gets the same number; a raw JSON status endpoint; the Solana explorer tx page; closing card
logo + one-line claim + URL. Audio is continuous (voiceover/music); we have no good TTS voice, so captions must carry it.

Hard limit: our video must be <= 3:00 (hackathon rule). Target 2:40-2:50. Track: Trading & Financial Markets.

Claude's draft (each line = one caption; RECEIPT = top-right card):
TITLE  "Pay for depth."  sub: "One liquidity deal in. One Solana payout out. A receipt for every step."
STEP 1/7 The deal (Overview: hero, the two pool cards)
  - Long-tail teams pay market makers to keep their pool liquid.
  - They check the work with TVL and volume.
  - RECEIPT "$38k · $56k TVL" / "24h volume $4.54M · $4.40M · CoinGecko"
  - These two pools look the same on both.
STEP 2/7 The question (scroll to the two charts)
  - A holder asks something simpler: can I sell $1,000 without moving the price 5%?
  - Every minute, CoinGecko's onchain API returns each pool's token balances.
  - RECEIPT "565 vs 440 bps" / "modeled shortfall · same ~$1k sale · ceiling 500"
  - TOWN stays under the ceiling. TA doesn't.
STEP 3/7 The source (raw captured JSON of /onchain/networks/solana/pools/{pool}?include_composition=true, balances highlighted)
  - RECEIPT "1 call / min / pool" / "include_composition=true · Pro API"
  - The only input is the pool's balances, straight from CoinGecko.
  - No swap is executed. Shortfall = 1 − (1 − fee) · R / (R + S).
STEP 4/7 The recount (terminal)
  - Is that honest? A separate script recounts the raw tape.
  - RECEIPT "hash = hash" / "recount vs published evidence"
  - Same samples, same outcome, same SHA-256.
STEP 5/7 The escrow (Escrows tab, TOWN row, terms hash, vault link)
  - RECEIPT "250 test USDC locked" / "program-owned vault · Solana devnet"
  - The deal lives on Solana. The fee sits in a vault the program owns.
  - The escrow stores only the hash of the terms.
STEP 6/7 The settlement (statuses after settle; click settlement tx -> explorer; back; Verify -> match ✓ ✓)
  - After the window, the evaluator settles once and posts the evidence hash.
  - RECEIPT "Final on Solana" / "tx … · slot …"
  - TOWN's provider gets paid. TA's fee goes back to the team.
  - RECEIPT "terms ✓ evidence ✓" / "recomputed in your browser"
  - Anyone can check both hashes in the browser.
STEP 7/7 Your pool (New agreement: faucet, paste pool, preview)
  - RECEIPT "1,000 test USDC / click" / "program faucet · devnet"
  - Any team can open one: a pool, a ceiling, a window, a fee.
  - If nobody settles, anyone can refund the team after the deadline.
END  mark + "Proof of Depth" / "Pay for depth, not volume." / "Data by CoinGecko API · settled on Solana" / kongou2002.github.io/proof-of-depth

Round 1 now, please:
1. Critique and rewrite the script as a judge would want it (claims must be true per README/methodology/code; no
   overclaim; numbers from data/ and web/public/data). Tighten captions (<= 12 words each), fix order if a stronger
   hook exists, keep <= 2:50. Write it to docs/video-script.md as a table: t_start, step, screen action, caption, receipt.
2. Build the recount the terminal will show: `pnpm --filter @longtail/measure run recount <fixture-dir>` that reads the
   raw NDJSON + agreement terms, recomputes every sample, prints a compact per-sample list (time, bps, pass/fail/stale),
   the outcome and the evidence SHA-256 of the recomputed canonical report, then compares it with the published
   web/public/data/<fixture>/evidence.json hash and prints "match" or "MISMATCH". Must be real, no hardcoded output.
   Note the 180m captures finish at 17:28:50 UTC; make it work on ta-demo/town-demo now (raw present) and on 180m.
Round 2 (later, Claude will message): review the rendered mp4.
