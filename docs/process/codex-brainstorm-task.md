Joint brainstorm. The user wants an idea NOBODY in Long Tail (or the neighbouring Solana perps/prediction hackathon)
has built. Everything trader-facing we tried is taken (Exit Bell, ExitCheck, Second Opinion, Caller Receipts,
LP Guardian partially, Rug Cover via Bag Calls/Torque/Liqline). The field is >1,000 mostly AI-generated entries,
clustered in docs/competitor-survey.md. Constraints: on-chain parts on devnet only; no physical phone confirmed
(web app preferred, Seeker only if the idea truly needs a phone); ~3 days; CoinGecko onchain data must be core;
judging = usefulness, CoinGecko data at work, execution, Solana integration, design/demo.

Strategy: change the USER and the PROBLEM, not the screen. Claude's candidates (my repo-name searches found nothing,
but those searches are shallow — you found Bag Calls when I did not):

1. "Block desk" — OTC/RFQ escrow for illiquid long-tail tokens. Everyone measures exit slippage; nobody SOLVES it.
   A holder posts a block sell intent; buyers bid; reference price = CoinGecko pool TWAP + band derived from pool
   depth/trades; atomic escrow settlement on Solana (devnet test mints); shows saved slippage vs selling into the pool.
2. "Obituaries" — Long Tail Gazette's obituary desk: detects token deaths from CoinGecko liquidity/OHLCV/trades,
   classifies cause of death (dev dump, LP pull, slow bleed, migration) with evidence, writes an accurate data-backed
   obituary + shareable card; an on-chain "death certificate" registry on devnet that other apps can query.
3. "Issuer health" — B2B for small token TEAMS (not traders): liquidity fragmentation across their pools, depth vs
   volume, holder concentration trend, how their token looks to screeners, recommended LP/treasury actions,
   weekly report; Solana: verify team via mint/update authority signature.
4. "Chart Dojo" — educational game: show an anonymized real long-tail chart up to time t; player predicts what
   happened next (rug/moon/bleed); reveal with the real CoinGecko data and the tell-tale signals; skill score
   recorded on devnet. Teaches newcomers pattern recognition (Consumer lens).
5. "Market sonification / generative art" — hear a token's life from its CoinGecko trade stream; mint the "song".

Do (to docs/codex-brainstorm.md, under ~1,200 words, edit nothing else):
a. Propose at least 6 MORE ideas of your own that change the user/problem (think: issuers, market makers,
   DAOs/treasuries, journalists, regulators/compliance, accountants/tax, charities/creators, educators, researchers,
   agents-as-customers, IRL commerce...).
b. Deep novelty check for ALL ideas (mine + yours): gh search repos AND gh search code AND README reads, created
   >= 2026-11-25, plus the perps/prediction hackathon and known products outside. Classify each: untouched /
   partial / taken, with URLs.
c. Rank the untouched ones by expected chance to place top 5 (track fit, judge lens, wow in 3-min demo,
   feasibility in 3 days with devnet) and give your top 3 with the demo story. Be brutally honest.
