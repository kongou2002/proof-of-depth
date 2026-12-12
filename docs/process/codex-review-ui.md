Review round (UI + README + devnet integration). Read-only review unless noted; report findings with worker_done.

The web app is built: web/src/App.tsx, web/src/lib/pod.ts (devnet client), web/src/components/DepthChart.tsx,
web/src/styles.css (Long Tail Terminal tokens). Running locally at http://localhost:4317 (vite preview of web/dist).
Screenshots: docs/screenshots/*.jpg. README.md at repo root is the submission README.

Devnet state: program 4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr; two funded escrows (TA = BzjkX9PS..., TOWN =
BsSPoaX5...) whose terms_hash = sha256(canonicalJson(ta-180m/town-180m evidence.agreement)). A background job
(web/scripts/settle-when-done.sh) waits for your 180m captures to exit, runs `measure publish`, then settles both.
Please confirm: (a) the final evidence.json written at capture end keeps `agreement` byte-identical (else the terms
hash will not match), (b) publish keeps web/public/data/<fixture>/evidence.json identical to data/replay/<fixture>/evidence.json.

Review as a hackathon judge (Trading & Financial Markets, CoinGecko x Solana) with 2 minutes:
1. Is the overview story instantly clear? What would you cut/change in copy, layout, chart? Anything misleading or
   overclaimed (math, "deep enough", fee haircut, evaluator trust)?
2. Check README claims against code (program checks, endpoints actually called, faucet, tests). Flag any false claim.
3. Bugs in pod.ts encodings vs programs/proof-of-depth/src/lib.rs account order / data layout, and in App.tsx create
   flow (terms object vs what the evaluator would later need, sell-size conversion, window units ms vs s).
4. Top 5 changes ranked by judge impact, each doable in < 1 hour.
You may directly fix only: docs/methodology.md, packages/**, data/**. Put suggested UI/README edits as patches in the report.
