// maieutica: every drawing is built here from media/stories/maieutica/org.json, the invented company "Aldermoor Systems" (36 invented people).
// The numbers in that file come from the explorer's own functions (betweenness, last expert, goal exposure, advisor) run in node,
// plus a count of the pairs of colleagues whose route gets longer when one person is taken out.
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg", still = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = u => u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const S = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  const T = (parent, x, y, str, a) => { const t = S("text", Object.assign({ x, y }, a || {}), parent); t.textContent = str; return t; };
  const first = n => n.split(" ")[0];
  // draw into host at its current width, again whenever the width changes
  function fit(host, render) { let w = 0; const go = () => { const nw = Math.round(host.getBoundingClientRect().width); if (nw && nw !== w) { w = nw; render(w); } }; new ResizeObserver(go).observe(host); go(); }

  const url = document.querySelector("[data-org]").dataset.org;
  fetch(url).then(r => r.json()).then(start).catch(() => { document.querySelector(".art").classList.add("mq-nodata"); });

  function start(D) {
    D.ix = new Map(D.people.map((p, i) => [p.name, i]));
    D.adj = D.people.map(() => new Map()); D.edges.forEach(e => { D.adj[e.a].set(e.b, e); D.adj[e.b].set(e.a, e); });
    chartSheet(D); leaverSheet(D, { who: "Diego Ortiz", host: "mq-diego", btn: "mq-dbtn", res: "mq-dres" }); leaverSheet(D, { who: "Marta Lindqvist", host: "mq-marta", btn: "mq-mbtn", res: "mq-mres" }); goalSheet(D);
  }
  // a pattern of ink dots for the middle-sized people, one per drawing
  let htN = 0;
  function halftone(svg) { const id = "mq-ht" + (++htN), p = S("pattern", { id, width: 4.5, height: 4.5, patternUnits: "userSpaceOnUse" }, S("defs", {}, svg)); S("circle", { cx: 2.25, cy: 2.25, r: 1.35, style: "fill:var(--ink)" }, p); return `url(#${id})`; }
  // names go to empty paper at the left and right of a drawing, joined to their dot by a thin leader
  function gutterLabels(svg, items, w, h, G, bold) {
    const sides = [[], []]; items.forEach(it => sides[it.side ?? (it.x < w / 2 ? 0 : 1)].push(it));
    sides.forEach((arr, side) => {
      arr.sort((a, b) => a.y - b.y); let prev = -1e9; arr.forEach(it => { it.ly = Math.max(it.y, prev + 20, 14); prev = it.ly; });
      for (let i = arr.length - 1, lim = h - 12; i >= 0; i--) { arr[i].ly = Math.min(arr[i].ly, lim); lim = arr[i].ly - 20; }
      arr.forEach(it => {
        const gx = side ? w - G + 14 : G - 14, ex = it.x + (side ? 1 : -1) * (it.r + 2);
        const par = it.g || svg;
        S("polyline", { points: `${ex},${it.y} ${(ex + gx) / 2},${it.ly} ${gx},${it.ly}`, style: "fill:none;stroke:var(--ink-2);stroke-width:1" }, par);
        T(par, gx + (side ? 6 : -6), it.ly + 4.5, it.text, { "text-anchor": side ? "start" : "end", class: it.bold || bold ? "b halo" : "halo" });
      });
    });
  }
  // on a phone there is no margin: the name sits just above its dot
  function nearLabels(svg, items, w, h) {
    items.forEach(it => { const up = it.y - it.r - 12 > 16; T(svg, clamp(it.x, 52, w - 52), up ? it.y - it.r - 9 : it.y + it.r + 19, it.text, { "text-anchor": "middle", class: "halo b" }); });
  }
  // where a person sits in the network picture: the normalised spring layout stretched to the figure
  const netXY = (p, w, h, padX, padY) => [padX + p.nx * (w - 2 * padX), padY + p.ny * (h - 2 * padY)];
  const radius = (p, k) => (4.5 + 30 * Math.sqrt(p.bet)) * k;
  const thread = e => (.9 + 7 * Math.min(e.w, 1.2) ** 1.4).toFixed(2);   // a link is as heavy as the time two people share
  const bfs = (D, from, to, skip) => {        // shortest chain of working contacts, optionally without one person
    const prev = new Map([[from, -1]]), q = [from];
    while (q.length) { const u = q.shift(); if (u === to) break; for (const v of D.adj[u].keys()) if (v !== skip && !prev.has(v)) { prev.set(v, u); q.push(v); } }
    if (!prev.has(to)) return null; const path = []; for (let u = to; u !== -1; u = prev.get(u)) path.unshift(u); return path;
  };

  // ============================================================ sheet 2: the chart dissolves into the work
  function treeLayout(D, w) {
    const cols = w >= 1180 ? 6 : w >= 700 ? 3 : 2, gap = cols === 6 ? 14 : 18, cw = (w - gap * (cols - 1) - 4) / cols;
    const pitch = cols === 6 ? 66 : cols === 3 ? 31 : 28, bh = pitch - 8, top0 = cols === 6 ? 84 : 2, titleH = 30, headY = 46;
    const members = D.units.map((_, u) => { const ids = D.people.map((p, i) => i).filter(i => D.people[i].unit === u); return ids.sort((a, b) => (D.people[a].manager ? 1 : 0) - (D.people[b].manager ? 1 : 0)); });
    const rows = Math.ceil(6 / cols), boxes = [], units = [], lines = [];
    let y = top0;
    for (let r = 0; r < rows; r++) {
      let rowH = 0;
      for (let c = 0; c < cols; c++) {
        const u = r * cols + c; if (u > 5) break;
        const x = 2 + c * (cw + gap), ids = members[u];
        units.push({ x, y, w: cw, h: titleH, name: D.units[u] });
        ids.forEach((i, k) => { const ind = k ? 14 : 0; boxes[i] = { x: x + ind, y: y + headY + k * pitch, w: cw - ind, h: bh, head: !k }; });
        const last = boxes[ids[ids.length - 1]];
        lines.push([[x + 7, y + titleH], [x + 7, y + headY]]);
        if (ids.length > 1) { lines.push([[x + 7, y + headY + bh], [x + 7, last.y + bh / 2]]); ids.slice(1).forEach(i => lines.push([[x + 7, boxes[i].y + bh / 2], [x + 14, boxes[i].y + bh / 2]])); }
        rowH = Math.max(rowH, headY + ids.length * pitch);
      }
      y += rowH + (cols === 6 ? 0 : 38);
    }
    let root = null;
    if (cols === 6) {
      const rw = Math.min(280, w * .24), cx = w / 2; root = { x: cx - rw / 2, y: 2, w: rw, h: 30 };
      const xs = units.map(u => u.x + u.w / 2); lines.push([[cx, 32], [cx, 56]], [[xs[0], 56], [xs[5], 56]]); xs.forEach(x => lines.push([[x, 56], [x, units[0].y]]));
    }
    return { cols, boxes, units, lines, root, treeH: y + 4 };
  }

  function chartSheet(D) {
    const host = $("mq-chart"), btn = $("mq-dissolve"), lbtn = $("mq-lines"), cap = $("mq-cap"); if (!host) return;
    const st = { t: still.matches ? 1 : 0, to: still.matches ? 1 : 0, lines: false, raf: 0, touched: false }; let g = null;
    const pairs = D.people.map((p, i) => p.manager ? [D.ix.get(D.people.find(q => q.id === p.manager).name), i] : null).filter(Boolean);
    const label = () => {
      const net = st.to > .5;
      btn.textContent = net ? "Draw the chart" : "Draw the work"; btn.setAttribute("aria-pressed", String(net));
      lbtn.disabled = !net; lbtn.setAttribute("aria-pressed", String(net && st.lines));
      cap.textContent = net ? "Dots grow with the number of routes that pass through a person." + (st.lines ? " Purple lines are the reporting lines; the solid ones join two people who share no project." : "") : "The boxes are the 36 people, in their six units.";
      if (g) g.svg.setAttribute("aria-label", net ? "The 36 people of the invented company drawn as the work links them: a network of 117 links, with big dots for the people the most routes pass through" + (st.lines ? ", and the 30 reporting lines laid over it" : "")
        : "The invented company drawn as its org chart: a company box, six unit boxes and 36 people boxes in lists under their unit.");
    };
    function render(w) {
      host.textContent = ""; const L = treeLayout(D, w), k = clamp(w / 1200, .8, 1.15), narrow = w < 700, G = narrow ? 0 : 150, big = narrow ? 1.35 : 2;
      const h = Math.round(Math.max(L.treeH, L.cols === 6 ? clamp(w * .58, 640, 800) : clamp(w * (L.cols === 3 ? .9 : 1.9), 640, 820)));
      const svg = S("svg", { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: "img" }, host), ht = halftone(svg);
      const net = D.people.map(p => netXY(p, w, h, (narrow ? 24 : w * .19) + radius(p, k * big), 30 + radius(p, k * big)));
      const gFrame = S("g", {}), gTree = S("g", {}), gEdge = S("g", {}), gRep = S("g", {}), gNode = S("g", {}), gLab = S("g", {});
      svg.append(gTree, gEdge, gFrame, gRep, gNode, gLab);
      const stroke = "stroke:var(--ink);fill:none;vector-effect:non-scaling-stroke";
      const tree = L.lines.map(pts => S("polyline", { points: pts.map(p => p.join(",")).join(" "), style: stroke + ";stroke-width:1.2" }, gTree));
      L.boxes.forEach(b => tree.push(S("rect", { x: b.x, y: b.y, width: b.w, height: b.h, style: stroke + ";stroke-width:1.2" }, gTree)));
      let rootEls = [];
      if (L.root) { rootEls.push(S("rect", { x: L.root.x, y: L.root.y, width: L.root.w, height: L.root.h, style: "fill:none;stroke:var(--ink);stroke-width:2" }, gTree)); rootEls.push(T(gTree, L.root.x + 10, L.root.y + 20, "ALDERMOOR SYSTEMS", { class: "b" })); }
      L.units.forEach(u => { rootEls.push(S("rect", { x: u.x, y: u.y, width: u.w, height: u.h, style: "fill:var(--ink);stroke:var(--ink)" }, gTree)); const t = T(gTree, u.x + 8, u.y + 20, u.name.toUpperCase(), { class: "b" }); t.style.fill = "var(--bg)"; rootEls.push(t); });
      const edgeEls = D.edges.map(e => S("path", { style: `fill:none;stroke:var(--ink);stroke-width:${thread(e)};opacity:0` }, gEdge));
      const frame = S("rect", { x: w * .43, y: 6, width: w * .13, height: h - 12, style: `fill:none;stroke:var(--spot);stroke-width:${narrow ? 12 : 24};opacity:0` }, gFrame);
      const repEls = pairs.map(([m, r]) => { const on = D.adj[m].has(r); return { m, r, on, el: S("line", { style: `stroke:var(--spot);stroke-width:${on ? 1.6 : 3.2};${on ? "stroke-dasharray:5 5;" : ""}opacity:0` }, gRep) }; });
      const els = D.people.map((p, i) => {
        const b = L.boxes[i], mid = p.bet >= .01 && p.bet < .12, rect = S("rect", { style: "stroke:var(--ink);stroke-width:" + (b.head ? 2 : 1.2) }, gNode);
        const dots = mid ? S("rect", { style: "fill:" + ht + ";stroke:none;opacity:0;pointer-events:none" }, gNode) : null;
        const tn = T(gLab, b.x + 7, b.y + b.h / 2 + 4.5, p.name, b.head ? { class: "b" } : {});
        return { rect, dots, tn, b, r: radius(p, k * big), mid };
      });
      // names of the biggest brokers sit in the margins, joined by a leader, and appear once the dots have landed
      const lab = D.people.map((p, i) => p.bet >= .12 ? i : -1).filter(i => i >= 0);
      const lg = S("g", { style: "opacity:0" }, gLab);
      if (G) gutterLabels(lg, lab.map(i => ({ x: net[i][0], y: net[i][1], r: els[i].r, text: D.people[i].name })), w, h, G, true);
      else nearLabels(lg, ["Diego Ortiz", "Marta Lindqvist"].map(n => { const i = D.ix.get(n); return { x: net[i][0], y: net[i][1], r: els[i].r, text: first(n) }; }), w, h);
      const place = t => {
        const e = ease(t), cur = D.people.map((p, i) => { const q = els[i], c0 = [q.b.x + q.b.w / 2, q.b.y + q.b.h / 2]; return [lerp(c0[0], net[i][0], e), lerp(c0[1], net[i][1], e)]; });
        els.forEach((q, i) => {
          const sw = lerp(q.b.w, 2 * q.r, e), sh = lerp(q.b.h, 2 * q.r, e);
          for (const r of [q.rect, q.dots]) { if (!r) continue; r.setAttribute("x", cur[i][0] - sw / 2); r.setAttribute("y", cur[i][1] - sh / 2); r.setAttribute("width", sw); r.setAttribute("height", sh); r.setAttribute("rx", lerp(0, q.r, e)); }
          q.rect.style.fill = q.mid ? "var(--bg)" : `color-mix(in srgb, var(--ink) ${Math.round(e * 100)}%, var(--bg))`;
          q.rect.style.stroke = e > .9 && !q.mid ? "var(--bg)" : "var(--ink)";
          if (q.dots) q.dots.style.opacity = e;
          q.tn.style.opacity = clamp(1 - e * 3, 0, 1);
        });
        D.edges.forEach((ed, j) => { const el = edgeEls[j]; const [ax, ay] = cur[ed.a], [bx, by] = cur[ed.b], c = (j % 2 ? 1 : -1) * .16; el.setAttribute("d", `M${ax} ${ay}Q${(ax + bx) / 2 + (by - ay) * c} ${(ay + by) / 2 - (bx - ax) * c} ${bx} ${by}`); el.style.opacity = clamp((e - .3) / .7, 0, 1); });
        repEls.forEach(r => { r.el.setAttribute("x1", cur[r.m][0]); r.el.setAttribute("y1", cur[r.m][1]); r.el.setAttribute("x2", cur[r.r][0]); r.el.setAttribute("y2", cur[r.r][1]); r.el.style.opacity = st.lines ? clamp((e - .8) * 5, 0, 1) : 0; });
        tree.forEach(el => el.style.opacity = lerp(1, .3, e)); rootEls.forEach(el => el.style.opacity = clamp(1 - e * 4, 0, 1));
        frame.style.opacity = clamp((e - .4) * 1.7, 0, 1); lg.style.opacity = clamp((e - .85) * 6.7, 0, 1);
      };
      g = { svg, place }; place(st.t); label();
    }
    function go(to) {
      st.to = to; label(); cancelAnimationFrame(st.raf);
      if (still.matches) { st.t = to; g.place(to); return; }
      const from = st.t, t0 = performance.now(), dur = 1500 * Math.abs(to - from);
      const step = now => { const u = dur ? clamp((now - t0) / dur, 0, 1) : 1; st.t = lerp(from, to, u); g.place(st.t); if (u < 1) st.raf = requestAnimationFrame(step); };
      st.raf = requestAnimationFrame(step);
    }
    btn.addEventListener("click", () => { st.touched = true; go(st.to > .5 ? 0 : 1); });
    lbtn.addEventListener("click", () => { st.touched = true; st.lines = !st.lines; label(); g.place(st.t); });
    fit(host, render);
    // the reader meets the chart first; it turns into the network when scrolling brings it up the screen, or after four quiet seconds in view
    if (!still.matches) {
      let timer = 0, done = false;
      const fire = () => { if (done) return; done = true; clearTimeout(timer); removeEventListener("scroll", chk); if (!st.touched) go(1); };
      const chk = () => { const r = host.getBoundingClientRect(); if (r.top < innerHeight * .2 && r.bottom > innerHeight * .5) fire(); };
      new IntersectionObserver(e => { if (e[0].isIntersecting) { if (!timer) timer = setTimeout(fire, 4000); addEventListener("scroll", chk, { passive: true }); chk(); } else { clearTimeout(timer); timer = 0; removeEventListener("scroll", chk); } }, { threshold: .55 }).observe(host);
    }
  }

  // ============================================================ sheets 3 and 4: take one person out
  // One drawing for both: the whole network, the person's dot, and what the removal does. Diego tears away and the portal team drifts;
  // Marta's dot just goes, and nothing else moves.
  function leaverSheet(D, cfg) {
    const host = $(cfg.host), btn = $(cfg.btn), res = $(cfg.res); if (!host) return;
    const me = D.ix.get(cfg.who), P = D.people[me], dg = cfg.who === "Diego Ortiz", f0 = first(cfg.who);
    const st = { t: 0, to: 0, raf: 0 }; let g = null;
    const clus = dg ? D.people.map((p, i) => i !== me && p.projects.some(x => x.name === "Customer Portal 2.0") ? i : -1).filter(i => i >= 0) : [];
    const sven = D.ix.get("Sven Berg"), nadia = D.ix.get("Nadia Karimi"), route = dg ? bfs(D, sven, nadia, me) : [];
    const done = () => st.to > .5;
    const said = () => !done() ? `Press the button to take ${f0} out of the picture.`
      : dg ? `Without Diego, ${P.longer} of the ${D.test.pairs_total} pairs of colleagues who remain need an extra step or two to reach each other. The purple line is the new way from Sven Berg to Nadia Karimi: four steps instead of two.`
      : "Without Marta, nobody needs an extra step to reach anybody. The network does not miss her at all.";
    const sync = () => {
      btn.textContent = done() ? `Put ${f0} back` : `Take ${f0} out`; btn.setAttribute("aria-pressed", String(done())); res.textContent = said();
      if (g) g.svg.setAttribute("aria-label", `The working network of the invented company, 36 dots joined by 117 links. ${done() ? `${f0} is taken out: ${dg ? "the dot is torn away and leaves a hole, the links that ran through it are dashed, the portal team has drifted away and a purple line shows the way round from Sven Berg to Nadia Karimi through " + route.slice(1, -1).map(i => D.people[i].name).join(", ") + ". " : "the dot is gone and nothing else moves. "}${said()}` : `${f0} is the ${dg ? "biggest dot, inside a purple frame" : "dot with a ring around it"}.`}`);
    };
    function render(w) {
      host.textContent = ""; const narrow = w < 520, G = narrow ? 0 : 124, h = narrow ? Math.round(w * 1.4) : Math.round(clamp(Math.min(w * 1.2, innerHeight - 112), 560, 860));
      const k = clamp(w / 1200, .8, 1.15), big = narrow ? 1.35 : 1.9, sc = narrow ? .5 : .85, padL = dg ? G + 26 : 14, padR = dg ? 14 : G + 26;
      const rad = D.people.map((p, i) => i === me && dg ? (narrow ? 32 : 58) : radius(p, k * big));
      const xy = D.people.map((p, i) => [lerp(padL + rad[i], w - padR - rad[i], p.nx), lerp(24 + rad[i], h - 24 - rad[i], p.ny)]);
      const svg = S("svg", { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: "img" }, host), ht = halftone(svg);
      const gBack = S("g", {}, svg), gFrame = S("g", {}, svg), gFront = S("g", {}, svg), gPath = S("g", {}, svg), gNum = S("g", {}, svg), gNode = S("g", {}, svg), gLab = S("g", {}, svg);
      const edgeEls = D.edges.map((e, j) => { const mine = e.a === me || e.b === me, bw = thread(e);
        return { mine, bw, el: S("path", { style: `fill:none;stroke:var(--ink);stroke-width:${bw}` }, mine || j % 3 ? gBack : gFront), c: (j % 2 ? 1 : -1) * .16, a: e.a, b: e.b }; });
      if (dg) { const fr = rad[me] + 34; S("rect", { x: xy[me][0] - fr, y: 6, width: 2 * fr, height: h - 12, style: `fill:none;stroke:var(--spot);stroke-width:${narrow ? 12 : 24}` }, gFrame); }
      const nodes = D.people.map((p, i) => {
        if (i === me) return null; const mid = p.bet >= .01 && p.bet < .12, gr = S("g", {}, gNode);
        S("circle", { cx: xy[i][0], cy: xy[i][1], r: rad[i], style: `fill:${mid ? "var(--bg)" : "var(--ink)"};stroke:${mid ? "var(--ink)" : "var(--bg)"};stroke-width:${mid ? 1.5 : 2.5}`, "data-s": mid ? "var(--ink)" : "var(--bg)", "data-w": mid ? 1.5 : 2.5 }, gr);
        if (mid) S("circle", { cx: xy[i][0], cy: xy[i][1], r: rad[i] - 1, style: `fill:${ht}` }, gr);
        return gr;
      });
      const [mx, my] = xy[me], r = rad[me];
      const hole = S("circle", { cx: mx, cy: my, r: r + 2, style: `fill:var(--bg);stroke:var(--ink);opacity:0;${dg ? "stroke-width:5;stroke-dasharray:.1 10;stroke-linecap:round" : "stroke-width:1.5;stroke-dasharray:3 5"}` }, gNode);
      const gMe = S("g", {}, gNode);
      S("circle", { cx: mx, cy: my, r, style: "fill:var(--ink);stroke:var(--bg);stroke-width:3" }, gMe);
      S("circle", { cx: mx, cy: my, r: r + (dg ? 10 : 8), style: `fill:none;stroke:var(--ink);${dg ? "stroke-width:4;stroke-dasharray:.1 9;stroke-linecap:round" : "stroke-width:1.5;stroke-dasharray:3 5"}` }, gMe);
      // the way round, drawn once the person is gone
      const halo = dg ? S("path", { style: "fill:none;stroke:var(--bg);stroke-width:12;stroke-linejoin:round;stroke-linecap:round;opacity:0" }, gPath) : null;
      const way = dg ? S("path", { style: "fill:none;stroke:var(--spot);stroke-width:6;stroke-linejoin:round;stroke-linecap:round;opacity:0" }, gPath) : null;
      // the number: 83 stands on the empty paper; the 0 is a flat tint behind the whole network, which has not moved
      const fs = dg ? w * (narrow ? .36 : .27) : Math.min(h * 1.05, w * 1.1), num = S("text", { x: dg ? w - (narrow ? 14 : 22) : (padL + w - padR) / 2, y: dg ? h - 22 : h / 2 + fs * .36, "text-anchor": dg ? "end" : "middle", style: `font:800 ${fs}px/1 var(--display);letter-spacing:-.05em;fill:var(--ink);opacity:0` }, gNum); num.textContent = String(P.longer);
      let dx = 0, dy = 0;
      if (dg) { const c = clus.reduce((a, i) => [a[0] + xy[i][0] / clus.length, a[1] + xy[i][1] / clus.length], [0, 0]), v = [c[0] - mx, c[1] - my], n = Math.hypot(v[0], v[1]) || 1, d = 60 * Math.max(.5, sc); dx = v[0] / n * d; dy = v[1] / n * d; }
      const lgMe = S("g", {}, gLab), lgEnd = S("g", { style: "opacity:0" }, gLab);
      const items = [{ x: mx, y: my, r: r + 10, text: cfg.who, bold: true, g: lgMe, side: dg ? 0 : 1 }];
      if (dg) [sven, nadia].forEach(i => items.push({ x: xy[i][0] + (clus.includes(i) ? dx : 0), y: xy[i][1] + (clus.includes(i) ? dy : 0), r: rad[i], text: D.people[i].name, g: lgEnd, side: 0 }));
      if (G) gutterLabels(gLab, items, w, h, G, false); else nearLabels(gLab, items.slice(dg ? 1 : 0).map(it => Object.assign({}, it, { text: first(it.text) })), w, h);
      if (!G) { gLab.querySelectorAll("text").forEach(t => { if (items.slice(1).some(it => first(it.text) === t.textContent)) lgEnd.appendChild(t); }); }
      // on a phone Diego's name is printed on his disc, and stays in the hole
      if (!G && dg) { T(gMe, mx, my + 4.5, f0, { "text-anchor": "middle", class: "b", style: "fill:var(--bg)" }); T(lgEnd, mx, my + 4.5, f0, { "text-anchor": "middle", class: "b" }); }
      const place = t => {
        const e = ease(t), cur = D.people.map((p, i) => clus.includes(i) ? [xy[i][0] + dx * e, xy[i][1] + dy * e] : xy[i]);
        nodes.forEach((gr, i) => { if (gr && clus.includes(i)) gr.setAttribute("transform", `translate(${dx * e} ${dy * e})`); });
        edgeEls.forEach(q => { const [ax, ay] = cur[q.a], [bx, by] = cur[q.b];
          q.el.setAttribute("d", `M${ax} ${ay}Q${(ax + bx) / 2 + (by - ay) * q.c} ${(ay + by) / 2 - (bx - ax) * q.c} ${bx} ${by}`);
          if (q.mine) { q.el.style.strokeDasharray = e > .25 ? "4 10" : "none"; q.el.style.strokeWidth = e > .25 ? 1.6 : q.bw; q.el.style.opacity = lerp(1, .6, e); } });
        hole.style.opacity = clamp(e * 3, 0, 1);
        gMe.style.opacity = clamp(1 - e * 2.2, 0, 1);
        gMe.setAttribute("transform", dg ? `translate(${e * 50 * sc} ${-e * 80 * sc}) rotate(${e * 28} ${mx} ${my})` : "");
        if (dg) {
          // a stretch that would cross the hole bends round it
          const d = route.map((i, j) => {
            const [bx, by] = cur[i]; if (!j) return `M${bx} ${by}`;
            const [ax, ay] = cur[route[j - 1]], vx = bx - ax, vy = by - ay, u = clamp(((mx - ax) * vx + (my - ay) * vy) / (vx * vx + vy * vy), 0, 1), L = Math.hypot(vx, vy);
            if (Math.hypot(ax + vx * u - mx, ay + vy * u - my) > r + 16) return `L${bx} ${by}`;
            const tx = mx - vy / L * (r + 26), ty = my + vx / L * (r + 26); return `Q${2 * tx - (ax + bx) / 2} ${2 * ty - (ay + by) / 2} ${bx} ${by}`;
          }).join("");
          halo.setAttribute("d", d); way.setAttribute("d", d); route.forEach(i => { const c = nodes[i].firstChild; c.style.stroke = e > .6 ? "var(--spot)" : c.dataset.s; c.style.strokeWidth = e > .6 ? 5 : c.dataset.w; });   // its stops are ringed
          halo.style.opacity = way.style.opacity = clamp((e - .6) * 4, 0, 1);
          lgEnd.style.opacity = clamp((e - .7) * 4, 0, 1);
        }
        num.style.opacity = clamp((e - .3) * 2.5, 0, 1) * (dg ? 1 : .24);
      };
      g = { svg, place }; place(st.t); sync();
    }
    function go(to) {
      st.to = to; sync(); cancelAnimationFrame(st.raf);
      if (still.matches) { st.t = to; g.place(to); return; }
      const from = st.t, t0 = performance.now(), dur = 1400 * Math.abs(to - from);
      const step = now => { const u = dur ? clamp((now - t0) / dur, 0, 1) : 1; st.t = lerp(from, to, u); g.place(st.t); if (u < 1) st.raf = requestAnimationFrame(step); };
      st.raf = requestAnimationFrame(step);
    }
    btn.addEventListener("click", () => go(done() ? 0 : 1));
    fit(host, render);
  }

  // ============================================================ sheet 5: what stands on Marta (one goal as a slab on seven pillars)
  function goalSheet(D) {
    const host = $("mq-goal"); if (!host) return;
    const g = D.goals.find(x => /^Earn/.test(x.name)); if (!g) return;
    const thin = s => s.status === "critical" || s.status === "watch", nT = g.skills.filter(thin).length;
    const order = [...g.skills.filter(thin).sort((a, b) => a.name.localeCompare(b.name)), ...g.skills.filter(s => !thin(s)).sort((a, b) => a.name.localeCompare(b.name))];
    const wrap = s => { const wd = s.split(" "); if (wd.length < 2) return [s]; let best = 1, d = 1e9; for (let i = 1; i < wd.length; i++) { const dd = Math.abs(wd.slice(0, i).join(" ").length - wd.slice(i).join(" ").length); if (dd < d) { d = dd; best = i; } } return [wd.slice(0, best).join(" "), wd.slice(best).join(" ")]; };
    const label = `${g.name.replace(/ \(.*/, "")} is a slab on seven skills. Each skill is a pillar made of one shaft per person, solid for an expert, dotted for working level. ${nT} are thin and drawn in purple: ${order.filter(thin).map(s => `${s.name} (${s.holders} people, ${s.experts} expert${s.experts > 1 ? "s" : ""})`).join(", ")}. In the Kubernetes pillar Marta Lindqvist's shaft has come away and one dotted shaft is left under the slab.`;
    fit(host, w => {
      host.textContent = ""; const n = order.length, title = "Earn enterprise trust", tall = w < 700, tan = Math.tan(Math.PI / 90);
      // drawn once, standing up; on a phone the same drawing lies on its side, names on the left
      const len = tall ? 7 * 82 : w, pad = tall ? 0 : clamp(w * .045, 28, 64), slot = (len - 2 * pad) / n, hs = tall ? 74 : clamp(w * .14, 120, 200), H0 = tall ? len + 8 : Math.round(clamp(w * .56, 520, 740));
      const svg = S("svg", { viewBox: `0 0 ${w} ${H0}`, width: w, height: H0, role: "img", "aria-label": label }, host), ht = halftone(svg), inset = tall ? 20 : 0;
      const hp = S("pattern", { id: "mq-hp", width: 4.5, height: 4.5, patternUnits: "userSpaceOnUse" }, S("defs", {}, svg)); S("circle", { cx: 2.25, cy: 2.25, r: 1.3, style: "fill:var(--spot)" }, hp);
      const foot = tall ? inset + 112 : H0 - 84, under = a => tall ? w - hs + 12 - a * tan * .6 : 30 + hs + a * tan;       // where a shaft starts and where it meets the slab
      const quad = (a, t, top0, top1, style, tf) => S("polygon", { points: (tall ? [[foot, a], [top0, a], [top1, a + t], [foot, a + t]] : [[a, foot], [a, top0], [a + t, top1], [a + t, foot]]).map(q => q.join(",")).join(" "), style, ...(tf ? { transform: tf } : {}) }, svg);
      S("polygon", { points: (tall ? [[under(0), 0], [under(len), len], [w + 4, len], [w + 4, 0]] : [[-4, 30], [w + 4, 30 + w * tan], [w + 4, under(w)], [-4, under(0)]]).map(q => q.join(",")).join(" "), style: "fill:var(--ink)" }, svg);
      const fs = tall ? 40 : clamp(w * .075, 56, 112);
      if (tall) T(svg, 0, 0, title, { "text-anchor": "middle", transform: `translate(${w - hs / 2 - 12} ${len / 2}) rotate(91.2)`, style: `font:800 ${fs}px var(--display);letter-spacing:-.04em;fill:var(--bg)` });
      else T(svg, pad, 30 + hs / 2 + fs * .34, title, { transform: `rotate(2 0 30)`, style: `font:800 ${fs}px var(--display);letter-spacing:-.04em;fill:var(--bg)` });
      if (!tall) S("line", { x1: 0, x2: w, y1: foot + 1, y2: foot + 1, style: "stroke:var(--ink);stroke-width:2" }, svg);
      const gap = tall ? 2 : 4, sw = Math.min(26, (slot * (tall ? .74 : .84)) / Math.max(...order.map(s => s.holders)) - gap);
      order.forEach((s, i) => {
        const hot = thin(s), col = hot ? "var(--spot)" : "var(--ink)", mid = pad + slot * (i + .5), a0 = mid - (s.holders * (sw + gap) - gap) / 2;
        for (let j = 0; j < s.holders; j++) {
          const a = a0 + j * (sw + gap), solid = j < s.experts, st = `fill:${solid ? col : hot ? "url(#mq-hp)" : ht};stroke:${col};stroke-width:2`;
          if (s.name === "Kubernetes" && j === 0) {
            quad(a, sw, under(a), under(a + sw), "fill:none;stroke:var(--ink-2);stroke-width:1.5;stroke-dasharray:3 5");
            if (tall) quad(a, sw, under(a) - 34, under(a) - 34, st, `rotate(-6 ${foot} ${a + sw})`); else quad(a, sw, under(a) + 34, under(a) + 34, st, `rotate(-9 ${a} ${foot})`);
          } else quad(a, sw, under(a), under(a + sw), st);
        }
        const names = wrap(s.name);
        names.forEach((ln, j) => tall ? T(svg, inset, mid + 5 + (j - (names.length - 1) / 2) * 17, ln, { class: hot ? "b" : "" }) : T(svg, mid, foot + 28 + j * 18, ln, { "text-anchor": "middle", class: hot ? "b" : "" }));
        if (s.name === "Kubernetes") tall ? T(svg, foot + 4, a0 - 25, "Marta Lindqvist", { class: "halo b" }) : T(svg, a0 - 62, under(a0) + 24, "Marta Lindqvist", { "text-anchor": "middle", class: "halo b" });
      });
    });
  }
})();
