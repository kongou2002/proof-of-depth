Read /Users/admin/code/hackathon/longtail/docs/brief.md (hackathon rules, tracks, constraints, Claude's draft slate).

Your job: be the critical co-designer. Do not write app code yet.

1. For each of the 5 tracks, judge Claude's draft idea against the track lens and the crowded field
   (hundreds of submissions; many generic dashboards/agents). Keep it, sharpen it, or replace it with something
   with a clearer "wow" moment in a 3-minute demo. Prefer ideas whose data is ONLY possible with CoinGecko's
   onchain Solana endpoints, and that a judge can run in 2 minutes from a README.
2. For the final slate give, per project: name, one-line pitch, target user, the 3-minute demo story,
   exact CoinGecko endpoints used, the concrete Solana integration (and why it is not decorative), main screens,
   and the riskiest part.
3. Architecture to build all 5 in ~3.5 days with one builder + 2 AI agents: monorepo layout, shared packages
   (CoinGecko client/proxy with caching + rate limit, design system, Solana helpers), hosting for live links,
   how the Seeker native Android app reuses logic, build order by risk.
4. UI: critique the direction in the brief (dense dark trading terminal) per project — where it fits and where
   it hurts (e.g. the Consumer track is judged by "could someone new to crypto use it without help?").
   Propose a shared token set (colors hex, type scale, spacing, radii) and per-app variations.

Write your answer to /Users/admin/code/hackathon/longtail/docs/codex-review.md (concise, under ~1500 words,
tables welcome). Edit no other file. Report done with the path.
