Great work. Next (you own: packages/measure/**, packages/evidence/**, data/**, .github/workflows/**, web/public/data/**,
docs/methodology.md). Do NOT run `pnpm install` at the root while your captures run; the web app lives in web/ with its
own npm install (Claude owns web/src/**, web/scripts/**, programs/**).

Devnet program (deployed): 4h1gg4BpPJezc71fKt9uh8xXFrLzYVbsBZTGudzxSwCr. On-chain the agreement stores
terms_hash = sha256(canonicalJson(agreement)) (32 raw bytes) and, at settlement, evidence_hash = the 32 raw bytes of
evidenceHash(report). agreement.agreementId will be the agreement PDA address (base58) for on-chain agreements.

1. Publish step: `pnpm --filter @longtail/measure publish` writes the UI data contract into web/public/data/:
   - index.json: [{ fixture, label, poolAddress, baseSymbol, quoteSymbol, tvlUsd, volume24hUsd, sellSizeUi, outcome,
     coveragePct, passRatePct, evidenceHash, termsHash, windowStart, windowEnd, updatedAt, provisional }]
   - <fixture>/evidence.json (the canonical EvidenceReport v1, byte-identical to what evidenceHash hashes) and
     <fixture>/series.json: [{ ts, shortfallBps, pass, stale, missing }] plus pool OHLCV (hourly, last 48h) for the chart.
   Run it now for ta-demo, town-demo and the 180m captures (mark provisional until their window closes).
2. A GitHub Actions workflow (.github/workflows/measure.yml): every 15 min, run a short capture for the live fixtures
   with COINGECKO_PRO_API_KEY from repo secrets, run publish, commit web/public/data if changed; plus a Pages deploy job
   that builds web/ (npm ci && npm run build in web/) and deploys web/dist. Do not include any secret values.
3. docs/methodology.md: the measurement method in plain words for judges (formula S/(R+S) with orientation, fee
   haircut assumption, sampling, coverage and pass-rate rules, stale/missing handling, what the descriptive context does
   and does not prove, limitations), with the exact CoinGecko endpoints used.
Report with worker_done.
