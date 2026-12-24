// Spindle: the poster's record coming out of its cardboard, the desktop tile, the notch player and one second of asking.
// Sizes, times and messages come from the Swift code through media/stories/spindle/spindle.json. The pictures (disc, cardboard,
// four sleeves) were cut or drawn for this page with tools/spindle_cut.py; the songs and names on the sleeves are made up.
(function () {
  "use strict";
  const art = document.querySelector(".art-spindle"), head = art && art.querySelector(".cv");
  if (!art || !head) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const css = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const colours = el => ({ ink: css(el, "--ink"), ink2: css(el, "--ink-2"), bg: css(el, "--bg"), spot: css(el, "--spot"), line: css(el, "--line-2"), mono: css(el, "--mono") || "monospace", disp: css(el, "--display") || "sans-serif" });
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mmss = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const lum = hex => { const m = /#(..)(..)(..)/.exec(hex); return m ? (parseInt(m[1], 16) * .3 + parseInt(m[2], 16) * .59 + parseInt(m[3], 16) * .11) : 0; };
  const PLAY = "M5 3 L21 12 L5 21 Z", PAUSE = "M5 3 H10 V21 H5 Z M14 3 H19 V21 H14 Z";
  const wideNow = () => innerWidth > 860;

  fetch(head.dataset.data).then(r => r.json()).then(init).catch(() => {});

  function init(D) {
    // ---------- stages: one canvas each, redrawn on resize, theme change and, when it moves, every frame ----------
    const stages = []; let raf = 0, last = 0;
    function loop(now) {
      raf = 0; const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; let any = false;
      for (const s of stages) if (s.vis && s.tick) { if (s.tick(dt)) { s.render(); any = true; } else if (s.live && !still.matches) any = true; }
      if (any) raf = requestAnimationFrame(loop);
    }
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    function stage(cv, o) {
      const s = Object.assign({ cv, g: cv.getContext("2d"), w: 0, h: 0, vis: false, dpr: 1, dprCap: 2 }, o);
      s.render = () => { if (!s.w || !s.draw) return; s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); s.g.clearRect(0, 0, s.w, s.h); s.draw(s.g, s.w, s.h, s.c); };
      s.fit = () => {
        const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
        s.dpr = Math.min(devicePixelRatio || 1, s.dprCap); cv.width = Math.round(r.width * s.dpr); cv.height = Math.round(r.height * s.dpr);
        s.w = r.width; s.h = r.height; s.c = colours(cv); if (s.layout) s.layout(s.w, s.h); s.render();
      };
      new ResizeObserver(() => s.fit()).observe(cv);
      new IntersectionObserver(e => { s.vis = e[0].isIntersecting; if (s.vis) { s.render(); kick(); } }, { rootMargin: "60px" }).observe(cv);
      stages.push(s); return s;
    }
    const themed = [];
    document.addEventListener("themechange", () => { stages.forEach(s => { if (s.w) { s.c = colours(s.cv); if (s.layout) s.layout(s.w, s.h); s.render(); } }); themed.forEach(f => f()); });

    // ---------- the pictures cut from the poster, and four sleeves; a printed sleeve looks the same on both papers ----------
    const pics = {}, base = head.dataset.data.replace(/[^/]*$/, "");
    const pic = n => { if (!pics[n]) { const im = pics[n] = new Image(); im.onload = () => { stages.forEach(s => s.w && s.render()); themed.forEach(f => f()); }; im.src = base + n + ".webp"; } return pics[n].complete && pics[n].naturalWidth ? pics[n] : null; };
    const tracks = D.tracks; tracks.forEach(t => pic(t.sleeve)); pic("disc");
    const cover = i => pic(tracks[i].sleeve);
    const neg = c => lum(c.ink) > 128;   // ink pale: the paper is dark, so the record is printed as a negative
    function disc(g, cx, cy, R, c) {
      const ph = pic("disc"); if (!ph) return false;
      g.save(); if (neg(c)) g.filter = "invert(1) sepia(.3) brightness(.92)"; g.drawImage(ph, cx - R, cy - R, R * 2, R * 2); g.restore(); return true;
    }
    function label(g, cx, cy, R, ang, c) {
      g.save(); g.translate(cx, cy); g.rotate(ang);
      g.fillStyle = c.spot; g.beginPath(); g.arc(0, 0, R * .36, 0, 6.283); g.fill();
      g.fillStyle = "#F2F2EE";
      if (R > 250) { g.font = "700 " + R * .056 + "px " + c.disp; g.textAlign = "center"; g.textBaseline = "middle";
        const word = "SPINDLE", rad = R * .27; for (let k = 0; k < word.length; k++) { g.save(); g.rotate((k - 3) * .2); g.translate(0, -rad); g.fillText(word[k], 0, 0); g.restore(); }
        g.font = "500 " + R * .05 + "px " + c.mono; g.fillText("33⅓ rpm", 0, R * .19); }
      g.fillRect(-R * .01, -R * .355, R * .02, R * .05);
      g.fillStyle = "#1C1916"; g.beginPath(); g.arc(0, 0, R * .028, 0, 6.283); g.fill();
      g.restore();
    }
    
    // ================= 1. the record comes out of its cardboard =================
    {
      const cv = $("sp-rec"), sleeve = art.querySelector(".sp-sleeve"), pull = $("sp-pull");
      const EMIN = .1; let e = .5, emax = .9, R = 300, cx = 0, cy = 0, ang = 0, spin = 0, wide = true, drag = null;
      const st = stage(cv, {
        dprCap: 1.5,
        layout(w, h) {
          wide = wideNow(); const a = cv.getBoundingClientRect(), b = sleeve.getBoundingClientRect();
          if (wide) { st.edge = b.right - a.left; R = Math.min(h * .52, (w - st.edge - 20) / 1.55); cy = h / 2; emax = clamp((w - st.edge - 20) / (2 * R), .45, .9);
            sleeve.style.setProperty("--tx", clamp(st.edge - R * .6 - 24 - (b.left + parseFloat(getComputedStyle(sleeve).paddingLeft)), 240, 380) + "px"); }
          else { R = Math.min(w * .42, 190); st.edge = 0; cx = w / 2; cy = h / 2; emax = .9; }
          if (!st.started) { st.started = true; e = clamp(.5, EMIN, emax); pull.value = Math.round((e - EMIN) / (emax - EMIN) * 100); }
          e = clamp(e, EMIN, emax); pos();
        },
        draw(g, w, h, c) { if (!disc(g, cx, cy, R, c)) return; label(g, cx, cy, R, ang, c); },
        tick(dt) { const want = e > .3 && !still.matches ? 1 : 0; spin += (want - spin) * Math.min(1, dt * 3); if (spin < .01 && !want) return false; ang += dt * spin * Math.PI * 2 / 1.8; return true; }
      });
      const rc = $("sp-ring").firstElementChild;
      function pos() {
        const y0 = R * .95; if (wide) cx = st.edge + (e - .5) * 2 * R; else cy = (e - .5) * 2 * R + y0;
        const a = cv.getBoundingClientRect(), b = sleeve.getBoundingClientRect(); // the teal ring is printed over the opening and does not move with the record, so it never crosses the text
        rc.setAttribute("cx", a.left - b.left + (wide ? st.edge : cx)); rc.setAttribute("cy", a.top - b.top + (wide ? cy : y0)); rc.setAttribute("r", R * .557); rc.style.strokeWidth = R * .054;
      }
      function set(v, fromSlider) { e = clamp(v, EMIN, emax); pos(); if (!fromSlider) pull.value = Math.round((e - EMIN) / (emax - EMIN) * 100); st.render(); kick(); }
      pull.addEventListener("input", () => set(EMIN + pull.value / 100 * (emax - EMIN), true));
      cv.addEventListener("pointerdown", ev => { if (!wide) return; const r = cv.getBoundingClientRect(); if (Math.hypot(ev.clientX - r.left - cx, ev.clientY - r.top - cy) > R) return; drag = { x: ev.clientX, e }; cv.setPointerCapture(ev.pointerId); cv.style.cursor = "grabbing"; });
      cv.addEventListener("pointermove", ev => { if (drag) set(drag.e + (ev.clientX - drag.x) / (2 * R)); else if (wide) { const r = cv.getBoundingClientRect(); cv.style.cursor = Math.hypot(ev.clientX - r.left - cx, ev.clientY - r.top - cy) <= R ? "grab" : ""; } });
      const end = () => { drag = null; cv.style.cursor = ""; }; cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
      new ResizeObserver(() => st.fit()).observe(sleeve);
    }

    // ================= the player the tile and the notch share =================
    const P = { i: 0, pos: 0, playing: !still.matches, mode: "ok", subs: [], vis: false };
    const tr = () => tracks[P.i], dur = () => tr().seconds;
    const emit = () => P.subs.forEach(f => f());
    const goto = i => { P.i = (i + tracks.length) % tracks.length; P.pos = 0; emit(); };
    let lastT = performance.now();
    setInterval(() => { const n = performance.now(), dt = (n - lastT) / 1000; lastT = n; if (!P.playing || P.mode !== "ok" || document.hidden || !P.vis) return; P.pos += dt; if (P.pos >= dur()) goto(P.i + 1); else emit(); }, 250);
    const visObs = new IntersectionObserver(es => { es.forEach(x => x.target._v = x.isIntersecting); P.vis = [$("sp-card"), $("sp-nstage")].some(el => el._v); }); visObs.observe($("sp-card")); visObs.observe($("sp-nstage"));
    themed.push(() => emit());
    const fillCover = (cvs, i, px) => { cvs.width = cvs.height = px; const g = cvs.getContext("2d"), im = cover(i); g.fillStyle = "#231F1C"; g.fillRect(0, 0, px, px); if (im) g.drawImage(im, 0, 0, px, px); };

    // ================= 2. the desktop tile =================
    {
      const card = $("sp-card"), fig = card.closest(".sp-tilefig"), cvs = $("sp-cover"), seek = $("sp-seek"), rimg = $("sp-rimg"), rlab = $("sp-rlab"), stg = fig.querySelector(".sp-tstage");
      let dragging = false;
      const paint = () => {
        const r = card.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2); if (!r.width) return; fillCover(cvs, P.i, Math.round(r.width * dpr));
        const q = rimg.getBoundingClientRect(); if (q.width) { const S = Math.round(q.width * dpr); rlab.width = rlab.height = S; const g = rlab.getContext("2d"), im = cover(P.i);
          g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 * .352, 0, 6.283); g.clip(); if (im) g.drawImage(im, S * .3, S * .3, S * .4, S * .4); g.restore(); g.fillStyle = "#1C1916"; g.beginPath(); g.arc(S / 2, S / 2, S / 2 * .028, 0, 6.283); g.fill(); }
      };
      const ui = () => {
        $("sp-t").textContent = tr().title; $("sp-a").textContent = tr().artist;
        $("sp-el").textContent = mmss(P.pos); $("sp-rem").textContent = "-" + mmss(dur() - P.pos);
        if (!dragging) seek.value = Math.round(P.pos / dur() * 1000);
        $("sp-play-g").setAttribute("d", P.playing ? PAUSE : PLAY); $("sp-play").setAttribute("aria-label", P.playing ? "Pause" : "Play");
        if (card._i !== P.i) { card._i = P.i; paint(); }
        card.setAttribute("aria-label", "Desktop tile showing the sleeve of " + tr().title + " by " + tr().artist + ". Hover or focus it to show the controls.");
      };
      P.subs.push(ui); ui(); themed.push(paint);
      const fitK = () => { const k = clamp(fig.clientWidth / 380, .5, 1.8); fig.style.setProperty("--k", k.toFixed(3)); };
      new ResizeObserver(() => { fitK(); paint(); }).observe(fig); new ResizeObserver(paint).observe(card); fitK();
      $("sp-play").onclick = () => { P.playing = !P.playing; P.mode = "ok"; emit(); };
      $("sp-next").onclick = () => goto(P.i + 1); $("sp-prev").onclick = () => P.pos > 3 ? (P.pos = 0, emit()) : goto(P.i - 1);
      seek.addEventListener("input", () => { dragging = true; P.pos = seek.value / 1000 * dur(); emit(); }); seek.addEventListener("change", () => { dragging = false; });
      const sides = fig.querySelectorAll("[data-side]");
      sides.forEach(b => b.addEventListener("click", () => { fig.style.setProperty("--s", b.dataset.side); sides.forEach(x => x.setAttribute("aria-pressed", x === b)); requestAnimationFrame(() => setTimeout(paint, 280)); }));
      $("sp-always").addEventListener("click", ev => { const on = !card.classList.contains("always"); card.classList.toggle("always", on); ev.currentTarget.setAttribute("aria-pressed", on); });
      // a tap on a touch screen: the band comes up on the first tap and goes again on a tap outside
      document.addEventListener("pointerdown", ev => { if (ev.pointerType !== "mouse" && !card.contains(ev.target) && document.activeElement === card) card.blur(); });
    }

    // ================= 3. the notch =================
    {
      const N = D.notch, fig = art.querySelector(".sp-nfig"), stg = $("sp-nstage"), hit = $("sp-hit"), clip = $("sp-clip"), svg = art.querySelector(".sp-nsvg"), path = $("sp-npath"), ncl = $("sp-ncl"), nop = $("sp-nop");
      const ncv = $("sp-ncv"), neq = $("sp-neq"), nart = $("sp-nart"), warn = $("sp-nwarn"), nring = stg.querySelector(".sp-nring circle");
      const cw = N.notch + 2 * N.ear, ch = N.height, ow = Math.max(cw, N.openWidth), oh = N.height + N.extra;
      let cEq = null, dirty = true, k = 2.6, x = 1, v = 0, hover = false, focus = false, pinned = false, expanded = true, winOpen = true, gen = 0, vis = false, lastEq = 0, resting = false, seen = false;
      const wantOpen = () => hover || focus || pinned;
      const setExpanded = want => { // as in the code: the window grows first, the shape one turn later; on leaving, 0.25 s grace, then 0.45 s before the window shrinks
        const my = ++gen;
        if (want) { winOpen = true; setTimeout(() => { if (my === gen) { expanded = true; run(); } }, 0); }
        else setTimeout(() => { if (my !== gen) return; expanded = false; run(); setTimeout(() => { if (my === gen) { winOpen = false; run(); } }, N.shrink * 1000); }, N.grace * 1000);
        run();
      };
      const sync = () => { const w = wantOpen(); if (w !== sync.last) { sync.last = w; setExpanded(w); } }; sync.last = false;
      const closeNow = () => { pinned = hover = focus = false; sync.last = false; $("sp-pin").setAttribute("aria-pressed", false); $("sp-pin").textContent = "Keep it open"; setExpanded(false); };
      const size = () => {
        const W = stg.clientWidth, edge = clamp(innerWidth * .04, 20, 64), w = wideNow();
        k = w ? clamp((W * .655 - 2 * edge) / ow, .8, 2.1) : clamp((W - 40) / ow, .5, 2.6); fig.style.setProperty("--k", k.toFixed(3));
        const cx = w ? W - ow * k / 2 - edge : W / 2; stg.style.setProperty("--cx", cx + "px");
        nring.setAttribute("cx", cx - 90 * k); nring.setAttribute("cy", 150 * k); nring.setAttribute("r", 84 * k); nring.style.strokeWidth = 10 * k;
      };
      const paintCovers = () => {
        cEq = colours(clip); const dpr = Math.min(devicePixelRatio || 1, 2);
        fillCover(ncv, P.i, Math.round(N.cover[0] * k * dpr)); fillCover(nart, P.i, Math.round(N.cover[1] * k * dpr));
        neq.width = Math.round(17.5 * k * dpr); neq.height = Math.round(14 * k * dpr); eq(performance.now());
      };
      const eq = now => {
        const c = cEq || (cEq = colours(clip)), g = neq.getContext("2d"), t = now / 1000, B = N.bars, on = P.mode === "ok" && P.playing, dpr = neq.width / (17.5 * k);
        g.clearRect(0, 0, neq.width, neq.height); g.fillStyle = c.bg;
        for (let i = 0; i < 4; i++) { const lv = on ? (still.matches ? [.55, .9, .4, .75][i] : .35 + .65 * Math.abs(Math.sin(t * B.speeds[i] + B.phases[i]))) : B.idle, h = B.h * lv * k * dpr, w = B.w * k * dpr; g.fillRect(i * (B.w + B.gap) * k * dpr, (neq.height - h) / 2, w, h); }
      };
      const info = () => {
        const t = tr(), ok = P.mode === "ok";
        $("sp-nt").textContent = t.title; $("sp-na").textContent = t.artist;
        $("sp-nel").textContent = mmss(P.pos); $("sp-nrem").textContent = "-" + mmss(dur() - P.pos); $("sp-nfill").style.width = (P.pos / dur() * 100).toFixed(1) + "%";
        $("sp-nplay-g").setAttribute("d", P.playing ? PAUSE : PLAY); $("sp-nplay").setAttribute("aria-label", P.playing ? "Pause" : "Play");
        nop.classList.toggle("msg", !ok); $("sp-nmsg").textContent = P.mode === "permission" ? N.texts.permission : "";
        warn.style.display = ok ? "none" : "block"; ncv.style.display = ok ? "block" : "none";
        if (info.i !== P.i || !info.done) { info.i = P.i; info.done = 1; paintCovers(); } eq(performance.now());
      };
      P.subs.push(info);
      const frame = () => {
        const target = expanded ? 1 : 0, w0 = (winOpen ? ow : cw) * k, h0 = (winOpen ? oh : ch) * k, om = 2 * Math.PI / N.response, z = N.damping, dt = .016; // a spring, response 0.38 s, damping 0.8, as in the code
        if (still.matches) { x = target; v = 0; } else for (let n = 0; n < 4; n++) { const a = -2 * z * om * v - om * om * (x - target); v += a * dt / 4; x += v * dt / 4; }
        const W = (cw + (ow - cw) * x) * k, H = (ch + (oh - ch) * x) * k, rr = Math.min(N.radiusClosed + (N.radiusOpen - N.radiusClosed) * x, H / k / 2, W / k / 2) * k;
        path.setAttribute("d", `M0 0H${W}V${H - rr}A${rr} ${rr} 0 0 1 ${W - rr} ${H}H${rr}A${rr} ${rr} 0 0 1 0 ${H - rr}Z`);
        svg.style.width = W + "px"; svg.style.height = H + "px"; clip.style.width = W + "px"; clip.style.height = H + "px"; hit.style.width = w0 + "px"; hit.style.height = h0 + "px";
        ncl.style.opacity = clamp(1 - (x - .05) / .45, 0, 1); nop.style.opacity = clamp((x - .3) / .5, 0, 1);
        resting = Math.abs(x - target) < .002 && Math.abs(v) < .002;
      };
      let running = false;
      function run() { dirty = true; if (running) return; running = true; const step = now => { if (!resting || dirty) { frame(); dirty = false; } const on = P.mode === "ok" && P.playing; if (vis && on && !still.matches && now - lastEq > 1000 / N.bars.fps) { lastEq = now; eq(now); } if (vis && (!resting || (on && !still.matches))) requestAnimationFrame(step); else { running = false; eq(now); } }; requestAnimationFrame(step); }
      new IntersectionObserver(e => { vis = e[0].isIntersecting; if (vis) run(); }).observe(stg);
      // it starts open so that the reader sees the player; once it is on screen it closes by itself and is then left to the pointer
      new IntersectionObserver((e, o) => { if (e[0].isIntersecting && !seen) { seen = true; o.disconnect(); if (!still.matches) setTimeout(() => { if (!wantOpen()) setExpanded(false); }, 2600); } }, { threshold: .6 }).observe(stg);
      new ResizeObserver(() => { size(); paintCovers(); run(); }).observe(stg); themed.push(() => { paintCovers(); run(); });
      hit.addEventListener("pointerenter", ev => { if (ev.pointerType === "mouse") { hover = true; sync(); } });
      hit.addEventListener("pointerleave", ev => { if (ev.pointerType === "mouse") { hover = false; sync(); } });
      hit.addEventListener("focusin", ev => { focus = ev.target.matches(":focus-visible"); sync(); }); hit.addEventListener("focusout", ev => { if (!hit.contains(ev.relatedTarget)) { focus = false; sync(); } });
      const pin = $("sp-pin"), setPin = on => { pinned = on; pin.setAttribute("aria-pressed", on); pin.textContent = on ? "Let it close" : "Keep it open"; sync(); };
      pin.addEventListener("click", () => setPin(!pinned));
      hit.addEventListener("pointerup", ev => { if (ev.pointerType !== "mouse" && !ev.target.closest("button")) { if (expanded) closeNow(); else setPin(true); } });
      document.addEventListener("pointerdown", ev => { if (ev.pointerType !== "mouse" && expanded && !hit.contains(ev.target) && !ev.target.closest(".sp-nside")) closeNow(); });
      $("sp-nplay").onclick = () => { P.playing = !P.playing; emit(); run(); }; $("sp-nnext").onclick = () => goto(P.i + 1); $("sp-nprev").onclick = () => P.pos > 3 ? (P.pos = 0, emit()) : goto(P.i - 1);
      const sts = art.querySelectorAll(".sp-nside [data-st]");
      sts.forEach(b => b.addEventListener("click", () => { const s = b.dataset.st; if (s === "permission") P.mode = "permission"; else { P.mode = "ok"; P.playing = s === "playing"; } emit(); run(); }));
      P.subs.push(() => { sts.forEach(b => { const s = b.dataset.st, on = P.mode === "ok" ? (s === "playing" && P.playing) || (s === "paused" && !P.playing) : s === P.mode; b.setAttribute("aria-pressed", on); }); });
      size(); info(); run();
    }

    // ================= 4. one second at a time =================
    {
      const T = tracks[0], L = T.seconds, cv = $("sp-gv"), sl = $("sp-gs");
      const S = { sec: +sl.value, src: "spotify", timer: 0 }; let G = {}, clock = 0, acc = 0;
      const rad = s => G.R * (.95 - .53 * s / L), needle = s => [G.cx + rad(s) * Math.cos(G.th), G.cy + rad(s) * Math.sin(G.th)];
      const st = stage(cv, {
        dprCap: 1.5, live: true,
        layout(w, h) {
          if (wideNow()) { // high enough to stand beside the title and the slider in one view, cut by the left and bottom edges
            const say = $("sp-say").getBoundingClientRect().left - cv.getBoundingClientRect().left - 80, R = Math.max(w * .32, (h - 200) / 1.75), cx = Math.min(R * .5, say - R); G = { R, cx, cy: 200 + R, th: -52 * Math.PI / 180 }; G.px = G.cx + R * 1.0; G.py = G.cy - R * .98; }
          else { const R = w * .8; G = { R, cx: w * .3, cy: h * .82, th: -30 * Math.PI / 180 }; G.px = w * .95; G.py = 20; }
        },
        draw(g, w, h, c) {
          if (!disc(g, G.cx, G.cy, G.R, c)) return;
          const n = needle(S.sec), n0 = needle(0), ux = Math.cos(G.th), uy = Math.sin(G.th), tx = -uy, ty = ux;
          g.strokeStyle = c.spot; g.lineWidth = Math.max(2, G.R * .006); g.globalAlpha = .55; g.beginPath(); g.moveTo(n0[0], n0[1]); g.lineTo(n[0], n[1]); g.stroke();   // the groove already read
          label(g, G.cx, G.cy, G.R, clock * Math.PI * 2 / 1.8, c);
          const pulse = still.matches ? 1 : Math.pow(1 - (performance.now() % 1000) / 1000, 1.6), tl = G.R * .09;
          g.globalAlpha = .25 + .75 * pulse; g.lineWidth = Math.max(3, G.R * .011); g.beginPath(); g.moveTo(n[0] - tx * tl, n[1] - ty * tl); g.lineTo(n[0] + tx * tl, n[1] + ty * tl); g.stroke(); g.globalAlpha = 1;
          // the tone arm: a thin line from its post to the needle, drawn with a halo so that it shows on the record and on the paper
          const ax = n[0] - G.px, ay = n[1] - G.py, al = Math.hypot(ax, ay), dx = ax / al, dy = ay / al;
          const stroke = (x1, y1, x2, y2, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = "butt"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
          [[7, c.bg], [2.5, c.ink]].forEach(([lw, col]) => { stroke(G.px - dx * G.R * .14, G.py - dy * G.R * .14, n[0], n[1], lw, col); stroke(n[0] - dx * G.R * .09, n[1] - dy * G.R * .09, n[0], n[1], lw + 8, col); });
          g.fillStyle = c.bg; g.beginPath(); g.arc(G.px, G.py, G.R * .036, 0, 6.283); g.fill(); g.fillStyle = c.ink; g.beginPath(); g.arc(G.px, G.py, G.R * .028, 0, 6.283); g.fill(); g.fillStyle = c.spot; g.beginPath(); g.arc(G.px, G.py, G.R * .011, 0, 6.283); g.fill();
        },
        tick(dt) { if (still.matches) return false; acc += dt; if (acc < 1 / 30) return false; clock += acc; acc = 0; return true; }
      });
      const say = () => {
        const sec = S.sec, end = sec >= L;
        $("sp-st").textContent = end ? "stopped" : "playing"; $("sp-ti").textContent = T.title; $("sp-ar").textContent = T.artist; $("sp-tm").textContent = mmss(sec) + " of " + mmss(L);
        $("sp-cv").textContent = S.src === "spotify" ? "cover: an address to download" : "cover: the picture itself";
        sl.setAttribute("aria-valuetext", "second " + sec + " of " + L); cv.setAttribute("aria-description", "Second " + sec + " of " + L);
      };
      const set = val => { S.sec = clamp(Math.round(val), 0, L); sl.value = S.sec; say(); st.render(); };
      sl.addEventListener("input", () => { stop(); set(sl.value); });
      const fromPointer = ev => { const r = cv.getBoundingClientRect(), d = Math.hypot(ev.clientX - r.left - G.cx, ev.clientY - r.top - G.cy); set((.95 - d / G.R) / .53 * L); };
      let down = false;
      cv.addEventListener("pointerdown", ev => { down = true; stop(); cv.setPointerCapture(ev.pointerId); cv.style.cursor = "grabbing"; fromPointer(ev); });
      cv.addEventListener("pointermove", ev => { if (down) fromPointer(ev); });
      const up = () => { down = false; cv.style.cursor = ""; }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
      const play = $("sp-gplay"), stop = () => { clearInterval(S.timer); S.timer = 0; play.textContent = "Play it fast"; };
      new IntersectionObserver(e => { if (!e[0].isIntersecting && S.timer) stop(); }).observe(cv);
      play.addEventListener("click", () => { if (S.timer) return stop(); if (S.sec >= L) set(0); play.textContent = "Stop"; S.timer = setInterval(() => { if (S.sec >= L) return stop(); set(S.sec + 1); }, 90); });
      art.querySelectorAll("[data-src]").forEach(b => b.addEventListener("click", () => { S.src = b.dataset.src; art.querySelectorAll("[data-src]").forEach(x => x.setAttribute("aria-pressed", x === b)); say(); }));
      say();
    }

    // ================= 5. the record goes back into its sleeve, once =================
    { const b = $("sp-board"); if (!still.matches) { b.classList.add("out"); new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { b.classList.remove("out"); o.disconnect(); } }, { threshold: .55 }).observe(b); } }
  }
})();
