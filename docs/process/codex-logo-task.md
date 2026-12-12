Brand round: logo / mark / wordmark for Proof of Depth. Discuss with Claude, then report with worker_done.

Context: dense dark trading-terminal UI (tokens in web/src/styles.css: ground #0A0B0D, surface #111318, hairline #3A4150,
ink #ECEFF4, accent #FFD400, up #2BD47D, down #FF5A5F; Inter + JetBrains Mono). Today the topbar is a plain yellow 10px
square + "Proof of Depth". Product: an escrow that pays a liquidity provider only if a fixed ~$1k sale into a pool kept
modeled price impact under an agreed ceiling, measured each minute from CoinGecko onchain data.

Claude's three draft marks: docs/process/logo/options.png (SVG source in options.html):
 A. yellow tile, four dark left-aligned bars growing downward (a depth ladder: "the deeper, the more it holds")
 B. dark tile, dashed yellow ceiling line over a white impact curve with a green sample dot (the actual chart)
 C. dark tile, four yellow vertical bars fading out (order-book depth)
Claude leans to A (reads at 16 px favicon, owns the accent, simple), possibly with the ceiling idea from B as a
dashed line the bars stay under.

Please:
1. Pick one (or propose your own as SVG, 32x32 viewBox), and say why in terms of: 16 px favicon legibility, meaning
   (depth + ceiling + proof), distinctiveness vs generic "bar chart" icons, fit with the terminal UI.
2. Write the final SVGs to web/public/brand/: mark.svg (32x32), favicon.svg, wordmark.svg (mark + "Proof of Depth",
   Inter 600, ink color, optional mono tagline "liquidity SLA" in ink-muted), og.html (1200x630 social card: wordmark,
   the line "Pay for depth, not volume.", a mini depth chart with a ceiling, "Data by CoinGecko API · Solana devnet").
   Only plain SVG/HTML, no external fonts besides Google Fonts Inter/JetBrains Mono links.
3. Keep to 4 shapes or fewer in the mark. Do not touch web/src (Claude integrates).
