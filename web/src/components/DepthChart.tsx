export interface Point {
  ts: number;
  shortfallBps: number | null;
  pass: boolean | null;
  stale: boolean;
  missing: boolean;
}

/** Price impact of the agreed sell size over the window, against the agreed ceiling. */
export function DepthChart({ points, maxBps, height = 220, domain }: { points: Point[]; maxBps: number; height?: number; domain?: [number, number] }) {
  const W = 760;
  const H = height;
  const pad = { l: 44, r: 12, t: 12, b: 24 };
  const valid = points.filter((p) => p.shortfallBps !== null) as (Point & { shortfallBps: number })[];
  if (points.length === 0) return <div className="muted">No observations yet.</div>;
  const t0 = points[0].ts;
  const t1 = points[points.length - 1].ts || t0 + 1;
  const vals = valid.map((p) => p.shortfallBps);
  const [lo, hi] = domain ?? chartDomain(vals, maxBps);
  const x = (t: number) => pad.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  // break the line at missing or stale samples: the evaluator measured nothing there
  let path = "";
  let pen = false;
  for (const p of points) {
    if (p.shortfallBps === null) {
      pen = false;
      continue;
    }
    path += `${pen ? "L" : "M"}${x(p.ts).toFixed(1)},${y(p.shortfallBps).toFixed(1)}`;
    pen = true;
  }
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + f * (hi - lo));
  const fmtT = (t: number) => new Date(t).toISOString().slice(11, 16);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: 280, display: "block" }} role="img" aria-label="Price impact of the agreed sell size over time">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--hairline)" />
          <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--ink-muted)" fontFamily="var(--mono)">
            {Math.round(v)}
          </text>
        </g>
      ))}
      <rect x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={Math.max(0, y(maxBps) - pad.t)} fill="var(--down)" opacity="0.07" />
      <line x1={pad.l} x2={W - pad.r} y1={y(maxBps)} y2={y(maxBps)} stroke="var(--accent)" strokeDasharray="4 3" />
      <text x={W - pad.r} y={y(maxBps) - 5} textAnchor="end" fontSize="10" fill="var(--accent)" fontFamily="var(--mono)">
        ceiling {maxBps} bps
      </text>
      <path d={path} fill="none" stroke="var(--ink)" strokeWidth="1.5" />
      {points.map((p, i) =>
        p.shortfallBps === null ? (
          <line key={i} x1={x(p.ts)} x2={x(p.ts)} y1={H - pad.b} y2={H - pad.b - 8} stroke="var(--heat)" strokeWidth="2" />
        ) : p.pass ? (
          <circle key={i} cx={x(p.ts)} cy={y(p.shortfallBps)} r={points.length > 60 ? 1.8 : 3.2} fill="var(--up)">
            <title>{`${new Date(p.ts).toISOString().slice(11, 19)} UTC · ${p.shortfallBps} bps · under ceiling`}</title>
          </circle>
        ) : (
          <rect key={i} x={x(p.ts) - (points.length > 60 ? 1.8 : 3)} y={y(p.shortfallBps) - (points.length > 60 ? 1.8 : 3)} width={points.length > 60 ? 3.6 : 6} height={points.length > 60 ? 3.6 : 6} fill="var(--down)">
            <title>{`${new Date(p.ts).toISOString().slice(11, 19)} UTC · ${p.shortfallBps} bps · over ceiling`}</title>
          </rect>
        ),
      )}
      <text x={pad.l} y={H - 6} fontSize="10" fill="var(--ink-muted)" fontFamily="var(--mono)">
        {fmtT(t0)} UTC
      </text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" fontSize="10" fill="var(--ink-muted)" fontFamily="var(--mono)">
        {fmtT(t1)} UTC
      </text>
    </svg>
  );
}

export function chartDomain(vals: number[], maxBps: number): [number, number] {
  const hi = Math.max(maxBps * 1.25, ...vals, 10);
  const lo = Math.max(0, Math.floor((Math.min(maxBps, ...vals) * 0.8) / 50) * 50);
  return [lo, hi];
}
