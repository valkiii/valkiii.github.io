// pydata: every drawing is built here as inline SVG at the width of its sheet. The people, start-ups and odds are invented (media/stories/pydata/*.json,
// made by plans/articles/pydata-data/build_pydata.py). The only real numbers on the page are in the text and in the "six in every twenty" drawing, and they are from the paper.
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg", still = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = u => u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2, smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const S = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  const T = (parent, x, y, str, a) => { const t = S("text", Object.assign({ x, y }, a || {}), parent); t.textContent = str; return t; };
  const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10 < 4 ? n % 10 : 0]);
  const rngOf = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  // draw into host at its current width, again whenever the width changes
  function fit(host, render) { let w = 0; const go = () => { const nw = Math.round(host.getBoundingClientRect().width); if (nw && nw !== w) { w = nw; render(w); } }; new ResizeObserver(go).observe(host); go(); }
  // a printed grey of ink dots, one per drawing
  let pn = 0;
  function stipple(svg, r, cell) { const id = "pd-st" + (++pn), p = S("pattern", { id, width: cell, height: cell, patternUnits: "userSpaceOnUse" }, S("defs", {}, svg)); S("circle", { cx: cell / 2, cy: cell / 2, r, style: "fill:var(--ink)" }, p); return `url(#${id})`; }
  const svgIn = (host, w, h) => { host.textContent = ""; return S("svg", { viewBox: `0 0 ${w} ${h}`, width: w, height: h, "aria-hidden": "true" }, host); };
  const tell = (el, s) => { if (el.textContent !== s) el.textContent = s; };   // a live region is written only when its words change
  const load = url => fetch(url).then(r => r.json());
  const head = document.querySelector(".art-pydata .cv");
  if (!head) return;
  const bad = () => document.querySelector(".art").classList.add("pd-nodata");


  walk(); finding(); lastSheet();
  load(head.dataset.toy).then(fold).catch(bad);
  load(head.dataset.world).then(time).catch(bad);
  load(head.dataset.bets).then(bet).catch(bad);

  // ---------------------------------------------------------------- one person, three jobs: three name badges and a thread
  function walk() {
    const host = $("pd-walk"), say = $("pd-walk-say"), next = $("pd-next"), again = $("pd-again");
    const says = ["Ines works at start-up A. Nothing links A to anything yet.",
      "Ines takes a role at B. A and B now share a person, so a heavy line joins them.",
      "Her third job makes two lines at once, B to C and A to C, because she has worked at all three."];
    let st = 0, u = 1, raf = 0, G = null;
    const bands = [[0, 1, 1], [1, 2, 2], [0, 2, 2]];            // badge a, badge b, the state in which the band appears
    function build(w) {
      const tall = innerWidth < 861, bw = tall ? clamp(w * .34, 104, 150) : clamp(w * .27, 170, 232), bh = Math.round(bw * 1.3), h = tall ? Math.round(bh * 2.9) : Math.round(clamp(w * .7, 440, 620));
      const Cn = tall ? [{ x: w * .28, y: bh * .62 }, { x: w * .72, y: h * .5 }, { x: w * .3, y: h - bh * .62 }] : [{ x: w * .15, y: h - bh * .62 }, { x: w * .5, y: bh * .62 }, { x: w * .85, y: h - bh * .62 }];
      const svg = svgIn(host, w, h), fill = stipple(svg, 1.3, 5), hole = Cn.map(c => ({ x: c.x, y: c.y - bh / 2 + bh * .13 }));
      G = { svg, hole, bands: [], bw, bh };
      bands.forEach(([a, b]) => G.bands.push(S("line", { x1: Cn[a].x, y1: Cn[a].y, x2: Cn[b].x, y2: Cn[b].y, class: "ln", style: `stroke-width:${tall ? 8 : 14};stroke-linecap:butt` }, svg)));
      G.ribbon = [];
      Cn.forEach((c, i) => {
        const x = c.x - bw / 2, y = c.y - bh / 2, g = S("g", {}, svg);
        S("rect", { x, y, width: bw, height: bh, rx: 12, style: "fill:var(--bg)" }, g);
        S("rect", { x, y, width: bw, height: bh * .2, style: `fill:${fill}` }, g);
        S("rect", { x, y, width: bw, height: bh, rx: 12, class: "ln", style: "stroke-width:3" }, g);
        S("rect", { x: c.x - bw * .12, y: hole[i].y - 7, width: bw * .24, height: 14, rx: 7, style: "fill:var(--bg);stroke:var(--ink);stroke-width:2" }, g);
        const L = T(g, c.x, y + bh * .66, "ABC"[i], { "text-anchor": "middle" }); L.style.cssText = `font:800 ${Math.round(bh * .46)}px var(--display);letter-spacing:-.05em`;
        const lb = T(g, c.x, y + bh - (tall ? 40 : 46), "start-up", { "text-anchor": "middle" }); lb.style.fontSize = tall ? "14px" : "17px";
        const rb = S("g", {}, g); S("rect", { x: x + 8, y: y + bh - (tall ? 34 : 38), width: bw - 16, height: tall ? 26 : 30, class: "fs" }, rb); const rt = T(rb, c.x, y + bh - (tall ? 15 : 17), "Ines", { "text-anchor": "middle", class: "in" }); rt.style.fontSize = tall ? "15px" : "17px"; G.ribbon.push(rb);
      });
      const sag = tall ? 16 : 34, pts = [hole[0], hole[1], hole[2]], ctl = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + sag });
      const c1 = ctl(pts[0], pts[1]), c2 = ctl(pts[1], pts[2]);
      G.thread = S("path", { d: `M${pts[0].x},${pts[0].y} Q${c1.x},${c1.y} ${pts[1].x},${pts[1].y} Q${c2.x},${c2.y} ${pts[2].x},${pts[2].y}`, class: "sp", style: "stroke-width:4;stroke-linecap:round" }, svg);
      G.len = G.thread.getTotalLength(); G.knots = pts.map(p => S("circle", { cx: p.x, cy: p.y, r: 6, style: "fill:var(--spot)" }, svg));
      G.me = S("g", {}, svg); S("circle", { r: 14, class: "fs", style: "stroke:var(--bg);stroke-width:3" }, G.me); const mt = T(G.me, 0, -22, "Ines", { "text-anchor": "middle", class: "halo" }); mt.style.fontSize = tall ? "15px" : "17px"; G.meT = mt;
      draw();
    }
    function draw() {
      if (!G) return;
      bands.forEach(([a, b, s], i) => { const l = G.bands[i], d = Math.hypot(l.x2.baseVal.value - l.x1.baseVal.value, l.y2.baseVal.value - l.y1.baseVal.value); l.style.strokeDasharray = d; l.style.strokeDashoffset = st > s ? 0 : st === s ? d * (1 - ease(u)) : d; });
      const first = G.len * .5, D = st === 0 ? 0 : st === 1 ? first * ease(u) : first + first * ease(u) * (st === 2 ? 1 : 0);
      const dd = st === 0 ? 0 : st === 1 ? first * ease(u) : first + first * ease(u);
      G.thread.style.strokeDasharray = G.len; G.thread.style.strokeDashoffset = G.len - dd;
      const p = G.thread.getPointAtLength(dd); G.me.setAttribute("transform", `translate(${p.x},${p.y})`); G.meT.style.opacity = u < 1 ? 1 : 0;      // at rest the ribbon already carries her name
      G.knots.forEach((k, i) => k.style.opacity = i < st || (i === st && u >= 1) ? 1 : 0);
      G.ribbon.forEach((r, i) => r.style.opacity = i < st ? 1 : i === st ? (st === 0 ? 1 : smooth((u - .7) / .3)) : 0);
      next.setAttribute("aria-disabled", st >= 2);
    }
    function go(to) {
      st = to; say.textContent = says[st]; cancelAnimationFrame(raf);
      if (still.matches || st === 0) { u = 1; draw(); return; }
      u = 0; const t0 = performance.now(); (function tick(now) { u = clamp((now - t0) / 1400, 0, 1); draw(); if (u < 1) raf = requestAnimationFrame(tick); })(t0);
    }
    next.addEventListener("click", () => { if (st < 2) go(st + 1); });
    again.addEventListener("click", () => go(0));
    fit(host, build); go(0);
  }

  // ---------------------------------------------------------------- the climax: a sheet of paper with the people's names folds away, the companies' links stay
  function fold(D) {
    const host = $("pd-fold"), say = $("pd-fold-say"), btn = $("pd-fold-btn"), rng = $("pd-fold-r"), label0 = host.getAttribute("aria-label");
    const ix = new Map(D.companies.map((c, i) => [c, i]));
    let t = 0, raf = 0, G = null;
    const words = tt => tt < .02 ? "Five invented people, ten invented companies and 14 jobs. Each line is one person working at one company."
      : tt > .98 ? "Ten companies and 14 links. The six heavy ones are Alice's." : "Folding the people away.";
    function build(w) {
      const tall = w < 640, h = tall ? 530 : Math.round(clamp(innerHeight - 120, 580, 960)), PW = Math.round(w * (tall ? .88 : .76)), C = Math.round(PW / 2);
      const svg = svgIn(host, w, h), defs = S("defs", {}, svg), n = ++pn;
      const pat = S("pattern", { id: "pd-bk" + n, width: 6, height: 6, patternUnits: "userSpaceOnUse" }, defs); S("circle", { cx: 3, cy: 3, r: 1.5, style: "fill:var(--bg)" }, pat);
      const lg = S("linearGradient", { id: "pd-sh" + n, x1: 0, x2: 1, y1: 0, y2: 0 }, defs); S("stop", { offset: 0, style: "stop-color:var(--bg);stop-opacity:0" }, lg); S("stop", { offset: 1, style: "stop-color:var(--bg);stop-opacity:.55" }, lg);
      const fs = tall ? 28 : clamp((C - 48) / 4.3, 56, 92), nx = tall ? 14 : 28, pad = h * .05, rc0 = tall ? 11 : 17, rc1 = tall ? 20 : 36;
      const rowY = i => pad + (h - 2 * pad) * (i + .5) / D.people.length, colX = w - (tall ? 24 : 84), padC = tall ? 30 : 52;
      const colC = D.companies.map((c, i) => ({ x: colX, y: padC + (h - 2 * padC) * i / 9 }));
      const x0 = tall ? w * .14 : w * .44, x1 = w - (tall ? w * .1 : 110), y0 = tall ? 40 : 64, y1 = tall ? h * .62 : h - 64;
      const AT = { F: [.3, 0], C: [.42, .22], A: [.82, .22], E: [1, .02], B: [.42, .5], I: [.82, .5], J: [.68, .74], D: [.25, .76], H: [0, .94], G: [.45, 1] };   // set by hand so that all 14 links can be counted
      const net = D.companies.map(c => ({ x: lerp(x0, x1, AT[c][0]), y: lerp(y0, y1, AT[c][1]) }));
      G = { w, h, PW, C, tall, rc0, rc1, colC, net, lines: [], links: [], discs: [] };
      G.gC = S("g", {}, svg); G.gL = S("g", {}, svg); G.gD = S("g", {}, svg);
      G.stack = S("g", {}, svg);
      S("rect", { x: C, y: 0, width: PW - C, height: h, style: "fill:var(--ink)" }, G.stack);
      S("line", { x1: C, y1: 0, x2: C, y2: h, class: "ln", style: "stroke:var(--bg);stroke-dasharray:6 9;opacity:.5" }, G.stack);
      G.gB = S("g", {}, G.stack);
      G.flap = S("g", {}, G.stack);
      G.front = S("g", {}, G.flap); G.back = S("g", {}, G.flap);
      S("rect", { x: 0, y: 0, width: C, height: h, style: "fill:var(--ink)" }, G.front);
      S("rect", { x: 0, y: 0, width: C, height: h, style: "fill:var(--ink)" }, G.back); S("rect", { x: 0, y: 0, width: C, height: h, style: "fill:var(--bg);opacity:.16" }, G.back);
      G.shade = S("rect", { x: 0, y: 0, width: C, height: h, style: `fill:url(#pd-sh${n});opacity:0` }, G.flap);
      D.people.forEach((p, i) => {
        const y = rowY(i), tx = T(G.front, nx, y + fs * .34, p.name, {}); tx.style.cssText = `font:800 ${fs}px var(--display);letter-spacing:-.03em;fill:var(--bg)`;
        const len = tx.getComputedTextLength() || fs * 3.9, sx = nx + len + (tall ? 8 : 16);
        p.at.forEach(c => {
          const e = colC[ix.get(c)], yAt = x => y + (e.y - y) * (x - sx) / (e.x - sx), wd = i === 0 ? (tall ? 2.4 : 3.4) : (tall ? 1 : 1.6), st = `stroke:var(--bg);stroke-width:${wd}`;
          const A = S("line", { x1: sx, y1: y, x2: C, y2: yAt(C), class: "ln", style: st }, G.front), B = S("line", { x1: C, y1: yAt(C), x2: PW, y2: yAt(PW), class: "ln", style: st }, G.gB);
          const Cc = S("line", { class: "ln", style: `stroke-width:${wd}` }, G.gC); G.lines.push({ B, Cc, px: PW, py: yAt(PW), c: ix.get(c) });
        });
      });
      D.edges.forEach(([a, b]) => { const own = D.people.findIndex(p => p.at.includes(a) && p.at.includes(b)); G.links.push({ a: ix.get(a), b: ix.get(b), el: S("line", { class: "ln", style: `stroke-width:${own === 0 ? (tall ? 6 : 10) : (tall ? 2 : 3)};stroke-linecap:butt` }, G.gL) }); });
      D.companies.forEach(c => { const g = S("g", {}, G.gD), ci = S("circle", { class: "fi" }, g), tx = T(g, 0, 0, c, { "text-anchor": "middle", class: "in" }); G.discs.push({ g, ci, tx }); });
      // the real totals, printed large where the paper was
      G.nums = S("g", { style: "opacity:0" }, svg);
      const rows = [["36,278", "people"], ["41,830", "companies"], ["135,099", "links"]], nf = tall ? 36 : clamp((x0 - 70) / 4.1, 44, 84);
      const nx0 = tall ? 16 : 36, top0 = tall ? h * .73 : h - 44 - 3 * (nf + 46) - 4;
      T(G.nums, nx0, top0, "In the study", { class: "lab" });
      rows.forEach(([nm, lb], i) => {
        const y = tall ? top0 + 44 + i * 44 : top0 + 20 + nf + i * (nf + 46);
        const a = T(G.nums, nx0, y, nm, {}); a.style.cssText = `font:800 ${nf}px var(--display);letter-spacing:-.04em;fill:var(--ink)`;
        if (tall) T(G.nums, nx0 + nf * 4.5, y, lb, { class: "lab" }); else T(G.nums, nx0, y + 24, lb, { class: "lab" });
      });
      set(t);
    }
    function set(tt) {
      if (!G) return; t = tt;
      const u1 = clamp(tt / .5, 0, 1), s = Math.cos(Math.PI * ease(u1)), slide = smooth((tt - .5) / .35) * (G.PW + 40), fp = 1 - smooth((tt - .25) / .25), e = smooth((tt - .45) / .5), fc = smooth((tt - .65) / .3), fn = smooth((tt - .88) / .12);
      G.stack.setAttribute("transform", `translate(${-slide},0)`);
      G.flap.setAttribute("transform", `matrix(${s},0,0,1,${G.C * (1 - s)},0)`);
      G.front.style.display = s > .001 ? "" : "none"; G.back.style.display = s > .001 ? "none" : "";
      G.shade.style.opacity = Math.sin(Math.PI * ease(u1)) * .9; G.gB.style.opacity = fp;
      const cp = G.colC.map((p, i) => ({ x: lerp(p.x, G.net[i].x, e), y: lerp(p.y, G.net[i].y, e) }));
      G.lines.forEach(o => { o.Cc.setAttribute("x1", o.px); o.Cc.setAttribute("y1", o.py); o.Cc.setAttribute("x2", cp[o.c].x); o.Cc.setAttribute("y2", cp[o.c].y); o.Cc.style.opacity = fp; });
      G.links.forEach(o => { const a = cp[o.a], b = cp[o.b], L = Math.hypot(a.x - b.x, a.y - b.y); o.el.setAttribute("x1", a.x); o.el.setAttribute("y1", a.y); o.el.setAttribute("x2", b.x); o.el.setAttribute("y2", b.y); o.el.style.strokeDasharray = L; o.el.style.strokeDashoffset = L * (1 - fc); o.el.style.display = fc > 0 ? "" : "none"; });
      const r = lerp(G.rc0, G.rc1, e), f = lerp(13, G.tall ? 20 : 30, e);
      G.discs.forEach((o, i) => { o.g.setAttribute("transform", `translate(${cp[i].x},${cp[i].y})`); o.ci.setAttribute("r", r); o.tx.setAttribute("y", f * .35); o.tx.style.fontSize = f + "px"; });
      G.nums.style.opacity = fn;
      rng.value = Math.round(tt * 100); tell(say, words(tt)); btn.textContent = tt > .5 ? "Unfold" : "Fold the people away";
      host.setAttribute("aria-label", tt > .98 ? "The paper has folded away with the five names. What is left are ten discs, A to J, joined by heavy lines, Alice's the heaviest, and the study's totals in large type: 36,278 people, 41,830 companies and 135,099 links." : label0);
    }
    function glide(to) {
      cancelAnimationFrame(raf); if (still.matches) { set(to); return; }
      const from = t, t0 = performance.now(), dur = 3400 * Math.abs(to - from) + 200;
      (function tick(now) { const u = clamp((now - t0) / dur, 0, 1); set(lerp(from, to, u)); if (u < 1) raf = requestAnimationFrame(tick); })(t0);
    }
    btn.addEventListener("click", () => glide(t > .5 ? 0 : 1));
    rng.addEventListener("input", () => { cancelAnimationFrame(raf); set(rng.value / 100); });
    fit(host, build); document.fonts && document.fonts.ready.then(() => { if (G) build(G.w); });
  }

  // ---------------------------------------------------------------- a printed target of hops, around one start-up of an invented world, month by month
  function time(W) {
    const host = $("pd-time"), say = $("pd-time-say"), play = $("pd-t-play"), rng = $("pd-t-r"), hops = $("pd-hops"), hopsUnit = hops.nextElementSibling;
    const ids = Object.keys(W.born).map(Number), TT = W.T, STEPS = W.steps, K = 3, order = ids.slice().sort((a, b) => W.angle[a] - W.angle[b]);
    let m = still.matches ? STEPS : 0, centre = TT, playing = false, last = 0, raf = 0, vis = false, started = false, G = null, blend = 1, prev = null, braf = 0, shown = null;
    const back = document.createElement("button"); back.type = "button"; back.className = "btn"; back.textContent = "Back to T"; back.hidden = true; play.parentNode.appendChild(back);
    const adjC = [], layC = new Map(), gap = k => k > K ? .5 : 1.15 / k, wedge = k => k > K ? Math.PI * .75 : Math.PI / 4;     // every ring leaves a gap where its label stands
    const adj = s => { if (adjC[s]) return adjC[s]; const a = {}; ids.forEach(c => a[c] = []); W.edges.forEach(([x, y, st]) => { if (st <= s && W.born[x] <= s && W.born[y] <= s) { a[x].push(y); a[y].push(x); } }); return adjC[s] = a; };
    // unit-circle layout around one start-up in one month: ring d holds everyone d hops away, spread evenly in their usual order; the unlinked wait on the rim
    function layout(s, c) {
      const key = s + "|" + c; if (layC.has(key)) return layC.get(key);
      const out = { rho: {}, ang: {}, par: {}, reach: 0, sum: 0 };
      if (W.born[c] > s) { const l = order.filter(o => W.born[o] <= s); l.forEach((o, i) => { out.rho[o] = K + .62; out.ang[o] = wedge(K + .62) + gap(K + .62) / 2 + (2 * Math.PI - gap(K + .62)) * (i + .5) / l.length; }); }
      else {
        const a = adj(s), d = { [c]: 0 }, q = [c]; out.par[c] = null;
        for (let i = 0; i < q.length; i++) for (const v of a[q[i]]) if (!(v in d)) { d[v] = d[q[i]] + 1; out.par[v] = q[i]; q.push(v); }
        const rings = {}; order.forEach(o => { if (W.born[o] > s || o === c) return; const k = o in d ? Math.min(d[o], K) : K + .62; (rings[k] = rings[k] || []).push(o); if (o in d) { out.reach++; out.sum += d[o]; } });
        out.rho[c] = 0; out.ang[c] = 0;
        for (const k in rings) { const l = rings[k]; l.forEach((o, i) => { out.rho[o] = +k; out.ang[o] = wedge(+k) + gap(+k) / 2 + (2 * Math.PI - gap(+k)) * (i + .5) / l.length; }); }
      }
      layC.set(key, out); return out;
    }
    const xy = (lay, o) => lay.rho[o] === undefined ? null : { x: G.cx + Math.cos(lay.ang[o]) * lay.rho[o] * G.step, y: G.cy + Math.sin(lay.ang[o]) * lay.rho[o] * G.step };
    function build(w) {
      const h = w, svg = svgIn(host, w, h), R = w / 2 - 10, step = R / (K + 1), rim = K + 1; svg.removeAttribute("aria-hidden"); const dots = stipple(svg, 1.2, 6), tall = w < 560;
      G = { svg, w, h, R, step, cx: w / 2, cy: h / 2, nd: {}, ed: {}, tall };
      for (let k = rim; k >= 1; k--) { S("circle", { cx: G.cx, cy: G.cy, r: step * k, class: "ln", style: `fill:${(rim - k) % 2 === 0 ? dots : "var(--bg)"};stroke-width:${k === rim ? 1.5 : 2.5}${k === rim ? ";stroke-dasharray:3 5" : ""}` }, svg); }
      for (let k = 1; k <= K; k++) { const a = Math.PI / 4, tt = T(svg, G.cx + Math.cos(a) * step * k - (k === K ? (tall ? 14 : 18) : 0), G.cy + Math.sin(a) * step * k + 6, k === K ? K + " or more" : k + (k === 1 ? " hop" : " hops"), { class: "halo", "text-anchor": "middle" }); tt.style.fontSize = tall ? "14px" : "17px"; }
      const rl = T(svg, G.cx + Math.cos(Math.PI * .75) * step * (K + .62), G.cy + Math.sin(Math.PI * .75) * step * (K + .62) + 6, "no path yet", { class: "halo dim", "text-anchor": "middle" }); rl.style.fontSize = tall ? "14px" : "17px";
      G.eg = S("g", {}, svg); ids.forEach(c => G.ed[c] = S("line", { class: "ln th", style: "opacity:.55" }, G.eg));
      const ng = S("g", { role: "group", "aria-label": "Start-ups. Arrow keys move between them, Enter puts the one you are on in the middle." }, svg);
      order.forEach((c, i) => {
        const g = S("g", { role: "button", tabindex: i === 0 ? 0 : -1, "aria-label": c === TT ? "Start-up T. Put it in the middle." : `Start-up ${c}. Put it in the middle.` }, ng);
        S("circle", { r: tall ? 16 : 20, style: "fill:transparent" }, g);
        const dot = S("circle", { r: 8, class: c === TT ? "fs" : "fi", style: "stroke:var(--bg);stroke-width:2" }, g), tx = T(g, 0, 0, "", { "text-anchor": "middle", class: c === TT ? "in" : "halo" });
        g.addEventListener("click", () => pick(c));
        g.addEventListener("keydown", e => {
          const j = order.indexOf(c), mv = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(c); }
          else if (mv || e.key === "Home" || e.key === "End") { e.preventDefault(); const n = e.key === "Home" ? 0 : e.key === "End" ? order.length - 1 : (j + mv + order.length) % order.length; order.forEach((o, k) => G.nd[o].g.setAttribute("tabindex", k === n ? 0 : -1)); G.nd[order[n]].g.focus(); }
        });
        G.nd[c] = { g, dot, tx };
      });
      shown = null; draw();
    }
    const pos = (s0, s1, f, c) => {
      const A = layout(s1, centre), p1 = xy(A, c); if (!p1) return null;
      const B = W.born[centre] <= s0 ? layout(s0, centre) : A, p0 = W.born[c] <= s0 ? (xy(B, c) || p1) : p1;
      return { x: lerp(p0.x, p1.x, f), y: lerp(p0.y, p1.y, f) };
    };
    function draw() {
      if (!G) return;
      const s0 = Math.floor(m), s1 = Math.min(STEPS, Math.ceil(m)), f = s1 === s0 ? 0 : m - s0, P = {}, lay = layout(s1, centre), sr = Math.round(m);
      ids.forEach(c => { let p = W.born[c] <= s1 ? pos(s0, s1, f, c) : null; if (p && blend < 1 && prev && prev[c]) p = { x: lerp(prev[c].x, p.x, ease(blend)), y: lerp(prev[c].y, p.y, ease(blend)) }; if (p) P[c] = p; });
      ids.forEach(c => {
        const el = G.nd[c], p = P[c]; el.g.style.display = p ? "" : "none";
        if (p) {
          const isC = c === centre, r = isC ? (G.tall ? 18 : 25) : c === TT ? (G.tall ? 11 : 14) : (G.tall ? 5 : 8.5), gr = W.born[c] === s1 && s1 > s0 ? f : 1;
          el.g.setAttribute("transform", `translate(${p.x},${p.y})`); el.dot.setAttribute("r", r * gr);
          el.dot.setAttribute("class", isC ? (c === TT ? "fs" : "fi") : c === TT ? "fs" : "fi");
          const label = c === TT ? "T" : isC ? String(c) : ""; el.tx.textContent = label;
          el.tx.setAttribute("class", "in"); el.tx.setAttribute("y", isC ? 6 : 5); el.tx.style.fontSize = isC ? (G.tall ? "16px" : "20px") : "14px";
        }
        const par = lay.par[c], eg = G.ed[c], q = par == null ? null : P[par];
        eg.style.display = p && q && W.born[c] <= s1 ? "" : "none"; if (p && q) { eg.setAttribute("x1", p.x); eg.setAttribute("y1", p.y); eg.setAttribute("x2", q.x); eg.setAttribute("y2", q.y); }
      });
      const rk = W.rank[sr] && W.rank[sr][centre], name = centre === TT ? "T" : "start-up " + centre, here = layout(sr, centre);
      rng.value = sr; back.hidden = centre === TT;
      let txt;
      hops.hidden = false;
      if (W.born[centre] > sr) { txt = `Month ${sr}. T does not exist yet.`; hops.hidden = true; hopsUnit.textContent = "T is not here yet"; }
      else if (here.reach === 0) { txt = `Month ${sr}. In the middle: ${name}. It has no links yet, so there is nothing to count and it sits alone.`; hops.hidden = true; hopsUnit.textContent = "no links yet, nothing to count"; }
      else { const avg = here.sum / here.reach; hops.textContent = avg.toFixed(1); hopsUnit.textContent = " hops on average"; txt = `Month ${sr}. In the middle: ${name}. It reaches ${here.reach} of the ${W.n[sr] - 1} others and is ${ord(rk + 1)} of ${W.n[sr]} by closeness.`; }
      if (txt !== shown) { shown = txt; tell(say, txt); }
    }
    function pick(c) {
      if (c === centre || !G) return; go(false);
      const s0 = Math.floor(m), s1 = Math.min(STEPS, Math.ceil(m)), f = s1 === s0 ? 0 : m - s0; prev = {}; ids.forEach(o => { const p = W.born[o] <= s1 ? pos(s0, s1, f, o) : null; if (p) prev[o] = p; });
      centre = c; cancelAnimationFrame(braf); blend = 0; shown = null;
      if (still.matches) { blend = 1; draw(); return; }
      const t0 = performance.now(); (function tick(now) { blend = clamp((now - t0) / 700, 0, 1); draw(); if (blend < 1) braf = requestAnimationFrame(tick); })(t0);
    }
    back.addEventListener("click", () => { pick(TT); if (G) G.nd[TT].g.focus({ preventScroll: true }); });
    function loop(now) {
      raf = 0; if (!playing || !vis) return;
      m = Math.min(STEPS, m + Math.min(.1, (now - last) / 1000) * 2.6); last = now; draw();
      if (m >= STEPS) { go(false); return; }
      raf = requestAnimationFrame(loop);
    }
    function go(on) {
      const was = playing; playing = on; play.setAttribute("aria-pressed", on); play.textContent = on ? "Pause" : "Play the months";
      say.setAttribute("aria-live", on ? "off" : "polite");     // a screen reader hears the month only when playing stops
      if (on) { if (m >= STEPS) m = 0; last = performance.now(); if (!raf) raf = requestAnimationFrame(loop); }
      else if (was) { shown = null; draw(); }
    }
    play.addEventListener("click", () => go(!playing));
    rng.addEventListener("input", () => { go(false); m = +rng.value; draw(); });
    new IntersectionObserver(e => { vis = e[0].isIntersecting; if (!vis) { cancelAnimationFrame(raf); raf = 0; } else if (playing && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } else if (!started && !still.matches && e[0].intersectionRatio > .45) { started = true; m = Math.max(0, W.born[TT] - 1); draw(); go(true); } }, { threshold: [0, .5] }).observe(host);
    fit(host, build);
  }

  // ---------------------------------------------------------------- the bet, on the screen of the lecture hall
  function bet(B) {
    const host = $("pd-bet"), say = $("pd-bet-say"), nxt = $("pd-bet-next"), meEl = $("pd-me"), rkEl = $("pd-rk"), hall = host.parentNode, crop = hall.querySelector(".pd-crop");
    const R = B.rounds, score = { n: 0, me: 0, rk: 0 }, SW = 436, SH = 420, L = i => "abcdefghijkl"[i];
    let idx = Math.floor(Math.random() * R.length), picked = -1, busy = false, raf = 0, G = null;
    function place() {       // lay the drawn screen over the screen of the poster art, whatever the crop of the sheet is
      const cs = getComputedStyle(hall), v = n => parseFloat(cs.getPropertyValue(n)), W = crop.clientWidth, H = crop.clientHeight; if (!W) return;
      const k = Math.max(W / v("--cw"), H / v("--ch")), left = (W - k * v("--cw")) / 2 - k * v("--cx0"), top = (H - k * v("--ch")) / 2 - k * v("--cy0"), sc = k * 500 / SW;
      host.style.width = SW + "px"; host.style.height = SH + "px"; host.style.transform = `translate(${left + k * 800}px,${top + k * 560}px) scale(${sc})`;
    }
    function round() {
      const rd = R[idx], nodes = rd.nodes, open = nodes.map((n, i) => i).filter(i => nodes[i][2]); host.textContent = ""; picked = -1; busy = false;
      const svg = S("svg", { viewBox: `0 0 ${SW} ${SH}`, width: SW, height: SH }, host), X = n => 26 + n[0] * (SW - 52), Y = n => n[1] * SH;
      S("polygon", { points: [[800, 535], [1318, 421], [1318, 1020], [795, 1010]].map(([x, y]) => `${(x - 800) * SW / 500},${(y - 560) * SW / 500}`).join(" "), style: "fill:var(--scr)" }, svg);     // the screen, over the one in the poster art
      rd.edges.forEach(([a, b]) => S("line", { x1: X(nodes[a]), y1: Y(nodes[a]), x2: X(nodes[b]), y2: Y(nodes[b]), style: "stroke:var(--sg);stroke-width:1.4;opacity:.8" }, svg));
      nodes.forEach(n => { if (!n[2]) S("circle", { cx: X(n), cy: Y(n), r: 6, style: "fill:var(--sg)" }, svg); });
      const yr = T(svg, 10, 382, "", { class: "yr halo" });
      G = { svg, yr, open, d: [] };
      open.forEach((i, k) => {
        const n = nodes[i], g = S("g", { role: "button", tabindex: 0, transform: `translate(${X(n)},${Y(n)})`, "aria-label": `Young start-up ${L(k)}. Back it.` }, svg);
        S("circle", { r: 29, style: "fill:transparent" }, g);
        const ci = S("circle", { r: 21, style: "fill:var(--scr);stroke:var(--sp);stroke-width:3" }, g), sel = S("circle", { r: 27, style: "fill:none;stroke:var(--sk);stroke-width:3;display:none" }, g), tx = T(g, 0, 7, L(k), { "text-anchor": "middle" }); tx.style.fontSize = "21px";
        const tag = T(g, 0, n[1] > .7 ? -32 : 45, "", { "text-anchor": "middle", class: "halo sm" });
        g.addEventListener("click", () => choose(i)); g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(i); } });
        G.d.push({ g, ci, sel, tx, tag, i });
      });
      tell(say, `Round ${score.n + 1}. Which one would you back, a to l?`); nxt.setAttribute("aria-disabled", "true");
    }
    function finish() {
      const nodes = R[idx].nodes, open = G.open, first = open.find(i => nodes[i][4] === 0), me = nodes[picked], nm = i => L(open.indexOf(i));
      G.d.forEach(o => {
        const n = nodes[o.i]; o.g.removeAttribute("role"); o.g.removeAttribute("tabindex");
        if (n[5]) { o.ci.style.fill = "var(--sp)"; o.tx.style.fill = "#F2F2EE"; } else { o.ci.style.stroke = "var(--sg)"; o.ci.style.strokeDasharray = "4 4"; o.ci.style.strokeWidth = 2; }
        if (n[3] > 0 && n[4] < 3) o.tag.textContent = ["1st", "2nd", "3rd"][n[4]]; o.sel.style.display = o.i === picked ? "" : "none";
      });
      const did = n => n[5] ? "did well" : "did not do well";
      tell(say, `${picked === first ? `You backed ${nm(picked)}, the ranking's first choice, and it ${did(me)}.` : `You backed ${nm(picked)}, ${me[3] > 0 ? "which the ranking put " + ord(me[4] + 1) + " of 12" : "which has no links, so the ranking puts it level at the bottom"}, and it ${did(me)}. The ranking's first choice, ${nm(first)}, ${did(nodes[first])}.`} After ${score.n} ${score.n === 1 ? "round" : "rounds"}: you ${score.me}, the ranking ${score.rk}.`);
      meEl.textContent = score.me; rkEl.textContent = score.rk; busy = false; nxt.setAttribute("aria-disabled", "false"); nxt.focus({ preventScroll: true });
    }
    function choose(i) {
      if (picked >= 0) return; const nodes = R[idx].nodes, first = G.open.find(j => nodes[j][4] === 0);
      picked = i; busy = true; score.n++; score.me += nodes[i][5]; score.rk += nodes[first][5];
      G.d.forEach(o => { o.g.setAttribute("tabindex", -1); if (o.i === i) o.sel.style.display = ""; });
      if (still.matches) { G.yr.textContent = "Year 7"; finish(); return; }
      tell(say, "Seven years pass."); const t0 = performance.now(), dur = 3000; cancelAnimationFrame(raf);
      (function tick(now) { const u = clamp((now - t0) / dur, 0, 1); G.yr.textContent = "Year " + Math.min(7, Math.floor(u * 8)); if (u < 1) raf = requestAnimationFrame(tick); else { G.yr.textContent = "Year 7"; finish(); } })(t0);
    }
    nxt.addEventListener("click", () => { if (picked < 0 || busy) return; idx = (idx + 1) % R.length; round(); G.d[0].g.focus({ preventScroll: true }); });
    new ResizeObserver(place).observe(crop); place(); round();
  }

  // ---------------------------------------------------------------- what the study found, three rows of twenty discs
  function finding() {
    const host = $("pd-find");
    const rows = [["Our list of twenty: about 6", 6, 0, 1], ["Random order: about 3", 3, 0, 0], ["Early-stage funds: 2 to 3", 2, 1, 0]];
    fit(host, w => {
      const two = w < 640, per = two ? 10 : 20, cell = w / per, r = Math.min(cell * .4, 38), lh = 30, lines = two ? 2 : 1, rowH = lh + lines * cell + 34, svg = svgIn(host, w, rows.length * rowH), dots = stipple(svg, 1.2, 4);
      rows.forEach((rw, i) => {
        const y = i * rowH, lb = T(svg, 0, y + 22, rw[0], {}); lb.style.fontSize = two ? "17px" : "20px";
        for (let k = 0; k < 20; k++) {
          const cx = cell * (k % per + .5), cy = y + lh + cell * (Math.floor(k / per) + .5);
          if (k < rw[1]) S("circle", { cx, cy, r, class: rw[3] ? "fs" : "fi" }, svg);
          else if (k < rw[1] + rw[2]) { S("circle", { cx, cy, r, style: `fill:${dots}` }, svg); S("circle", { cx, cy, r, class: "ln th" }, svg); }
          else S("circle", { cx, cy, r, class: "ln th", style: "opacity:.7" }, svg);
        }
      });
    });
  }

  // ---------------------------------------------------------------- the other fourteen: six filled discs cut by the top edge, fourteen hollow ones running off the bottom
  function lastSheet() {
    const six = $("pd-six"), many = $("pd-fourteen");
    fit(six, w => {
      const cols = 6, r = Math.min(100, w / cols * .46), svg = svgIn(six, w, Math.round(r * 2));
      [.0, .38, .08, .46, .04, .32].forEach((o, i) => S("circle", { cx: w * (i + .5) / cols, cy: r * o, r, class: "fs" }, svg));
    });
    fit(many, w => {
      const cols = w < 640 ? 4 : 7, sp = w / cols, r = Math.min(90, sp * .46), rows = Math.ceil(14 / cols), y0 = r, H = Math.round(y0 + (rows - 1) * 2.1 * r - .1 * r), svg = svgIn(many, w, H), dots = stipple(svg, 1.4, 5);
      for (let k = 0; k < 14; k++) {
        const row = Math.floor(k / cols), i = k % cols, cx = sp * (row % 2 ? i + 1 : i + .5), cy = y0 + row * 2.1 * r;
        S("circle", { cx, cy, r, style: `fill:${dots}` }, svg); S("circle", { cx, cy, r, class: "ln", style: "stroke-width:2.5" }, svg);
      }
    });
  }
})();
