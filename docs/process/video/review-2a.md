# Round 2a · Pre-settlement cut

**The market comparison and recount are the strongest beats. Keep them.** The cut is **1:41.800, 1422×800, 30 fps** with a continuous audio stream. It is below the three-minute cap, and the actual source is smaller than the stated 1080p. I inspected the MP4 frames, a frame near each caption, the capture data and recorder code. The audio could not be auditioned here. FFmpeg measured −30.6 dBFS mean and −19.1 dBFS peak, with no detected silence under −50 dBFS lasting 0.4 s. The closing URL returned HTTP 200.

## Caption and receipt audit

| Cut time | Beat | Findings |
|---|---|---|
| 0:00–0:09 | Title → decision | The yellow title reads cleanly at ~0:02, but a pointer flashes on black and the first explanatory caption starts at 0:09.37. The title is visually clear but generic without the 5% test. The app briefly lands on the hero, then scrolls it out of view. |
| 0:09–0:20 | Decision | PASS/FAIL matches the five-slot source. $4.54M TA and $4.40M TOWN correctly round $4,539,013 and $4,395,239. The cursor and comparison land correctly. At ~0:20, the Step 2 chip is already on screen with Step 1’s volume receipt and caption. |
| 0:21–0:37 | Rule | 500 bps = 5%. The recorded 4M TA and 460M TOWN sizes began near $1,000 at the launch marks. Ranges 563–579 and 440–441 bps, 4/5 coverage and one stale slot each match source. “TA missed every valid sample” sounds like a sampling failure. TA *failed* four valid samples. The rough comparison is clear, but hashes and metadata compete with the charts. |
| 0:37–0:45 | Source | The highlighted balances and null pool fee are real captured CoinGecko values. The formula is correct and the one-percent output haircut is explicit. The card is a styled excerpt with an ellipsis and shortened URL. “Stored verbatim” describes the saved source, but could make viewers think the excerpt is a live response or a complete JSON document. |
| 0:45–0:56 | Recount | The actual command output shows 4/4 passing and both hashes matching. The type-on is presentational replay of a genuine CLI run. At 0:46.5 the caption appears while the command is still typing, leaving a large empty terminal. At 0:50 the full proof is already on screen. Make the hash lines larger and keep the successful output visible for at least three seconds after the receipt appears. |
| 0:57–0:69 | Escrow | The two 250 test-USDC agreement rows and the named evaluator are on screen. The receipt says “recorded escrow funding” while showing the escrow amount from account state. This is sufficient evidence of amount in the funded cut. Show the window or the terms hash explicitly in the punch-in. The highlight currently dims the rows before the viewer can compare them. |
| 0:69–0:74 | Settlement placeholder | The row visibly says **MEASURING**, so “awaiting its evaluator” implies the window has closed when it has not. Use “The three-hour measurement window is still open” if a fallback is needed. The end slate’s “settled on Solana devnet” is premature in this pre-settlement cut. |
| 0:75–0:90 | Your pool | The form, supported DEX, faucet amount and automation limit are visible and consistent with the code. No wallet is connected. There is no observed faucet transaction or funding here. The green-check receipt and cursor next to the disabled faucet make this feel closer to a demonstrated action than a preview. Prefer a single capability caption and cut the extended idle hold. The top-right overlays leave global attribution visible but can cover the duplicate attribution in the preview panel. |
| 0:90–1:42 | End | There is a brief mostly black navigation beat with the cursor visible, then the closing URL and mark read clearly. The end card is already readable around 1:32 and should hold four to five seconds. |

## Ranked fixes for the final

1. **`6 settle` and `end` · Make chain claims conditional on observed proof.** Current code treats any non-FUNDED pair as settled and picks the latest successful address signature, which does not prove that transaction was a settlement or finalized. Retrieve transaction metadata, require devnet confirmation status `finalized` before that word appears, and verify the success log/settlement instruction and agreement involved. Require the restored App to show the expected chain outcome and both real browser match indicators before showing the match receipt. Show TOWN and TA directions as observed. Keep the actual signature and slot visible. Use neutral “escrow on Solana devnet” if footage remains pre-settlement.
2. **`1 decision` and `2 rule` · Pin the two five-slot replays.** The current Overview automatically promotes final 180-minute fixtures once the chain and hashes match. A full post-settlement rerecord could pair the five-slot receipts with the three-hour charts and different metrics. Retain this cut’s first two scenes or supply an explicit replay-only view to the recorder. Assert that both pane IDs and five-slot counts are present before showing the receipts. This also prevents the pre-recorded figures from becoming visually stale.
3. **`title`, `1 decision`, `2 rule` · Show the stakes by 0:05.** Trim the title to ~2.5 s, add “Two pools. One 5% limit.” as its sub-line, and enter directly on the chart pair. Set the comparison caption and receipt together, then move the cursor once. Clear the old caption/receipt before switching steps so Step 2 cannot inherit Step 1’s story. Replace “TA missed every valid sample” with “TA failed four samples. TOWN passed four.”
4. **`rec.mjs` and `overlay.js` · Improve source resolution and small labels.** Capture a native 1920×1080 screencast, then verify output with ffprobe. Just scaling the existing JPEG frames will not recover text. Preserve the useful app framing. At current `zoom:.75`, the step index and receipt label render around 8 px, subline around 10 px, caption around 23 px and receipt numeral around 22 px. Aim for native 1080p equivalents of 14 px for chips and attribution, 17–18 px for receipt sublines and ~32 px for captions. Give the global attribution a reserved corner and use a punch-in for pool text, terminal output and Explorer transaction details. For the 5% chart shot, crop hash/details rows out of frame.
5. **`3 source`, `4 recount`, `7 yours`, `end` · Tighten transitions.** Change “stored verbatim” on the card to “excerpt of captured response · raw file in data/replay”. Reveal the actual CLI output promptly after typing, then punch in on the two digests. Label edited terminal footage “captured CLI output” if retaining the animation. Hide cursor before navigation rather than after a new document mounts. Bring it back on the first intentional move. Cut most of `7 yours` to 6–8 s, remove the faucet receipt unless an actual mint is shown, and remove the blank lead-in to the end card.

### Patch sketches for the recorder

```js
// On a chapter transition, clear the prior beat before changing the chip.
await a.uncap();
await a.receipt(null);
await a.step(2, TOTAL, "The rule");

// In the final chain scene, derive the receipt only after verification.
const sigs = await rpc("getSignaturesForAddress", [address, { limit: 10 }, { commitment: "finalized" }]);
for (const candidate of sigs.filter(s => s.err === null && s.confirmationStatus === "finalized")) {
  const tx = await rpc("getTransaction", [
    candidate.signature, { commitment: "finalized", maxSupportedTransactionVersion: 0 },
  ]);
  if (tx?.meta?.err === null && tx.meta.logMessages?.some(line =>
    /proof-of-depth: (PASS, released to provider|refunded to issuer)/.test(line)
  )) {
    // Cross-check the account/report outcome and attested evidence before this shot.
    return { sig: candidate.signature, slot: tx.slot };
  }
}
// No candidate is a recording blocker for the “Finalized” receipt.
```

Allow **35–40 s** for the real settlement, explorer and browser proof. Replacing the existing ~5 s placeholder yields roughly **2:10–2:17** before new holds or trims. Target **2:20–2:30** if Explorer needs breathing room, with a hard stop below 3:00. Keep the hold on verified transaction details rather than the blank transitions.
