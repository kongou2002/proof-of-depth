// Server-side CoinGecko client: Pro/Analyst key when present, Demo key otherwise, keyless GeckoTerminal for
// onchain dev calls as a last resort. Never import this into browser or mobile code: the key must stay on the server.

export type Network = "solana";

export interface CgConfig {
  proKey?: string;
  demoKey?: string;
  /** max upstream requests per minute (Analyst: 500) */
  rpm?: number;
  /** default cache TTL in ms */
  ttlMs?: number;
  fetchImpl?: typeof fetch;
}

export class CgError extends Error {
  constructor(public status: number, public path: string, message: string) {
    super(`CoinGecko ${status} on ${path}: ${message}`);
  }
}

interface CacheEntry {
  at: number;
  ttl: number;
  value: unknown;
}

export class CoinGecko {
  private base: string;
  private headers: Record<string, string>;
  private cache = new Map<string, CacheEntry>();
  private inflight = new Map<string, Promise<unknown>>();
  private stamps: number[] = [];
  private rpm: number;
  private ttl: number;
  private f: typeof fetch;
  readonly source: "pro" | "demo" | "geckoterminal";

  constructor(cfg: CgConfig = {}) {
    this.f = cfg.fetchImpl ?? fetch;
    this.rpm = cfg.rpm ?? (cfg.proKey ? 450 : 25);
    this.ttl = cfg.ttlMs ?? 30_000;
    if (cfg.proKey) {
      this.base = "https://pro-api.coingecko.com/api/v3";
      this.headers = { "x-cg-pro-api-key": cfg.proKey };
      this.source = "pro";
    } else if (cfg.demoKey) {
      this.base = "https://api.coingecko.com/api/v3";
      this.headers = { "x-cg-demo-api-key": cfg.demoKey };
      this.source = "demo";
    } else {
      this.base = "https://api.geckoterminal.com/api/v2";
      this.headers = {};
      this.source = "geckoterminal";
    }
  }

  static fromEnv(env: Record<string, string | undefined> = process.env): CoinGecko {
    return new CoinGecko({ proKey: env.COINGECKO_PRO_API_KEY || undefined, demoKey: env.COINGECKO_DEMO_API_KEY || undefined });
  }

  /** onchain paths are written as on pro-api ("/onchain/..."); GeckoTerminal drops the "/onchain" prefix */
  private url(path: string): string {
    if (this.source === "geckoterminal") {
      if (!path.startsWith("/onchain/")) throw new CgError(0, path, "needs an API key (not an onchain endpoint)");
      return this.base + path.slice("/onchain".length);
    }
    return this.base + path;
  }

  private async throttle(): Promise<void> {
    for (;;) {
      const now = Date.now();
      this.stamps = this.stamps.filter((t) => now - t < 60_000);
      if (this.stamps.length < this.rpm) {
        this.stamps.push(now);
        return;
      }
      await new Promise((r) => setTimeout(r, 60_000 - (now - this.stamps[0]) + 25));
    }
  }

  async get<T = any>(path: string, opts: { ttlMs?: number } = {}): Promise<T> {
    const ttl = opts.ttlMs ?? this.ttl;
    const hit = this.cache.get(path);
    if (hit && Date.now() - hit.at < hit.ttl) return hit.value as T;
    const running = this.inflight.get(path);
    if (running) return running as Promise<T>;
    const p = (async () => {
      let delay = 800;
      for (let attempt = 0; ; attempt++) {
        await this.throttle();
        const res = await this.f(this.url(path), { headers: { accept: "application/json", ...this.headers } });
        if (res.status === 429 && attempt < 4) {
          await new Promise((r) => setTimeout(r, delay));
          delay *= 2;
          continue;
        }
        if (!res.ok) throw new CgError(res.status, path, (await res.text()).slice(0, 300));
        const value = await res.json();
        this.cache.set(path, { at: Date.now(), ttl, value });
        return value as T;
      }
    })().finally(() => this.inflight.delete(path));
    this.inflight.set(path, p);
    return p;
  }

  // ---- onchain helpers (Solana) ----
  pool(addr: string, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/pools/${addr}?include=base_token,quote_token,dex`);
  }
  pools(addrs: string[], net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/pools/multi/${addrs.join(",")}`);
  }
  tokenPools(mint: string, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/tokens/${mint}/pools`);
  }
  tokenInfo(mint: string, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/tokens/${mint}/info`, { ttlMs: 10 * 60_000 });
  }
  topHolders(mint: string, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/tokens/${mint}/top_holders`, { ttlMs: 5 * 60_000 });
  }
  trades(pool: string, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/pools/${pool}/trades`, { ttlMs: 15_000 });
  }
  ohlcv(pool: string, tf: "minute" | "hour" | "day", q: { aggregate?: number; limit?: number; before?: number } = {}, net: Network = "solana") {
    const params = new URLSearchParams({ currency: "usd" });
    if (q.aggregate) params.set("aggregate", String(q.aggregate));
    if (q.limit) params.set("limit", String(q.limit));
    if (q.before) params.set("before_timestamp", String(q.before));
    return this.get(`/onchain/networks/${net}/pools/${pool}/ohlcv/${tf}?${params}`, { ttlMs: 60_000 });
  }
  newPools(page = 1, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/new_pools?page=${page}`, { ttlMs: 30_000 });
  }
  trendingPools(page = 1, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/trending_pools?page=${page}`, { ttlMs: 60_000 });
  }
  walletPnl(addr: string) {
    return this.get(`/onchain/wallets/${addr}/pnl?networks=solana`, { ttlMs: 5 * 60_000 });
  }
  walletTrades(addr: string, net: Network = "solana") {
    return this.get(`/onchain/networks/${net}/wallets/${addr}/trades`, { ttlMs: 60_000 });
  }
  tokenPrice(mints: string[], net: Network = "solana") {
    return this.get(`/onchain/simple/networks/${net}/token_price/${mints.join(",")}?include_24hr_price_change=true`, { ttlMs: 15_000 });
  }
}

/** attribution line required wherever CoinGecko data is shown */
export const ATTRIBUTION = "Data by CoinGecko API";
