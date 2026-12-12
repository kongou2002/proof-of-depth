# CoinGecko replay capture

Both sources are live mainnet market data from the CoinGecko Pro onchain REST API, requested every 60 seconds starting 2026-12-12 14:28:50.560 UTC. Contract actions for the hackathon run on devnet. Each raw NDJSON line includes the scheduled slot, request and response times, logical REST endpoint, provider and unmodified parsed response (or the HTTP status for a failed fetch). Credentials and request headers are excluded.

| Fixture | Pool address | Initial TVL / 24h volume | Fixed input | Five-slot result |
|---|---|---|---|---|
| TA / SOL | `45YzTFoNHrkgvg2UDmCGGALhYcarVXutu3C3Y4bwBkWX` | ~$38k / $4.54m | 4m TA | FAIL |
| TOWN / SOL | `4QNPHRToed63LdB5WzM1uBcZvPpsTXKj7wJ3ohgmV9Rb` | ~$56k / $4.36m | 460m TOWN | PASS |

Amounts target roughly $1,000 at discovery. Subsequent observations retain the fixed token amount and the 500 bps cap, with a declared 100 bps output haircut and 80% minimum coverage and passing-sample rate. The fixed fee is a model assumption because the API did not report venue fees. Both fixtures retain a request made one millisecond before its slot as stale. The other four slots yield ~563–579 bps for TA and ~440–441 bps for TOWN. These are model results and cover the particular windows.

`ta-demo/` and `town-demo/` are fixed five-slot examples containing raw, observations and canonical evidence files. The pool-address files and `*-180m/` are the longer capture and derived evidence, scheduled through 17:28:50 UTC. They accumulate while the workers run. Before the long window closes, their reports are provisional.

From the workspace root:

```sh
pnpm --filter @longtail/measure test
pnpm --filter @longtail/measure capture --pool 45YzTFoNHrkgvg2UDmCGGALhYcarVXutu3C3Y4bwBkWX --minutes 10 --size-base-units 4000000000000
pnpm --filter @longtail/measure capture --pool 45YzTFoNHrkgvg2UDmCGGALhYcarVXutu3C3Y4bwBkWX --minutes 5 --input-decimals 6 --size-base-units 4000000000000 --from-raw "$PWD/data/replay/ta-demo/raw.ndjson" --out /tmp/proof-of-depth-ta
```

Offline re-derivation preserves the shortfall and hash without a key when input decimals and raw capture are supplied. Descriptive historical context is omitted from this offline slice. Live capture includes context at completion when the corresponding endpoints are available.
