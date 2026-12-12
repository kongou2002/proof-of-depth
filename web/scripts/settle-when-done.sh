#!/bin/zsh
# Waits for both 3-hour windows to close and the captures to exit, republishes the UI data, then settles both devnet escrows.
set -euo pipefail
cd "$(dirname "$0")/../.."
END=1797096532   # 17:28:52 UTC: window end (rounded up on chain) + 1 s
while (( $(date +%s) < END )) || pgrep -f "capture.ts --pool" >/dev/null; do sleep 30; done
sleep 20
pnpm --filter @longtail/measure run publish
cd web
npx tsx scripts/devnet.ts settle ../data/replay/ta-180m
npx tsx scripts/devnet.ts settle ../data/replay/town-180m
npx tsx scripts/devnet.ts list
