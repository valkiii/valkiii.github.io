/* ======================================================================================================
   Clustering article. Every dot is one of the 1,000 simulated animals of the Tails & Whiskers shelter, at the
   position and with the columns saved in media/stories/clustering/animals.json (see export.py there).
   Canvas drawings take their colours from their own element, so flipped sheets and both papers work.
   ====================================================================================================== */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = $(".cv[data-animals]");
  if (!root) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);
  const NS = "http://www.w3.org/2000/svg";
  const KINDS = ["Puppies and kittens", "Photogenic stars", "Easy companions", "Shy seniors", "Big and bouncy"];
  const SHORT = ["Puppies and kittens", "Photogenic stars", "Easy companions", "Shy seniors", "Big and bouncy"];
  const WAITING = [3, 4];
  const FEATS = ["photos", "walks", "age", "weight", "shyness"];
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const css = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const colours = el => ({ ink: css(el, "--ink"), ink2: css(el, "--ink-2"), bg: css(el, "--bg"), spot: css(el, "--spot"), line: css(el, "--line-2"), mono: css(el, "--mono") || "monospace", disp: css(el, "--display") || "sans-serif" });
  const median = v => { const s = v.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const pct = v => Math.round(v * 100) + "%";
  const el = (tag, attrs, parent, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };

  // ---------- stages: one canvas each, redrawn on resize, theme change and while it animates ----------
  const stages = [];
  let raf = 0, last = 0;
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    let any = false;
    for (const s of stages) if (s.vis && s.tick && s.tick(dt)) { s.render(); any = true; }
    if (any) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  function stage(cv, o) {
    const s = Object.assign({ cv, g: cv.getContext("2d"), w: 0, h: 0, vis: false, dpr: 1 }, o);
    s.render = () => { if (!s.w || !s.draw || !D) return; s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); s.g.clearRect(0, 0, s.w, s.h); s.draw(s.g, s.w, s.h, s.c); };
    s.fit = () => { const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return; s.dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r.width * s.dpr); cv.height = Math.round(r.height * s.dpr); s.w = r.width; s.h = r.height; s.c = colours(cv); if (s.layout && D) s.layout(s.w, s.h); s.render(); };
    new ResizeObserver(s.fit).observe(cv);
    new IntersectionObserver(e => { s.vis = e[0].isIntersecting; if (s.vis) { s.onshow && s.onshow(); kick(); } }, { rootMargin: "120px" }).observe(cv);
    stages.push(s); return s;
  }
  const redraw = [];   // svg drawings that rebuild on theme change or resize
  document.addEventListener("themechange", () => { stages.forEach(s => { if (s.w) { s.c = colours(s.cv); s.render(); } }); });

  // ---------- data ----------
  let D = null, ART = null;
  const mark = (g, c, x, y, text, align) => { g.font = `400 13px ${c.mono}`; g.textAlign = align || "left"; g.textBaseline = "alphabetic"; g.fillStyle = c.ink; g.fillText(text, x, y); };
  const leader = (g, c, x1, y1, x2, y2, col) => { g.strokeStyle = col || c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const rank = v => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), r = new Array(v.length); o.forEach(([, i], k) => r[i] = k / (v.length - 1)); return r; };

  // the rules a volunteer can follow: age 8, photos 8, weight 25 kg, age 2, six walks, photos 8 (rounded from a small decision tree)
  function kindOf(a) {
    if (a.age >= 8) return a.photos >= 8 ? 1 : 3;
    if (a.kg >= 25) return 4;
    if (a.age < 2) return a.walks >= 6 ? 2 : 0;
    return a.photos >= 8 ? 1 : 2;
  }
  const animal = i => ({ age: D.age[i], kg: D.kg[i], photos: D.photos[i], walks: D.walks[i], shy: D.shy[i] });

  // ---------- 1. the age rule on all 1,000 animals ----------
  const ageCv = $("#cl-age");
  stage(ageCv, {
    layout() { },
    draw(g, w, h, c) {
      const padX = clamp(w * .04, 20, 64), x = a => padX + a / 15.2 * (w - 2 * padX), x2 = x(2);
      const narrow = w < 640, bandTop = h * (narrow ? .32 : .27), bandH = h * (narrow ? .5 : .52), r = clamp(w / 330, 1.9, 4.4);
      const ly = narrow ? 18 : 24, bladeTop = bandTop - (narrow ? 4 : 30);
      // the blade at two years, behind the dots
      g.fillStyle = c.spot; g.fillRect(x2 - 7, bladeTop, 14, h - bladeTop - 24);
      const rn = rng(11);
      g.lineWidth = 1.3;
      for (let i = 0; i < D.n; i++) {
        const px = x(D.age[i]), py = bandTop + rn() * bandH;
        g.beginPath(); g.arc(px, py, r, 0, 7);
        if (D.y[i]) { g.fillStyle = c.ink; g.fill(); } else { g.strokeStyle = c.ink; g.stroke(); }
      }
      let under = 0, underQ = 0, over = 0, overQ = 0;
      for (let i = 0; i < D.n; i++) if (D.age[i] < 2) { under++; underQ += D.y[i]; } else { over++; overQ += D.y[i]; }
      if (narrow) {
        mark(g, c, padX, ly + 6, `[under two: ${under}, ${underQ} went home]`);
        mark(g, c, padX, ly + 28, `[two and over: ${over}, ${overQ} went home]`);
      } else {
        mark(g, c, padX, ly, `[under two: ${under} animals, ${underQ} went home within two weeks (${pct(underQ / under)})]`);
        mark(g, c, x2 + 40, ly + 24, `[two and over: ${over} animals, ${overQ} went home within two weeks (${pct(overQ / over)})]`);
        leader(g, c, padX + 6, ly + 8, padX + 6, bandTop - 8); leader(g, c, x2 + 46, ly + 32, x2 + 46, bandTop - 8);
      }
      // axis
      const ay = h - 30; g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x(0), ay); g.lineTo(x(15), ay); g.stroke();
      for (const t of [0, 5, 10, 15]) { g.beginPath(); g.moveTo(x(t), ay); g.lineTo(x(t), ay + 6); g.stroke(); mark(g, c, x(t), ay + 22, t + (t === 15 ? " years" : ""), t === 0 ? "left" : "center"); }
      mark(g, c, x2, ay + 22, "[2]", "center");
    }
  });

  // ---------- 2. the fifty columns, and the raw map ----------
  function colsStrip() {
    const svg = $("#cl-cols"); if (!svg) return;
    const w = svg.getBoundingClientRect().width || 480, per = w < 520 ? 10 : 25, rows = 50 / per, cell = Math.floor((w - 2) / per), gap = 4, sq = cell - gap;
    const hh = rows * cell + 100; svg.setAttribute("viewBox", `0 0 ${w} ${hh}`); svg.setAttribute("height", hh); svg.innerHTML = "";
    const names = ["age", "weight", "photos", "walks", "shyness"];
    for (let i = 0; i < 50; i++) {
      const x = 1 + (i % per) * cell, y = Math.floor(i / per) * cell;
      el("rect", { x, y, width: sq, height: sq, class: i < 5 ? "fs" : "ln th", ...(i < 5 ? {} : {}) }, svg);
    }
    const y0 = rows * cell + 14, per2 = Math.floor(w / 7.9);
    const wrap = (t, n) => { const out = []; let line = ""; t.split(" ").forEach(wd => { if ((line + " " + wd).trim().length > n) { out.push(line); line = wd; } else line = (line + " " + wd).trim(); }); out.push(line); return out; };
    let yy = y0 + 12;
    [...wrap("[the five that matter]", per2), ...[""], ...wrap("[the 45 that do not: days since vaccination, letters in the name, kennel row, 42 columns of random numbers]", per2)].forEach(t => { if (t) el("text", { x: 1, y: yy }, svg, t); yy += t ? 19 : 12; });
    svg.setAttribute("viewBox", `0 0 ${w} ${yy}`); svg.setAttribute("height", yy);
  }
  redraw.push(colsStrip);

  const rawCv = $("#cl-raw");
  stage(rawCv, {
    draw(g, w, h, c) {
      const pad = Math.max(26, w * .06), S = Math.min(w, h) - 2 * pad, ox = (w - S) / 2, oy = (h - S) / 2, r = clamp(S / 150, 2.1, 4.6);
      g.lineWidth = 1.3;
      for (let i = 0; i < D.n; i++) {
        const x = ox + D.rx[i] * S, y = oy + D.ry[i] * S;
        g.beginPath(); g.arc(x, y, r, 0, 7);
        if (D.y[i]) { g.fillStyle = c.ink; g.fill(); } else { g.strokeStyle = c.ink; g.stroke(); }
      }
    }
  });

  // ---------- 3. one big tree, and a hundred thin ones behind it ----------
  function bigTree() {
    const fig = $("#cl-bigtree"); if (!fig || !D) return;
    const W = Math.round(fig.clientWidth), H = Math.round(fig.clientHeight); if (!W || !H) return;
    const mob = W < 700, t = D.trees[0];
    fig.innerHTML = "";
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true" }, fig);
    const parts = s => { const [n, v] = s.split(" < "); return [n.replace(" in the listing", ""), "under " + v.replace("yrs", "years")]; };
    const bg = "fill:var(--bg)";
    const tx = mob ? W * .5 : W * .55, dx = mob ? W * .24 : W * .12;
    const cutY = mob ? 30 : 62, nodeTop = mob ? 76 : 142, fsn = mob ? 17 : clamp(W * .0175, 19, 25), nodeH = fsn * 2.5 + 14, bendY = nodeTop + nodeH + (mob ? 30 : 40);
    const fs = mob ? 30 : clamp(W * .042, 34, 62), forkTop = bendY + (mob ? 26 : 34), forkH = fs * 2.15 + 26, forkBot = forkTop + forkH;
    // the field of thin trees: behind everything, to the right of the trunk, running off the edge
    const rn = rng(5), cols = mob ? 5 : 11, rows = mob ? 7 : 9, fx0 = tx + (mob ? 26 : 40), fy0 = forkTop + 10;
    const px = (W - fx0) / (cols - 1.5), py = (H - fy0) / (rows - .2), th = Math.min(py * .8, 120), tw = Math.min(px * .7, 56);
    let d = "";
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = fx0 + c * px + (rn() - .5) * px * .18, yb = fy0 + (r + 1) * py + (rn() - .5) * 8, h = th * (.86 + rn() * .2), a = tw * (.22 + rn() * .06), b = tw * .11, y1 = yb - h * .36, y2 = yb - h * .66, y3 = yb - h;
      d += `M${x} ${yb}V${y1}M${x - a} ${y1}H${x + a}M${x - a} ${y1}V${y2}M${x + a} ${y1}V${y2}M${x - a - b} ${y2}H${x - a + b}M${x + a - b} ${y2}H${x + a + b}M${x - a - b} ${y2}V${y3}M${x - a + b} ${y2}V${y3}M${x + a - b} ${y2}V${y3}M${x + a + b} ${y2}V${y3}`;
    }
    el("path", { d, class: "ln th", style: "opacity:.62" }, svg);
    // the big tree
    const nodes = [[tx - dx, parts(t.kids[0])], [tx + dx, parts(t.kids[1])]];
    // trunk, off the bottom edge, with a paper halo so the thin trees stop at it
    el("line", { x1: tx, y1: forkBot - 4, x2: tx, y2: H + 24, style: `stroke:var(--bg);stroke-width:${mob ? 34 : 44}`, "stroke-linecap": "butt" }, svg);
    el("line", { x1: tx, y1: forkBot - 4, x2: tx, y2: H + 24, class: "sp", style: `stroke-width:${mob ? 14 : 20}`, "stroke-linecap": "butt" }, svg);
    // branches, in ink
    nodes.forEach(([nx], i) => {
      el("path", { d: `M${tx} ${forkTop}V${bendY}H${nx}V${nodeTop + nodeH}`, class: "ln", style: "stroke-width:3.5" }, svg);
      el("text", { x: (tx + nx) / 2, y: bendY - 9, "text-anchor": "middle", style: "fill:var(--ink)" }, svg, i ? "no" : "yes");
      [-1, 1].forEach(s => el("path", { d: `M${nx + s * (mob ? 22 : 46)} ${nodeTop}V${cutY}`, class: "ln", style: "stroke-width:3.5" }, svg));
    });
    el("line", { x1: tx - dx - (mob ? 30 : 60), y1: cutY, x2: tx + dx + (mob ? 30 : 60), y2: cutY, class: "ln dash" }, svg);
    el("text", { x: tx, y: cutY - 12, "text-anchor": "middle" }, svg, mob ? "[one more question, then a number]" : "[one more question, then a number]");
    // question boxes on paper patches
    nodes.forEach(([nx, [n, v]]) => {
      const g = el("g", {}, svg), tn = el("text", { x: nx, y: nodeTop + fsn * 1.15 + 6, "text-anchor": "middle", style: `font:800 ${fsn}px var(--display);letter-spacing:-.02em;fill:var(--ink)` }, g, n), tv = el("text", { x: nx, y: nodeTop + fsn * 2.3 + 8, "text-anchor": "middle", style: `font:800 ${fsn}px var(--display);letter-spacing:-.02em;fill:var(--ink)` }, g, v);
      const bw = Math.max(tn.getBBox().width, tv.getBBox().width) + 28, r = el("rect", { x: nx - bw / 2, y: nodeTop, width: bw, height: nodeH, class: "ln", style: bg }, null); g.insertBefore(r, tn);
    });
    // the fork: the first question, large
    {
      const [n, v] = parts(t.root), g = el("g", {}, svg);
      const t1 = el("text", { x: tx, y: forkTop + 14 + fs * .95, "text-anchor": "middle", style: `font:800 ${fs}px var(--display);letter-spacing:-.035em;fill:var(--ink)` }, g, n);
      const t2 = el("text", { x: tx, y: forkTop + 14 + fs * 2.02, "text-anchor": "middle", style: `font:800 ${fs}px var(--display);letter-spacing:-.035em;fill:var(--ink)` }, g, v);
      const bw = Math.max(t1.getBBox().width, t2.getBBox().width) + 36, r = el("rect", { x: tx - bw / 2, y: forkTop, width: bw, height: forkH, class: "ln", style: bg }, null); g.insertBefore(r, t1);
    }
    if (mob) { el("text", { x: tx - 20, y: H - 44, "text-anchor": "end" }, svg, "[tree 1 + 99 more"); el("text", { x: tx - 20, y: H - 24, "text-anchor": "end" }, svg, "= the score]"); }
    else el("text", { x: tx - 30, y: H - 40, "text-anchor": "end" }, svg, "[tree 1 + 99 more = the score]");
  }
  redraw.push(bigTree);

  // ---------- 4. two animals, and the shares of their scores ----------
  const logit = q => Math.log(q / (1 - q));
  // a stippled drawing from animals-art.json: x, y is the top left, w the width in pixels
  function artDots(g, a, x, y, w, r, fill) {
    const f = w / 1000, n = a.p.length / 2;
    for (let j = 0; j < n; j++) {
      const rr = a.s ? r * [.5, .85, 1.25][a.s[j]] : r, cx = x + a.p[2 * j] * f, cy = y + a.p[2 * j + 1] * f;
      g.beginPath(); g.arc(cx, cy, rr, 0, 7);
      if (!a.s && fill && !fill[j]) g.stroke(); else g.fill();
    }
  }
  $$("canvas.cl-art").forEach(cv => stage(cv, {
    draw(g, w, h, c) {
      const a = ART && ART.a[+cv.dataset.art]; if (!a) return;
      const aw = clamp(h * 1.28 * a.w, w * .7, w * 1.12), ah = aw / a.w;
      g.fillStyle = c.ink; artDots(g, a, (w - aw) / 2, h - ah * .9, aw, aw / 330);
    }
  }));
  function twins() {
    [["#cl-wa", D.wa, D.a, "A"], ["#cl-wb", D.wb, D.b, "B"]].forEach(([sel, wf, idx, letter]) => {
      const box = $(sel); if (!box) return;
      const W = box.clientWidth || 440, narrow = W < 400, y0 = 78, rh = 62, H = y0 + 8 * rh + 56;
      box.innerHTML = "";
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true", class: "cl-wf" }, box);
      const L = narrow ? 128 : 160, R = W - 64, lo = -.3, hi = 2.4, X = v => L + (v - lo) / (hi - lo) * (R - L);
      const ag = D.age[idx], ageT = ag < 2 ? Math.round(ag * 12) + " months" : Math.round(ag) + " years";
      const rows = [["photos", String(D.photos[idx])], ["walks a week", String(D.walks[idx])], ["age", ageT], ["weight", Math.round(D.kg[idx]) + " kg"], ["shyness", D.shy[idx] + " of 10"], ["45 other columns", ""]];
      el("text", { x: 4, y: 22, style: "font-weight:600" }, svg, "Animal " + letter);
      el("text", { x: 4, y: 42, class: "dim" }, svg, "went home within two weeks");
      el("line", { x1: X(0), y1: y0 - 12, x2: X(0), y2: y0 + rh * 7 + 2, class: "ln th dash" }, svg);
      let acc = wf.base;
      el("text", { x: 4, y: y0 + 24 }, svg, "average score");
      el("rect", { x: X(acc) - 3, y: y0 + 8, width: 6, height: 28, class: "fi" }, svg);
      rows.forEach(([nm, raw], k) => {
        const y = y0 + (k + 1) * rh, v = wf.vals[k], a = acc, b = acc + v; acc = b;
        el("text", { x: 4, y: y + 22 }, svg, nm);
        if (raw) el("text", { x: 4, y: y + 42, class: "dim" }, svg, raw);
        el("line", { x1: X(a), y1: y - 2, x2: X(a), y2: y + 50, class: "ln th" }, svg);
        el("rect", { x: Math.min(X(a), X(b)), y: y + 6, width: Math.max(2, Math.abs(X(b) - X(a))), height: 40, class: "bar " + (v >= 0 ? "fi" : "neg"), style: `transform-origin:${v >= 0 ? "left" : "right"} center; transition-delay:${k * 0.35}s` }, svg);
        el("text", { x: Math.max(X(a), X(b)) + 8, y: y + 31, class: "val", style: `transition-delay:${k * 0.35 + .3}s` }, svg, (v >= 0 ? "+" : "-") + Math.abs(v).toFixed(2));
      });
      const yE = y0 + 7 * rh;
      el("line", { x1: 4, y1: yE - 8, x2: W - 4, y2: yE - 8, class: "ln" }, svg);
      el("text", { x: 4, y: yE + 22 }, svg, "score " + acc.toFixed(2));
      el("rect", { x: X(wf.base), y: yE + 6, width: Math.max(2, X(acc) - X(wf.base)), height: 40, class: "ln", style: `stroke-width:3;transition-delay:2.6s` }, svg).classList.add("tot");
      el("text", { x: 4, y: yE + 70, class: "pc" }, svg, "= " + Math.round(1 / (1 + Math.exp(-acc)) * 100) + "% chance of a quick home");
    });
    if (still.matches) $$(".cl-pp").forEach(p => p.classList.add("on"));
  }
  redraw.push(twins);
  let twinsIO = null;
  function twinsGo() {
    const sheet = $(".cl-twins");
    if (!sheet || twinsIO) return;
    twinsIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { $$(".cl-pp").forEach(p => p.classList.add("on")); twinsIO.disconnect(); } }), { threshold: .35 });
    twinsIO.observe(sheet.querySelector(".cl-pps"));
    $("#cl-replay")?.addEventListener("click", () => { const ps = $$(".cl-pp"); ps.forEach(p => { p.classList.add("reset"); p.classList.remove("on"); }); void sheet.offsetWidth; ps.forEach(p => p.classList.remove("reset")); void sheet.offsetWidth; ps.forEach(p => p.classList.add("on")); });
  }

  // ---------- 5. the table that gets clustered ----------
  const matCv = $("#cl-mat");
  const MROWS = [["photos in the listing", "photos in the listing"], ["volunteer walks a week", "volunteer walks a week"], ["age", "age"], ["weight", "weight"], ["shyness score", "shyness score"], ["days since vaccination", "days since vaccination"], ["letters in the name", "letters in the name"], ["kennel row", "kennel row"], ["intake attribute 1", "random intake column 1"]];
  stage(matCv, {
    draw(g, w, h, c) {
      const narrow = w < 640, edge = parseFloat(getComputedStyle(matCv.closest('.sh')).paddingLeft) || 20, L = edge + (narrow ? 112 : 190), padR = edge, top = 14, bot = 36, unit = (h - top - bot) / 14, lo = -2.4, hi = 2.4, X = v => L + (clamp(v, lo, hi) - lo) / (hi - lo) * (w - L - padR), r = clamp(w / 520, 1.5, 2.6);
      g.strokeStyle = c.ink; g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(X(0), top - 4); g.lineTo(X(0), h - bot + 4); g.stroke(); g.setLineDash([]);
      let y0 = top;
      MROWS.forEach(([key, label], k) => {
        const on = k < 5, rh = unit * (on ? 2 : 1), cy = y0 + rh / 2, v = D.shap[key]; y0 += rh;
        g.beginPath(); g.moveTo(L - 12, y0); g.lineTo(w - padR, y0); g.strokeStyle = c.line; g.globalAlpha = .45; g.stroke(); g.globalAlpha = 1;
        mark(g, c, edge, cy + 5, narrow ? label.replace("in the listing", "").replace("volunteer ", "").replace(" score", "").replace("days since vaccination", "days since vacc.").replace("random intake column 1", "random column") : label);
        // every animal gets a dot: dots that share a spot stack up, and the stack is squeezed to fit the row
        const bins = new Map(), slot = r * 2.15, at = [];
        for (let i = 0; i < D.n; i++) { const x = X(v[i]), b = Math.round(x / slot), n = bins.get(b) || 0; bins.set(b, n + 1); at.push([x, n]); }
        const most = Math.max(...bins.values()), step = Math.min(slot, rh * .46 / Math.ceil(most / 2));
        g.fillStyle = on ? c.spot : c.ink;
        at.forEach(([x, n]) => { g.beginPath(); g.arc(x, cy + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * step, r, 0, 7); g.fill(); });
      });
      const ay = h - bot + 20;
      mark(g, c, X(-2), ay, narrow ? "[long wait]" : "[towards a long wait]", "left"); mark(g, c, X(2), ay, narrow ? "[quick home]" : "[towards a quick home]", "right"); mark(g, c, X(0), ay, "0", "center");
    }
  });

  // ---------- 6. the map ----------
  const mapCv = $("#cl-map");
  let K = null;   // per-kind centres, sizes
  function kindStats() {
    K = KINDS.map((nm, k) => {
      const idx = []; for (let i = 0; i < D.n; i++) if (D.k[i] === k) idx.push(i);
      const q = idx.reduce((a, i) => a + D.y[i], 0), sh = FEATS.map((f, j) => idx.reduce((a, i) => a + D.shap[Object.keys(D.shap)[j]][i], 0) / idx.length);
      return { k, nm, idx, n: idx.length, q, rate: q / idx.length, shap: sh, med: { age: median(idx.map(i => D.age[i])), kg: median(idx.map(i => D.kg[i])), photos: median(idx.map(i => D.photos[i])), walks: median(idx.map(i => D.walks[i])), shy: median(idx.map(i => D.shy[i])) } };
    });
  }
  const FR = {}, HOT = { photos: [8, "8 photos or more"], age: [8, "8 years or older"], weight: [25, "25 kilos or more"], vacc: [273, "273 days or more"] };   // value per feature, and where purple starts
  const M = { pos: 0, from: 0, to: 0, t: 1, mode: "outcome", touched: false };
  const POS = [["rx", "ry"], ["zx", "zy"], ["sx", "sy"]];   // raw columns, scaled columns, SHAP values
  const posOf = (i, s) => [D[POS[s][0]][i], D[POS[s][1]][i]];
  function mapSay() {
    const out = $("#cl-map-out"); if (!out) return;
    const p = M.to;
    let t;
    if (M.mode === "outcome") t = ["Raw columns. Quick and slow adoptions are mixed, and no group stands out.", "Scaled columns. The quick ones lean to one side, but there is no gap between them and the slow ones. HDBSCAN finds two clusters here and leaves 752 of the 1,000 animals out.", "SHAP values. The animals that went home within two weeks gather in one part of the map, and the ones that waited in another."][p];
    else if (M.mode === "kinds") t = ["The five kinds painted onto the raw map, where they overlap.", "The five kinds painted onto the scaled map. They sit in different parts but run into each other. HDBSCAN finds two clusters here and leaves 752 of the 1,000 animals out.", "Five kinds. Three find homes on their own, two wait, in the tilted frames. Fifteen animals belong to no kind and keep a small cross. The straight borders are my drawing."][p];
    else {
      const [lim, words] = HOT[M.mode], v = FR[M.mode], hot = []; for (let i = 0; i < D.n; i++) if (v[i] >= lim) hot.push(i);
      const cnt = KINDS.map((_, k) => hot.filter(i => D.k[i] === k).length), top = cnt.indexOf(Math.max(...cnt));
      const what = { photos: "photos in the listing", age: "age", weight: "weight", vacc: "days since vaccination" }[M.mode];
      t = `Coloured by ${what}. Purple is ${words}: ${hot.length} animals`;
      if (M.mode === "vacc") t += " with no pattern, on purpose. The model gave this column almost no weight, and on the raw map its large numbers count for more than anything else.";
      else t += `, ${cnt[top]} of them ${KINDS[top].toLowerCase()}.` + (p < 2 ? " On this map they are scattered." : "");
    }
    out.textContent = t;
  }
  function geom(w, h) {
    const padX = w < 560 ? 34 : clamp(w * .05, 18, 72), padY = clamp(h * .07, 22, 60);
    let sx = w - 2 * padX, sy = h - 2 * padY;
    if (sx > sy * 1.55) sx = sy * 1.55; else if (sy > sx * 1.25) sy = sx * 1.25;
    return { ox: (w - sx) / 2, oy: (h - sy) / 2, sx, sy, S: Math.min(sx, sy), pad: Math.min(padX, padY) };
  }
  function hull(pts) { // PCA box of points: [cx, cy, ux, uy, hw, hh]
    const n = pts.length, cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n;
    let sxx = 0, syy = 0, sxy = 0; for (const p of pts) { const dx = p[0] - cx, dy = p[1] - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const th = .5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th); let a = 0, b = 0;
    for (const p of pts) { const dx = p[0] - cx, dy = p[1] - cy; a = Math.max(a, Math.abs(dx * ux + dy * uy)); b = Math.max(b, Math.abs(-dx * uy + dy * ux)); }
    return [cx, cy, ux, uy, a, b];
  }
  function clipPoly(poly, nx, ny, d) { // keep n.p <= d
    const out = []; for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], sp = nx * p[0] + ny * p[1] - d, sq = nx * q[0] + ny * q[1] - d;
      if (sp <= 0) out.push(p); if ((sp < 0) !== (sq < 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    } return out;
  }
  function drawMark(g, kind, x, y, r) {
    switch (kind) {
      case 0: g.beginPath(); g.arc(x, y, r * .95, 0, 7); g.fill(); break;
      case 1: g.fillRect(x - r * .9, y - r * .9, r * 1.8, r * 1.8); break;
      case 2: g.beginPath(); g.arc(x, y, Math.max(1, r * .45), 0, 7); g.fill(); break;
      case 3: g.beginPath(); g.arc(x, y, r * 1.15, 0, 7); g.stroke(); break;
      case 4: g.beginPath(); g.arc(x, y, r * 1.75, 0, 7); g.fill(); break;
      default: g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke();
    }
  }
  const mapStage = stage(mapCv, {
    tick(dt) { if (M.t >= 1) return false; M.t = Math.min(1, M.t + dt / 1.5); return true; },
    draw(g, w, h, c) {
      const { ox, oy, sx, sy, S, pad } = geom(w, h), e = ease(M.t), r = clamp(S / 200, 1.9, 3.7), shapNow = M.to === 2 && M.t >= 1;
      const P = new Array(D.n);
      for (let i = 0; i < D.n; i++) {
        const a = posOf(i, M.from), b = posOf(i, M.to), st = clamp((e - (i % 17) / 70) / (1 - 16 / 70));
        const t = ease(st); P[i] = [ox + lerp(a[0], b[0], t) * sx, oy + lerp(a[1], b[1], t) * sy];
      }
      // borders and frames of the kinds, only on the SHAP map
      if (M.mode === "kinds" && shapNow) {
        const sites = K.map(k => { const q = k.idx.map(i => P[i]); return [q.reduce((a, p) => a + p[0], 0) / q.length, q.reduce((a, p) => a + p[1], 0) / q.length]; });
        const x0 = ox - pad * .6, y0 = oy - pad * .6, x1 = ox + sx + pad * .6, y1 = oy + sy + pad * .6;
        g.strokeStyle = c.ink; g.lineWidth = 1.6; g.lineCap = "butt";
        sites.forEach((s, a) => {
          let poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
          sites.forEach((t, b) => { if (a === b) return; const nx = t[0] - s[0], ny = t[1] - s[1], d = (nx * (s[0] + t[0]) + ny * (s[1] + t[1])) / 2; poly = clipPoly(poly, nx, ny, d); });
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i], q = poly[(i + 1) % poly.length], onEdge = (p[0] === q[0] && (p[0] === x0 || p[0] === x1)) || (p[1] === q[1] && (p[1] === y0 || p[1] === y1));
            if (onEdge || Math.hypot(p[0] - q[0], p[1] - q[1]) < 3) continue;
            g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
          }
        });
        const boxes = K.map(k => hull(k.idx.map(i => P[i])));
        WAITING.forEach(k => {
          const [cx, cy, ux, uy, a, b] = boxes[k], m = w < 560 ? 8 : 16, A = a + m, B = b + m;
          g.save(); g.translate(cx, cy); g.rotate(Math.atan2(uy, ux)); g.strokeStyle = c.spot; g.lineWidth = 5; g.strokeRect(-A, -B, 2 * A, 2 * B); g.restore();
        });
      }
      // the animals
      g.lineWidth = 1.25;
      if (M.mode === "outcome") {
        for (let i = 0; i < D.n; i++) { g.beginPath(); g.arc(P[i][0], P[i][1], r, 0, 7); if (D.y[i]) { g.fillStyle = c.ink; g.fill(); } else { g.strokeStyle = c.ink; g.stroke(); } }
      } else if (M.mode === "kinds") {
        g.fillStyle = c.ink; g.strokeStyle = c.ink;
        for (let i = 0; i < D.n; i++) drawMark(g, D.k[i], P[i][0], P[i][1], r);
      } else {
        const rk = FR[M.mode], lim = HOT[M.mode][0], lo = Math.min(...rk), hi = Math.max(...rk); g.fillStyle = c.ink;
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < D.n; i++) {
          const v = (rk[i] - lo) / (hi - lo), hot = rk[i] >= lim; if (hot !== (pass === 1)) continue;
          g.globalAlpha = hot ? 1 : .25 + .45 * v; g.fillStyle = hot ? c.spot : c.ink; g.beginPath(); g.arc(P[i][0], P[i][1], r * (.6 + 1.0 * v), 0, 7); g.fill();
        }
        g.globalAlpha = 1;
      }
      // labels sit right beside their own crowd, in map units (the positions are saved, so the spots can be fixed)
      if (M.mode === "kinds" && shapNow) {
        const small = w < 560, SHORTL = ["puppies", "stars", "easy", "seniors", "bouncy"];
        const AT = [[.125, .20, "center"], [.45, .51, "left"], [.19, .71, "center"], [1.05, -.03, "right"], [small ? .69 : .70, .91, "right"]];
        K.forEach((k, a) => { const [x, y, al] = AT[a], px = ox + x * sx, py = oy + y * sy; mark(g, c, px, py, `[${small ? SHORTL[a] : k.nm}]`, al); if (!small) mark(g, c, px, py + 17, `${k.n} animals`, al); });
      }
    }
  });
  function setMap(pos, mode) {
    if (pos !== undefined && pos !== M.to) { M.from = M.to; M.to = pos; M.t = still.matches ? 1 : 0; }
    if (mode) M.mode = mode;
    $$("#cl-mappos button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.pos === M.to)));
    $$("#cl-mapmode button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === M.mode)));
    mapSay(); mapStage.render(); kick();
  }

  // ---------- 7. the five kinds, each drawn from its own animals ----------
  const reasonOf = k => { const sh = K[k].shap, j = sh.reduce((b, v, i) => Math.abs(v) > Math.abs(sh[b]) ? i : b, 0); return `[${FEATS[j]}, ${sh[j] >= 0 ? "+" : "-"}${Math.abs(sh[j]).toFixed(2)}]`; };
  function kindsSheet() {
    $$(".cl-kind").forEach(box => {
      const k = +box.dataset.k, K0 = K[k];
      $(".cl-kn", box).textContent = K0.nm;
      $(".cl-ks", box).textContent = `${K0.n} animals, ${pct(K0.rate)} home within two weeks`;
      $(".cl-km", box).textContent = reasonOf(k);
    });
  }
  function kindDots() {
    $$("canvas.cl-ka").forEach(cv => {
      if (cv._s) return;
      const k = +cv.dataset.k;
      cv._s = stage(cv, {
        draw(g, w, h, c) {
          const a = ART && ART.k[k]; if (!a) return;
          const big = k >= 3, bleed = k === 4;
          let aw = big ? Math.min(w, (h - 34) * a.w) : Math.min(w, (h - 6) * a.w), ah = aw / a.w;
          if (!big && ah > h - 6) { ah = h - 6; aw = ah * a.w; }
          const ax = big ? (bleed ? w - aw * .94 : 0) : (w - aw) / 2, ay = big ? h - ah - (big ? 22 : 0) : h - ah - 3;
          const flags = shuffled[k], r = a.r ? a.r * aw / 1000 : clamp(Math.sqrt(.45 * aw * ah / a.p.length) * .3, 1.5, 6);
          g.lineWidth = Math.max(1.1, r * .3); g.strokeStyle = c.ink; g.fillStyle = c.ink;
          if (!big) { artDots(g, a, ax, ay, aw, r, flags); return; }
          // the purple frame of a waiting kind stands behind the animal: the paper round every dot covers it
          const f = aw / 1000, fx = ax + aw * (bleed ? .2 : .1), fw = aw * (bleed ? .5 : .62), fy = ay + 6, fh = ah * .9;
          g.save(); g.translate(fx + fw / 2, fy + fh / 2); g.rotate(bleed ? .035 : -.03); g.strokeStyle = c.spot; g.lineWidth = 6; g.strokeRect(-fw / 2, -fh / 2, fw, fh); g.restore();
          g.fillStyle = c.bg;
          for (const [set, rr] of [[a.o, 7], [a.p, 22]]) for (let j = 0; j < set.length; j += 2) { g.beginPath(); g.arc(ax + set[j] * f, ay + set[j + 1] * f, rr * f + 3, 0, 7); g.fill(); }
          const discs = v => { for (let j = 0; j < v.length; j += 3) { g.beginPath(); g.arc(ax + v[j] * f, ay + v[j + 1] * f, v[j + 2] * f, 0, 7); g.fill(); } };
          discs(a.h);
          g.fillStyle = c.ink; discs(a.e); artDots(g, { p: a.o }, ax, ay, aw, Math.max(1.05, aw / 520));
          artDots(g, a, ax, ay, aw, r, flags);
        }
      });
    });
    $$("svg.cl-kb").forEach(svg => {
      const k = +svg.dataset.k, W = svg.parentNode.clientWidth || 200, rh = 24, H = rh * 5 + 6, L = 62, cx = L + (W - L - 4) / 2, sc = (W - L - 12) / 2 / 1.9;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H); svg.innerHTML = "";
      el("line", { x1: cx, y1: 0, x2: cx, y2: H, class: "ln th" }, svg);
      FEATS.forEach((f, j) => {
        const v = K[k].shap[j], y = 3 + j * rh;
        el("text", { x: 0, y: y + 15 }, svg, f);
        el("rect", { x: Math.min(cx, cx + v * sc), y: y + 3, width: Math.max(1.5, Math.abs(v) * sc), height: 14, class: Math.abs(v) >= .4 ? (v >= 0 ? "fi" : "fs") : "neg" }, svg);
      });
    });
  }
  redraw.push(kindDots);
  let shuffled = [];   // which dot of a drawing is an animal that went home: the kind's own animals, shuffled with a fixed seed
  function kindFlags() { shuffled = K.map((k, a) => { const f = k.idx.map(i => !!D.y[i]), rn = rng(a + 41); for (let i = f.length - 1; i > 0; i--) { const j = Math.floor(rn() * (i + 1)); [f[i], f[j]] = [f[j], f[i]]; } return f; }); }

  // ---------- 8. a new arrival ----------
  const NEW = { age: 3.6, kg: 36, photos: 3, walks: 3, shy: 3 };
  const QS = [["age", a => a.age >= 8, "age 8 or more", "age 8+"], ["photos", a => a.photos >= 8, "8 photos or more", "8 photos+"], ["kg", a => a.kg >= 25, "weight 25 kg or more", "25 kg+"], ["age2", a => a.age < 2, "age under 2", "age under 2"], ["walks", a => a.walks >= 6, "6 walks a week or more", "6 walks+"], ["photos", a => a.photos >= 8, "8 photos or more", "8 photos+"]];
  function path(a) {   // the questions asked, with their answers, and the kind it ends in
    const p = [], ask = q => { const r = QS[q][1](a); p.push([q, r]); return r; };
    if (ask(0)) { ask(1); return [p, a.photos >= 8 ? 1 : 3]; }
    if (ask(2)) return [p, 4];
    if (ask(3)) { ask(4); return [p, a.walks >= 6 ? 2 : 0]; }
    ask(5); return [p, a.photos >= 8 ? 1 : 2];
  }
  const HELP = ["Puppies and kittens go home on their own. I would leave them alone.", "Photogenic stars go home on their own, whatever their age. I would leave them alone.", "Easy companions go home on their own. I would leave them alone.", "Shy seniors wait. I would try quiet meet-and-greets and foster homes. That is an idea, nobody has tried it.", "Big and bouncy animals wait. I would try training and more volunteer walks. That is an idea, nobody has tried it."];
  // when the animal described is far from the kind the questions end in, say so: the rules were fitted only on animals of the five kinds
  const MISFIT = [null, a => a.photos < 8 && `fewer than 8 photos`, a => a.walks < 6 && `fewer than 6 walks a week`, a => a.shy < 2 && `a shyness score under 2`, null];
  function drawRules() {
    const a = NEW, [p, kind] = path(a), taken = new Map(p.map(([q, r]) => [q, r]));
    const svg = $("#cl-rules"); if (svg) {
      const W = svg.parentNode.clientWidth || 760, H = 452; svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H); svg.innerHTML = "";
      const LW = 172, nw = clamp((W - LW) / 6.4, 80, 112), nh = 40, gp = (W - LW - 4 * nw - 4) / 4, colx = [0, 1, 2, 3].map(i => 2 + i * (nw + gp)), leafx = W - LW;
      const N = { 0: [colx[0], 131], 1: [colx[1], 34], 2: [colx[1], 229], 3: [colx[2], 316], 4: [colx[3], 250], 5: [colx[3], 382] };
      const LEAF = [[leafx, 14, 1], [leafx, 70, 3], [leafx, 150, 4], [leafx, 230, 2], [leafx, 286, 0], [leafx, 362, 1], [leafx, 418, 2]];
      const E = [[0, true, "q", 1], [0, false, "q", 2], [1, true, "l", 0], [1, false, "l", 1], [2, true, "l", 2], [2, false, "q", 3], [3, true, "q", 4], [3, false, "q", 5], [4, true, "l", 3], [4, false, "l", 4], [5, true, "l", 5], [5, false, "l", 6]];
      const hotNode = new Set(p.map(([q]) => q));
      const leafIdx = (() => { const m = taken; if (m.get(0)) return m.get(1) ? 0 : 1; if (m.get(2)) return 2; if (m.get(3)) return m.get(4) ? 3 : 4; return m.get(5) ? 5 : 6; })();
      E.forEach(([from, yes, type, to]) => {
        const f = N[from], t = type === "q" ? N[to] : [LEAF[to][0] - 4, LEAF[to][1] + 4];
        const hot = taken.has(from) && taken.get(from) === yes && (type === "l" ? to === leafIdx : hotNode.has(to));
        const x1 = f[0] + nw, y1 = f[1] + nh / 2, x2 = t[0], y2 = t[1] + (type === "q" ? nh / 2 : 8), mx = type === "q" ? Math.max(x1 + 28, x2 - 16) : Math.min(x1 + 60, x2 - 20);
        if (!hot) el("path", { d: `M${x1} ${y1} H${mx} V${y2} H${x2}`, class: "ln th", fill: "none" }, svg);
        el("text", { x: x1 + 5, y: yes ? y1 - 7 : y1 + 17, class: "lb" }, svg, yes ? "yes" : "no");
      });
      E.forEach(([from, yes, type, to]) => {   // the taken path last, on top
        const f = N[from], t = type === "q" ? N[to] : [LEAF[to][0] - 4, LEAF[to][1] + 4];
        if (!(taken.has(from) && taken.get(from) === yes && (type === "l" ? to === leafIdx : hotNode.has(to)))) return;
        const x1 = f[0] + nw, y1 = f[1] + nh / 2, x2 = t[0], y2 = t[1] + (type === "q" ? nh / 2 : 8), mx = type === "q" ? Math.max(x1 + 28, x2 - 16) : Math.min(x1 + 60, x2 - 20);
        el("path", { d: `M${x1} ${y1} H${mx} V${y2} H${x2}`, class: "sp", fill: "none", style: "stroke-width:6" }, svg);
      });
      Object.entries(N).forEach(([q, [x, y]]) => {
        const hot = hotNode.has(+q);
        el("rect", { x, y, width: nw, height: nh, class: "ln", fill: "none", style: hot ? "stroke-width:3" : "" }, svg);
        el("text", { x: x + nw / 2, y: y + 25, "text-anchor": "middle", style: hot ? "font-weight:600" : "" }, svg, QS[+q][3]);
      });
      LEAF.forEach(([x, y, kk], i) => {
        const hot = i === leafIdx;
        if (hot) el("rect", { x: x - 6, y: y - 3, width: LW, height: 28, class: "fs" }, svg);
        el("text", { x: x, y: y + 16, style: hot ? "fill:var(--bg);font-weight:600" : "" }, svg, KINDS[kk]);
      });
    }
    // the list version for narrow screens
    const ol = $("#cl-rules-list"); if (ol) {
      ol.innerHTML = "";
      [["age 8 or more", 0], ["8 photos or more", 1], ["weight 25 kg or more", 2], ["age under 2", 3], ["6 walks a week or more", 4], ["8 photos or more", 5]].forEach(([t, q]) => {
        const li = document.createElement("li"); const r = taken.get(q); li.textContent = r == null ? t : `${t}: ${r ? "yes" : "no"}`; if (r != null) li.className = "hot"; ol.appendChild(li);
      });
    }
    const K0 = K[kind], rule = a.age < 2 ? "fine" : "extra help";
    $("#cl-new-out").innerHTML = "";
    const out = $("#cl-new-out");
    const h = document.createElement("p"); h.className = "cl-res"; h.textContent = KINDS[kind]; out.appendChild(h);
    const p2 = document.createElement("p"); p2.textContent = `In my data ${K0.n} animals are this kind, and ${pct(K0.rate)} of them went home within two weeks. The age rule would call this one ${rule}.`; out.appendChild(p2);
    const bad = MISFIT[kind] && MISFIT[kind](a), p3 = document.createElement("p");
    p3.textContent = bad ? `The questions end at ${KINDS[kind]}, but no ${KINDS[kind].toLowerCase().replace(/s$/, "").replace("puppies and kittens", "puppy or kitten")} in my data has ${bad}. Treat this answer as a guess.` : HELP[kind]; out.appendChild(p3);
    miniMap(kind);
  }
  const miniCv = $("#cl-mini");
  let miniKind = 4;
  const miniStage = miniCv && stage(miniCv, {
    draw(g, w, h, c) {
      const pad = 10, S = Math.min(w, h) - 2 * pad, ox = (w - S) / 2, oy = (h - S) / 2, r = clamp(S / 110, 1.6, 3);
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < D.n; i++) {
        const hot = D.k[i] === miniKind; if (hot !== (pass === 1)) continue;
        g.globalAlpha = hot ? 1 : .28; g.fillStyle = hot ? c.spot : c.ink; g.beginPath(); g.arc(ox + D.sx[i] * S, oy + D.sy[i] * S, hot ? r * 1.2 : r, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
    }
  });
  function miniMap(k) { miniKind = k; miniStage && miniStage.render(); }
  function newControls() {
    const defs = { age: [.1, 15, .1, "years"], kg: [2, 48, 1, "kg"], photos: [0, 12, 1, ""], walks: [0, 14, 1, "a week"], shy: [0, 10, 1, "of 10"] };
    $$("#cl-new input[type=range]").forEach(inp => {
      const k = inp.dataset.k; inp.min = defs[k][0]; inp.max = defs[k][1]; inp.step = defs[k][2]; inp.value = NEW[k];
      const out = $(`#cl-v-${k}`);
      const say = () => { out.textContent = (k === "age" ? (+inp.value < 2 ? Math.round(+inp.value * 12) + " months" : (+inp.value).toFixed(1) + " years") : inp.value + (defs[k][3] ? " " + defs[k][3] : "")); };
      inp.addEventListener("input", () => { NEW[k] = +inp.value; say(); drawRules(); }); say();
    });
    const set = a => { Object.assign(NEW, a); $$("#cl-new input[type=range]").forEach(inp => { inp.value = NEW[inp.dataset.k]; inp.dispatchEvent(new Event("input")); }); };
    $("#cl-new-a")?.addEventListener("click", () => set(animal(D.a)));
    $("#cl-new-b")?.addEventListener("click", () => set(animal(D.b)));
    $("#cl-new-r")?.addEventListener("click", () => set(animal(Math.floor(Math.random() * D.n))));
  }

  // ---------- 9. what the age rule gets wrong ----------
  const wrongCv = $("#cl-wrong");
  const W = { rule: "age", t: 1 };
  function wrongCounts() {
    const c = { under: [0, 0, 0], over: [0, 0, 0] };   // [animals, wrong calls, wrong among those that waited or went home]
    for (let i = 0; i < D.n; i++) {
      const ok = W.rule === "age" ? (D.age[i] < 2) === !!D.y[i] : (kindOf(animal(i)) !== 3 && kindOf(animal(i)) !== 4) === !!D.y[i];
      const b = D.age[i] < 2 ? c.under : c.over; b[0]++; if (!ok) b[1]++;
    }
    return c;
  }
  stage(wrongCv, {
    draw(g, w, h, c) {
      const narrow = w < 640, pad = clamp(w * .04, 20, 64), top = narrow ? 80 : 84, bot = narrow ? 80 : 74, gap = 40, bw = w - 2 * pad - gap, bh = h - top - bot;
      const under = [], over = []; for (let i = 0; i < D.n; i++) (D.age[i] < 2 ? under : over).push(i);
      const pitch = Math.sqrt(bh * bw / D.n), w1 = bw * under.length / D.n, w2 = bw - w1, x1 = pad, x2 = pad + w1 + gap;
      const wrongOf = i => (W.rule === "age" ? (D.age[i] < 2) !== !!D.y[i] : (kindOf(animal(i)) <= 2) !== !!D.y[i]);
      // blade between the two blocks
      g.fillStyle = c.spot; g.fillRect(x1 + w1 + gap / 2 - 6, top - 14, 12, bh + 28);
      const blocks = [[under, x1, w1], [over, x2, w2]], cnt = [0, 0];
      g.lineWidth = 1.6;
      blocks.forEach(([list, bx, bwid], b) => {
        const cols = Math.max(1, Math.floor(bwid / pitch)), rows = Math.ceil(list.length / cols), px = bwid / cols, py = bh / rows, r = Math.min(px, py) * .36;
        const ord = list.slice().sort((a, b2) => (D.k[a] < 0 ? 9 : D.k[a]) - (D.k[b2] < 0 ? 9 : D.k[b2]) || (wrongOf(b2) - wrongOf(a)) || a - b2);
        ord.forEach((i, j) => {
          const x = bx + (j % cols + .5) * px, y = top + (Math.floor(j / cols) + .5) * py, bad = wrongOf(i); if (bad) cnt[b]++;
          g.strokeStyle = g.fillStyle = bad ? c.spot : c.ink; g.beginPath(); g.arc(x, y, r, 0, 7);
          if (D.y[i]) g.fill(); else g.stroke();
        });
      });
      const total = cnt[0] + cnt[1];
      const ys = narrow ? 20 : 0;
      mark(g, c, x1, 22, `[under two: ${under.length}]`); mark(g, c, x2 + (narrow ? 8 : 0), 22 + ys, `[two and over: ${over.length}]`);
      const t1 = W.rule === "age" ? `[${cnt[0]} waited anyway]` : `[${cnt[0]} wrong calls]`, t2 = W.rule === "age" ? `[${cnt[1]} went home anyway]` : `[${cnt[1]} wrong calls]`;
      mark(g, c, x1, h - 52 + (narrow ? 0 : 22), t1); mark(g, c, x2 + (narrow ? 8 : 0), h - 30, t2);
      const bn = $("#cl-wrong-n"); if (bn && bn.textContent !== String(total)) { bn.textContent = total; }
      const bt = $("#cl-wrong-t"); if (bt) bt.textContent = W.rule === "age"
        ? `of 1,000 animals got a call from the age rule that did not fit what happened: ${cnt[0]} under two waited anyway, ${cnt[1]} sent for extra help went home within two weeks.`
        : `of 1,000 animals got a call from the five kinds that did not fit what happened: ${cnt[0]} under two, ${cnt[1]} from two up.`;
    }
  });

  // ---------- wiring ----------
  redraw.push(() => { if (K) drawRules(); });
  function rebuild() { if (D) redraw.forEach(f => f()); }
  let rt = 0;
  new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(rebuild, 120); }).observe(document.body);
  document.addEventListener("themechange", () => requestAnimationFrame(() => { rebuild(); stages.forEach(s => s.render()); }));

  Promise.all([fetch(root.dataset.animals).then(r => r.json()), fetch(root.dataset.art).then(r => r.json())]).then(([d, art]) => {
    D = d; ART = art; D.shapList = Object.keys(d.shap);
    ["photos", "age", "kg", "vacc"].forEach(f => FR[f === "kg" ? "weight" : f] = D[f]);
    kindStats(); kindFlags(); kindsSheet(); rebuild(); newControls(); drawRules(); twinsGo();
    stages.forEach(s => s.fit());
    $$("#cl-mappos button").forEach(b => b.addEventListener("click", () => { M.touched = true; setMap(+b.dataset.pos); }));
    $$("#cl-mapmode button").forEach(b => b.addEventListener("click", () => { M.touched = true; setMap(undefined, b.dataset.mode); }));
    $$("#cl-wrongrule button").forEach(b => b.addEventListener("click", () => { W.rule = b.dataset.rule; $$("#cl-wrongrule button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); stages.forEach(s => s.cv === wrongCv && s.render()); }));
    // the map starts on the raw columns and, unless the reader has pressed something, moves by itself to the SHAP values and then the five kinds
    const hint = $("#cl-map-hint");
    if (still.matches) { if (hint) hint.textContent = "Press the buttons to move the animals between the maps."; M.to = M.from = 2; M.t = 1; setMap(2, "outcome"); }
    else {
      M.to = M.from = 0; M.t = 1; setMap(0, "outcome");
      let started = false;
      new IntersectionObserver(es => { if (es[0].isIntersecting && !started) { started = true;
        setTimeout(() => { if (M.touched) return; setMap(2); setTimeout(() => { if (!M.touched) setMap(undefined, "kinds"); }, 2300); }, 700); } }, { threshold: .4 }).observe(mapCv);
    }
  });
})();
