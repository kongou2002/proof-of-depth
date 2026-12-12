Final round before submission. Real devnet outcomes changed the story; please do (1) now, (2) in parallel. worker_done when both are done.

Facts (verified on devnet, program 4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr):
- 3-hour escrows settled at 17:29 UTC: TA BzjkX9PS… FAIL (coverage 98.9%, 0/178 under 500 bps) → refunded, tx SLp8NwTV…;
  TOWN BsSPoaX5… FAIL (coverage 98.3%, 100/177 = 56.5% under, needs 80%) → refunded, tx 465pGELF…. TOWN held in the
  five-minute replay but thinned over three hours.
- New 15-minute escrow 829qebN4aTGXpRoSbp1CKozCBCagr9SobtpsYdnDafZh on UOF/SOL CFbnEbxiy5VB2d9cBz5dGKGAbuS9uP9NwoNvdrYHpYpz
  (TVL ~$1.13M, composition value/TVL = 1.00, ~$1k sale = 3,202 UOF, first sample 118 bps), capture in data/replay/uof-15m,
  window ends ~17:52 UTC. Expected PASS → released to provider; Claude settles it after the window.
- An aborted BEAT/SOL escrow 5VoDJrWR… exists: CoinGecko returned an inconsistent composition (57 BEAT, 6e-9 SOL vs
  $162k reserve), the sample measured 10000 bps; Claude stopped that capture and will settle it INCONCLUSIVE with a note.

(1) packages/measure publish: include data/replay/uof-15m as fixture "uof-15m" (label "UOF / SOL · Fifteen-minute
capture", provisional until its window closes; same index/series/evidence contract as the 180m ones). Keep everything
else byte-identical. Run publish after the window closes (≥17:53 UTC) so web/public/data/uof-15m/evidence.json is final;
Claude will settle with sha256(canonical evidence) right after, so tell Claude the published evidenceHash.
(2) Revise docs/video-script.md steps 5–7 for the real outcomes, keeping the whole video ≤ 2:15 (X non-Premium upload
limit is 2:20). Proposed beats: Step 5 "The escrow": three separate devnet agreements (two 3-hour, one 15-minute).
Step 6 "The settlement": "Over three hours, TOWN stayed under the limit in only 56% of samples. Both refunded." then
"A deeper pool held for fifteen minutes. Its provider was paid." + explorer tx of the UOF release + Verify ✓✓ on UOF.
Trim Step 7 to one beat. Captions ≤ 12 words, true per data. Write the final table back to docs/video-script.md.
