// Injected into every page of the recording: step chip, receipt card, caption, fake cursor. Recording only.
(() => {
  if (window.__ov) return;
  const css = `
  #ov-root{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:Inter,system-ui,sans-serif}
  #ov-step{position:absolute;left:24px;top:18px;min-width:300px;padding:11px 18px 13px;background:rgba(17,19,24,.95);border:1px solid #3A4150;border-radius:8px;opacity:0;transform:translateY(-6px);transition:all .35s ease}
  #ov-step.on{opacity:1;transform:none}
  #ov-step .k{font:600 14px/18px "JetBrains Mono",monospace;color:#9AA3B2;letter-spacing:.06em}
  #ov-step .t{font:600 25px/31px Inter,sans-serif;color:#ECEFF4;margin-top:2px}
  #ov-step .bar{display:flex;gap:5px;margin-top:10px}
  #ov-step .bar i{flex:1;height:4px;border-radius:2px;background:#252A34}
  #ov-step .bar i.d{background:#FFD400}
  #ov-rc{position:absolute;right:24px;top:18px;min-width:300px;max-width:640px;padding:11px 20px 13px;background:rgba(17,19,24,.97);border:1px solid #3A4150;border-left:4px solid #2BD47D;border-radius:8px;opacity:0;transform:translateX(16px);transition:all .4s cubic-bezier(.2,.8,.2,1)}
  #ov-rc.on{opacity:1;transform:none}
  #ov-rc .k{font:600 14px/18px "JetBrains Mono",monospace;color:#2BD47D;letter-spacing:.08em}
  #ov-rc .v{font:600 38px/46px "JetBrains Mono",monospace;color:#ECEFF4;margin-top:2px;white-space:nowrap}
  #ov-rc .s{font:500 17px/23px "JetBrains Mono",monospace;color:#9AA3B2;margin-top:2px}
  #ov-cap{position:absolute;left:50%;bottom:52px;transform:translate(-50%,8px);max-width:1560px;padding:14px 30px;background:rgba(10,11,13,.9);border:1px solid rgba(58,65,80,.75);border-radius:10px;color:#ECEFF4;font:500 34px/46px Inter,sans-serif;text-align:center;opacity:0;transition:opacity .3s ease,transform .3s ease}
  #ov-cap.on{opacity:1;transform:translate(-50%,0)}
  #ov-cap b{color:#FFD400;font-weight:600}
  #ov-cur{position:absolute;left:0;top:0;width:30px;height:30px;transition:transform .9s cubic-bezier(.45,.05,.25,1);transform:translate(960px,880px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  #ov-ring{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border:3px solid #FFD400;border-radius:50%;opacity:0}
  #ov-ring.go{animation:ovring .5s ease-out}
  @keyframes ovring{0%{opacity:.9;transform:scale(.3)}100%{opacity:0;transform:scale(1.4)}}
  #ov-hl{position:absolute;border:3px solid #FFD400;border-radius:8px;box-shadow:0 0 0 4000px rgba(10,11,13,.45);opacity:0;transition:all .45s ease}
  #ov-hl.on{opacity:1}
  /* app pages: render at 1.35x inside the native 1080p frame (same layout as a 1422 px window) */
  #root{zoom:1.35}
  #__next{zoom:1.25}
  /* keep the app's brand and the CoinGecko attribution clear of the chips */
  .topbar{padding-left:255px!important;padding-right:350px!important}
  `;
  const mount = () => {
    if (document.getElementById("ov-root")) return;
    const st = document.createElement("style");
    st.textContent = css;
    document.head.appendChild(st);
    const r = document.createElement("div");
    r.id = "ov-root";
    r.innerHTML = `<div id="ov-hl"></div><div id="ov-step"><div class="k"></div><div class="t"></div><div class="bar"></div></div>
      <div id="ov-rc"><div class="k">✓ RECEIPT</div><div class="v"></div><div class="s"></div></div>
      <div id="ov-cap"></div><div id="ov-ring"></div>
      <svg id="ov-cur" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L9 21z" fill="#ECEFF4" stroke="#0A0B0D" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    document.body.appendChild(r);
  };
  const $ = (id) => document.getElementById(id);
  const state = { cx: 960, cy: 880 };
  window.__ov = {
    mount,
    step(n, total, title) {
      mount();
      const s = $("ov-step");
      if (!n) return s.classList.remove("on");
      s.querySelector(".k").textContent = `STEP ${n} / ${total}`;
      s.querySelector(".t").textContent = title;
      s.querySelector(".bar").innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < n ? "d" : ""}"></i>`).join("");
      s.classList.add("on");
    },
    receipt(v, sub) {
      mount();
      const r = $("ov-rc");
      if (!v) return r.classList.remove("on");
      r.classList.remove("on");
      setTimeout(() => {
        r.querySelector(".v").textContent = v;
        r.querySelector(".s").textContent = sub || "";
        r.classList.add("on");
      }, 120);
    },
    caption(html) {
      mount();
      const c = $("ov-cap");
      if (!html) return c.classList.remove("on");
      c.classList.remove("on");
      setTimeout(() => {
        c.innerHTML = html;
        c.classList.add("on");
      }, 180);
    },
    cursor(x, y, ms = 900) {
      mount();
      const c = $("ov-cur");
      c.style.transitionDuration = ms + "ms";
      c.style.transform = `translate(${x}px,${y}px)`;
      state.cx = x;
      state.cy = y;
    },
    hideCursor(h) {
      mount();
      $("ov-cur").style.opacity = h ? "0" : "1";
    },
    click() {
      const g = $("ov-ring");
      g.style.left = state.cx + 4 + "px";
      g.style.top = state.cy + 4 + "px";
      g.classList.remove("go");
      void g.offsetWidth;
      g.classList.add("go");
    },
    highlight(rect) {
      mount();
      const h = $("ov-hl");
      if (!rect) return h.classList.remove("on");
      Object.assign(h.style, { left: rect.x - 6 + "px", top: rect.y - 6 + "px", width: rect.w + 12 + "px", height: rect.h + 12 + "px" });
      h.classList.add("on");
    },
    restore(s) {
      mount();
      if (s.step) this.step(...s.step);
      if (s.receipt) this.receipt(...s.receipt);
      if (s.caption) this.caption(s.caption);
      if (s.cursor) this.cursor(s.cursor[0], s.cursor[1], 0);
      this.hideCursor(!!s.hidden);
    },
  };
  if (document.readyState !== "loading") mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
