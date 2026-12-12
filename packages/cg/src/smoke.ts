import { readFileSync } from "node:fs";
import { CoinGecko } from "./index.ts";

// load ../../.env without printing it
for (const line of readFileSync(new URL("../../../.env", import.meta.url), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const cg = CoinGecko.fromEnv();
const trending: any = await cg.trendingPools();
const p = trending.data[0];
const ohlcv: any = await cg.ohlcv(p.attributes.address, "hour", { limit: 24 });
const again: any = await cg.trendingPools(); // served from cache
console.log(`source=${cg.source} trending=${trending.data.length} first=${p.attributes.name} candles=${ohlcv.data.attributes.ohlcv_list.length} cached=${again === trending}`);
