/* Heartbeat: every drawing and the live pieces on the page. All numbers come from media/stories/heartbeat/runs.js (three runs of
   summer 2026: readings, links, communities, layouts, positions) and map.js (OpenStreetMap shapes, in metres). Colours are read
   from the CSS variables of the element a drawing sits in, so Paper and X-ray both work, and the flipped sheets too. */
(() => {
  "use strict";
  const RUNS = window.HEARTS, MAP = window.HEARTMAP;
  if (!RUNS || !MAP) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
  const nf = n => n.toLocaleString("en-GB");
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const bpm = v => Math.round(v);   // the watch gives one decimal; the page prints whole beats per minute
  const pace = v => { const m = 1000 / v / 60; return Math.floor(m) + ":" + String(Math.round((m % 1) * 60)).padStart(2, "0"); };
  const MINUS = "\u2212";
  const tint = c => [.34, .5, .66, .82][c % 4];

  /* layouts, each centred and scaled to a box of -1..1 */
  const unit = (src, out) => {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of src) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    const s = 2 / Math.max(b - a, d - c), mx = (a + b) / 2, my = (c + d) / 2;
    src.forEach(([x, y], i) => { out[2 * i] = (x - mx) * s; out[2 * i + 1] = (y - my) * s; });
    return { mx, my, s };
  };

  /* ---------- one run, turned into a graph ---------- */
  const graph = D => {
    const N = D.hr.length, S = D.secs, HR = D.hr, TOTAL = S[N - 1], HMIN = D.stats.hr_min, HMAX = D.stats.hr_max, NC = D.stats.communities;
    const E = D.edges.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);   // sorted by the later reading, so a prefix is "the graph so far"
    const edgeUpTo = new Int32Array(N + 1);
    { let e = 0; for (let k = 0; k <= N; k++) { while (e < E.length && E[e][1] < k) e++; edgeUpTo[k] = e; } }
    const adj = Array.from({ length: N }, () => []);
    for (const [a, b] of E) { adj[a].push(b); adj[b].push(a); }
    const deg = adj.map(x => x.length), HUB = D.stats.hubs[0].i, PEAK = D.stats.peak.i, TURN = D.stats.turn.i;
    const runs = [];   // stretches of one community along the clock
    for (let i = 0, st = 0; i < N; i++) if (i === N - 1 || D.comm[i + 1] !== D.comm[i]) { runs.push({ c: D.comm[i], a: st, b: i }); st = i + 1; }
    const csize = Array.from({ length: NC }, (_, c) => D.comm.filter(v => v === c).length);
    const BIG = csize.indexOf(Math.max(...csize));
    const L = { series: new Float32Array(2 * N), net: new Float32Array(2 * N), heart: new Float32Array(2 * N), map: new Float32Array(2 * N) };
    unit(D.net, L.net); unit(D.heart, L.heart); const mapT = unit(D.xy, L.map);
    for (let i = 0; i < N; i++) { L.series[2 * i] = S[i] / TOTAL * 2 - 1; L.series[2 * i + 1] = -((HR[i] - HMIN) / (HMAX - HMIN) * 2 - 1); }
    return { D, N, S, HR, TOTAL, HMIN, HMAX, NC, E, edgeUpTo, adj, deg, HUB, PEAK, TURN, runs, csize, BIG, L, mapT, xy: D.xy, speed: D.speed, comm: D.comm };
  };
  const GS = RUNS.map(graph), G0 = GS[2];   // the main run is 5 August
  const { D, N, S, HR, TOTAL, HMIN, HMAX, NC, E, adj, deg, HUB, PEAK, TURN, runs, csize, BIG, L } = G0;
  const stretchesOf = c => runs.filter(r => r.c === c);
  const span = c => { const r = stretchesOf(c); return fmt(S[r[0].a]) + " to " + fmt(S[r[r.length - 1].b]); };

  /* the run chosen with any "data-run" button; the map sheet and the replay both follow it */
  let CUR = 2; const runListeners = [];
  const setRun = k => { CUR = k; $$("[data-run]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.run === k)); runListeners.forEach(f => f(k)); };
  $$("[data-run]").forEach(b => b.addEventListener("click", () => setRun(+b.dataset.run)));

  /* ---------- colours ---------- */
  const parse = s => {
    s = (s || "").trim(); let m;
    if ((m = s.match(/^#([0-9a-f]{3,8})$/i))) { let h = m[1]; if (h.length < 6) h = [...h].map(c => c + c).join(""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
    if ((m = s.match(/rgba?\(([^)]+)\)/))) return m[1].split(/[ ,/]+/).slice(0, 3).map(Number);
    return [128, 128, 128];
  };
  const pal = el => { const cs = getComputedStyle(el), g = n => parse(cs.getPropertyValue(n)); return { ink: g("--ink"), ink2: g("--ink-2"), bg: g("--bg"), spot: g("--spot") }; };
  const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const cssRamp = u => `color-mix(in srgb, var(--spot) ${(u * 100).toFixed(0)}%, color-mix(in srgb, var(--ink) 45%, var(--bg)))`;   // same ramp as the canvas

  /* ---------- svg helpers ---------- */
  const T = (x, y, s, o = {}) => `<text class="t${o.cls ? " " + o.cls : ""}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"${o.a ? ` text-anchor="${o.a}"` : ""}>${esc(s)}</text>`;
  const Ln = (x1, y1, x2, y2, c = "ln th") => `<line class="${c}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  const put = (m, W, H, inner) => { m.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${inner}</svg>`; };
  const figs = [];
  const fig = (id, render) => {
    const root = document.getElementById(id); if (!root) return null;
    const g = { root, m: $(".mount", root), render, w: 0 };
    figs.push(g); return g;
  };
  const renderOne = (g, force) => { const w = Math.round(g.m.clientWidth); if (w && (force || w !== g.w)) { g.w = w; g.render(g.m, w); } };
  const padFor = W => Math.min(64, Math.max(20, W * .04));
  const ticks = (X, base, tot = TOTAL, g = "") => { const last = Math.floor(tot / 300) * 5; for (let mi = 0; mi <= last; mi += 5) { const x = X(mi * 60); g += Ln(x, base, x, base + 7, "ln th") + T(x, base + 26, mi === last ? mi + " min" : String(mi), { a: "middle" }); } return g; };

  /* ---------- 1. three runs on one clock: the trace sits low, the text above it, and a frame runs from the turning point to the peak ---------- */
  const NAMES = ["28 July", "2 August", "5 August"], T3 = Math.max(...GS.map(g => g.TOTAL)), V0 = 116;
  fig("f-trace", (m, W) => {
    const ph = W < 700, H = ph ? 500 : 640, pad = padFor(W), rm = ph ? 40 : 170, x0 = pad, x1 = W - rm, base = H - 70;
    const sc = ph ? (base - 150) / 27 : Math.min(12, W / 120), Y = h => base - (h - V0) * sc, X = s => x0 + s / T3 * (x1 - x0);
    const px = X(S[PEAK]), py = Y(HR[PEAK]), fa = X(S[TURN]), fb = px, ft = py - (ph ? 100 : 100);
    let g = `<rect class="sp" x="${fa.toFixed(1)}" y="${ft.toFixed(1)}" width="${(fb - fa).toFixed(1)}" height="${(base + 34 - ft).toFixed(1)}"/>`;
    for (const v of [120, 130, 140]) g += `<line class="ln th" style="stroke-opacity:.2" x1="${x0.toFixed(1)}" y1="${Y(v).toFixed(1)}" x2="${(x1 + 8).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>` + T(x1 + 12, Y(v) + 4, String(v));
    let bars = ""; for (let i = 0; i < N; i++) bars += `M${X(S[i]).toFixed(1)} ${Y(HR[i]).toFixed(1)}V${base}`;
    g += `<path class="hb-barline" d="${bars}" stroke-width="${Math.max(1, (x1 - x0) / N * .72).toFixed(2)}" fill="none"${ph ? ' style="stroke-opacity:.18"' : ""}/>`;
    const ends = [];
    GS.forEach((q, k) => {
      const pts = q.S.map((s, i) => X(s).toFixed(1) + "," + Y(q.HR[i]).toFixed(1)).join(" ");
      g += `<polyline class="${k === 2 ? "ln" : k === 1 ? "ln th dash" : "ln th"}" ${k === 2 ? "" : 'style="stroke-opacity:.8" '}fill="none" points="${pts}"/>`;
      ends.push({ k, y: Y(q.HR[q.N - 1]) });
    });
    ends.sort((p, q) => p.y - q.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 18);
    if (!ph) for (const e of ends) g += T(x1 + 52, e.y + 4, NAMES[e.k], { a: "start" });
    else g += T(x0, 18, "[thin: 28 July, dashed: 2 August]", { a: "start" }) + T(x0, 36, "[bars and heavy line: 5 August]", { a: "start" });
    g += Ln(x0, base, x1, base, "ln") + ticks(X, base, T3) + T(x0, base - 10, ph ? `[bars start at ${V0} bpm]` : `[bars start at ${V0} bpm, gridlines in bpm]`);
    g += `<circle class="fs" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7"/>` + Ln(px, py - 10, px, py - 50, "sp");
    if (ph) g += T(px + 10, py - 70, `[highest, ${bpm(HR[PEAK])} bpm`, { a: "start" }) + T(px + 10, py - 54, `at ${fmt(S[PEAK])}]`, { a: "start" });
    else g += T(px + 12, py - 56, `[highest reading, ${bpm(HR[PEAK])} bpm at ${fmt(S[PEAK])}]`, { a: "start" });
    g += T(fa - 8, ft + 24, `[turning point,`, { a: "end" }) + T(fa - 8, ft + 42, `${fmt(S[TURN])}]`, { a: "end" });
    const say = s => `${Math.floor(s / 60)} minutes ${s % 60} seconds`;
    m.setAttribute("aria-label", `The heart rate of three runs on the same clock, from ${V0} to 143 beats per minute over 32 minutes. The run of 5 August is drawn as bars with a heavy line; the runs of 28 July and 2 August are thin lines, the second one dashed. A red frame runs from the turning point of 5 August, at ${say(S[TURN])}, to its highest reading, ${bpm(HR[PEAK])} bpm at ${say(S[PEAK])}.`);
    put(m, W, H, g);
  });

  /* ---------- 2. three towers; tower C rises in front of the heading ---------- */
  let tC = 120;
  const towers = fig("f-towers", (m, W) => {
    const ph = W < 700, H = ph ? 540 : 770, ground = H - 64, mpx = (ground - 24) / 125, Y = h => ground - h * mpx;
    const xA = W * .17, xC = W * .5, xB = W * .83, tw = Math.min(150, W * .17);
    const blocked = tC > 75;
    const tower = (cx, h, cls) => `<rect class="${cls}" x="${(cx - tw / 2).toFixed(1)}" y="${Y(h).toFixed(1)}" width="${tw.toFixed(1)}" height="${(h * mpx).toFixed(1)}"/>`;
    const inner = (cx, h, s) => `<text class="ti" x="${cx.toFixed(1)}" y="${(Y(h) + 26).toFixed(1)}" text-anchor="middle">${esc(s)}</text>`;
    let g = tower(xA, 50, "hb-tower") + tower(xB, 100, "hb-tower");
    if (!blocked) g += tower(xC, tC, "hb-tower soft");
    const sight = `x1="${xA}" y1="${Y(50).toFixed(1)}" x2="${xB}" y2="${Y(100).toFixed(1)}"`;
    g += blocked ? `<line class="ln dash" ${sight}/>` : `<line class="sp" ${sight}/>`;
    if (blocked) g += tower(xC, tC, "hb-block");
    g += Ln(8, ground, W - 8, ground, "ln");
    g += Ln(xC, blocked ? ground : Y(tC), xC, Y(75), "ln th") + `<circle class="hb-glass" cx="${xC}" cy="${Y(75).toFixed(1)}" r="6" style="fill:var(--bg)"/>`;
    g += blocked && tw > 110 ? `<text class="ti" x="${xC + 12}" y="${(Y(75) + 5).toFixed(1)}">75 m</text>` : T(xC + (blocked ? tw / 2 + 8 : 12), blocked ? Y(75) + 4 : Y(75) + 24, "75 m");
    g += inner(xA, 50, "50 m") + inner(xB, 100, "100 m") + (blocked ? inner(xC, tC, `${tC} m`) : inner(xC, tC, `${tC} m`));
    for (const [cx, n] of [[xA, "A"], [xC, "C"], [xB, "B"]]) g += T(cx, ground + 30, n, { a: "middle" });
    put(m, W, H, g);
  });
  $$("#f-towers [data-c]").forEach(b => b.addEventListener("click", () => {
    tC = +b.dataset.c;
    $$("#f-towers [data-c]").forEach(x => x.setAttribute("aria-pressed", x === b));
    $("#towers-cap").textContent = tC > 75 ? "C at 120 m: A cannot see B. The line from roof to roof passes C at 75 m." : "C at 60 m: A sees B over it. The line passes C at 75 m.";
    renderOne(towers, true);
  }));

  /* ---------- 3. the street ---------- */
  (function street() {
    const cv = $("#street"); if (!cv) return;
    const info = $("#street-info"), NB = 15, H0 = [4, 7, 3, 5, 9, 2, 6, 8, 3, 4, 10, 5, 2, 7, 6];
    let h = H0.slice(), sel = 7, drag = -1, lay = null, pm = pal(cv);
    const sees = (a, b) => { if (a > b) [a, b] = [b, a]; for (let k = a + 1; k < b; k++) if (h[k] >= h[b] + (h[a] - h[b]) * (b - k) / (b - a)) return false; return true; };
    const X = i => lay.pad + lay.slot * (i + .5), Y = v => lay.base - v * lay.unit;
    function draw() {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = r.width, ht = r.height, pw = Math.round(w * dpr), ph = Math.round(ht * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const phone = w < 700, pad = padFor(w), slot = (w - 2 * pad) / NB, base = ht * (phone ? .4 : .52), top = 44;
      lay = { pad, slot, base, unit: (base - top) / 11, gy: ht * .9, w, ht };
      const seen = new Set(); let links = 0;
      for (let i = 0; i < NB; i++) for (let j = i + 1; j < NB; j++) if (sees(i, j)) { links++; if (i === sel) seen.add(j); if (j === sel) seen.add(i); }
      g.clearRect(0, 0, w, ht);
      g.font = "13px " + (getComputedStyle(cv).getPropertyValue("--mono") || "monospace");
      const bw = slot * .74;
      for (let i = 0; i < NB; i++) {
        const on = i === sel, sn = seen.has(i);
        g.fillStyle = on ? rgba(pm.spot) : sn ? rgba(pm.spot, .38) : rgba(pm.ink, .16);
        g.fillRect(X(i) - bw / 2, Y(h[i]), bw, h[i] * lay.unit);
        g.strokeStyle = rgba(on ? pm.spot : pm.ink, .9); g.lineWidth = 1.5; g.strokeRect(X(i) - bw / 2, Y(h[i]), bw, h[i] * lay.unit);
        g.fillStyle = rgba(pm.ink); g.textAlign = "center"; g.fillText(h[i], X(i), Y(h[i]) - 9);
      }
      g.strokeStyle = rgba(pm.ink); g.lineWidth = 1.5; g.beginPath(); g.moveTo(pad - 8, base); g.lineTo(w - pad + 8, base); g.stroke();
      g.strokeStyle = rgba(pm.spot, .9); g.lineWidth = 1.5; g.setLineDash([6, 5]);
      for (const j of seen) { g.beginPath(); g.moveTo(X(sel), Y(h[sel])); g.lineTo(X(j), Y(h[j])); g.stroke(); }
      g.setLineDash([]);
      const avail = lay.gy - base - 44;   // arcs rise from the nodes towards the street
      for (let i = 0; i < NB; i++) for (let j = i + 1; j < NB; j++) if (sees(i, j)) {
        const on = i === sel || j === sel;
        g.strokeStyle = on ? rgba(pm.spot) : rgba(pm.ink, .45); g.lineWidth = on ? 2.4 : 1.1;
        const mx = (X(i) + X(j)) / 2, rx = (X(j) - X(i)) / 2;
        g.beginPath(); g.ellipse(mx, lay.gy, rx, Math.min(rx * (phone ? 1.5 : .85) + 8, avail), 0, Math.PI, 2 * Math.PI); g.stroke();
      }
      for (let i = 0; i < NB; i++) {
        g.fillStyle = i === sel ? rgba(pm.spot) : seen.has(i) ? rgba(pm.spot, .38) : rgba(pm.bg);
        g.strokeStyle = rgba(pm.ink); g.lineWidth = 1.5;
        g.beginPath(); g.arc(X(i), lay.gy, 7, 0, 7); g.fill(); g.stroke();
      }
      g.fillStyle = rgba(pm.ink2); g.textAlign = "left";
      g.fillText("[the street]", pad, 22); g.fillText("[its visibility graph]", pad, base + 30);
      info.textContent = `Building ${sel + 1} has height ${h[sel]} and sees ${seen.size} others. The street has ${links} links in all.`;
      cv.dataset.sel = sel; cv.dataset.links = links; cv.dataset.seen = seen.size;
    }
    const hit = ev => { const r = cv.getBoundingClientRect(); return { i: clamp(Math.floor((ev.clientX - r.left - lay.pad) / lay.slot), 0, NB - 1), y: ev.clientY - r.top }; };
    cv.addEventListener("pointerdown", ev => {
      const { i, y } = hit(ev); sel = i;
      if (ev.pointerType !== "touch" && y < lay.base + 10 && y > Y(h[i]) - 34) { drag = i; cv.setPointerCapture(ev.pointerId); }
      draw();
    });
    cv.addEventListener("pointermove", ev => {
      if (drag < 0) { if (ev.pointerType === "mouse") { const { i, y } = hit(ev); cv.style.cursor = y < lay.base && y > Y(h[i]) - 34 ? "ns-resize" : "pointer"; } return; }
      h[drag] = clamp(Math.round((lay.base - hit(ev).y) / lay.unit), 1, 10); draw();
    });
    const end = () => { drag = -1; }; cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    const bump = d => { h[sel] = clamp(h[sel] + d, 1, 10); draw(); };
    cv.addEventListener("keydown", e => {
      if (e.key === "ArrowLeft") sel = Math.max(0, sel - 1); else if (e.key === "ArrowRight") sel = Math.min(NB - 1, sel + 1);
      else if (e.key === "ArrowUp") h[sel] = Math.min(10, h[sel] + 1); else if (e.key === "ArrowDown") h[sel] = Math.max(1, h[sel] - 1); else return;
      e.preventDefault(); draw();
    });
    $("#st-new").onclick = () => { h = Array.from({ length: NB }, () => 1 + Math.floor(Math.random() * 9)); draw(); };
    $("#st-reset").onclick = () => { h = H0.slice(); draw(); };
    $("#st-up").onclick = () => bump(1); $("#st-down").onclick = () => bump(-1);
    new ResizeObserver(draw).observe(cv);
    document.addEventListener("themechange", () => { pm = pal(cv); draw(); });
    draw();
  })();

  /* ---------- 4. the hub: its fan crosses the 54 ---------- */
  fig("f-hub", (m, W) => {
    const ph = W < 700, H = ph ? 500 : 720, pad = padFor(W), x0 = pad, x1 = W - pad, top = ph ? 140 : 130, base = H - 46;
    const AX0 = 120, AX1 = 145, yy = h => base - (h - AX0) / (AX1 - AX0) * (base - top), X = s => x0 + s / TOTAL * (x1 - x0), Y = yy;
    const hx = X(S[HUB]), hy = Y(HR[HUB]), seen = new Set(adj[HUB]);
    const bw = Math.max(1, (x1 - x0) / N * .72).toFixed(2);
    let bars = "", sb = "", lines = "";
    for (let i = 0; i < N; i++) { const d = `M${X(S[i]).toFixed(1)} ${Y(HR[i]).toFixed(1)}V${base}`; if (seen.has(i)) sb += d; else bars += d; }
    for (const j of adj[HUB]) lines += `M${hx.toFixed(1)} ${hy.toFixed(1)}L${X(S[j]).toFixed(1)} ${Y(HR[j]).toFixed(1)}`;
    let g = `<path class="hb-barline" d="${bars}" stroke-width="${bw}" fill="none"/><path class="hb-seen" d="${sb}" stroke-width="${bw}" fill="none"/>`;
    g += `<path class="hb-sight" d="${lines}"/>` + Ln(x0, base, x1, base, "ln");
    g += `<line class="sp" x1="${hx.toFixed(1)}" y1="${hy.toFixed(1)}" x2="${hx.toFixed(1)}" y2="${base}"/><circle class="fs" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="9"/>`;
    g += ticks(X, base) + T(x0, base - 10, `[axis starts at ${AX0} bpm]`);
    const nb = adj[HUB], first = Math.min(...nb), last = Math.max(...nb);
    g += Ln(hx, hy - 12, hx, ph ? 64 : 40, "sp");
    if (ph) g += T(hx - 8, 38, `[${bpm(HR[HUB])} bpm at ${fmt(S[HUB])},`, { a: "end" }) + T(hx - 8, 56, `sees ${nb.length}]`, { a: "end" });
    else g += T(hx + 12, 34, `[${bpm(HR[HUB])} bpm at ${fmt(S[HUB])}]`, { a: "start" });
    for (const [j, anchor] of [[first, "start"], [last, "end"]]) {
      const x = X(S[j]), y = Y(HR[j]), ly = ph ? 110 : W < 1251 ? 150 : 96;
      if (anchor === "start" && !ph) g += T(x + 8, Math.round(W * .46 * .74) + 96, `[sees ${fmt(S[j])}]`, { a: "start" });   // under the numeral, beside its red bar
      else g += Ln(x, y - 6, x, ly + 6, "ln th") + T(anchor === "end" && ph ? W - 4 : x + (anchor === "start" ? -2 : 2), ly, `[sees ${fmt(S[j])}]`, { a: anchor });
    }
    put(m, W, H, g);
  });

  /* ---------- 6. all readings sorted by what they see, and the log-log inset ---------- */
  fig("f-deg", (m, W) => {
    const ph = W < 700, per = ph ? 5 : 11, maxd = Math.max(...deg), nTop = D.stats.ge40, H = Math.round(per * maxd + (ph ? 110 : 120)), base = H - 56, step = W / N;
    const sorted = deg.slice().sort((a, b) => a - b), Y = k => base - k * per;
    let g = "", d = "";
    sorted.slice(0, N - nTop).forEach((k, i) => { d += `M${((i + .5) * step).toFixed(1)} ${base}V${Y(k).toFixed(1)}`; });
    g += `<path class="hb-barline" style="stroke-opacity:.55" d="${d}" stroke-width="${(step * .72).toFixed(2)}" fill="none"/>`;
    const top = sorted.slice(-nTop), bwid = ph ? 6 : 9;
    top.forEach((k, j) => { g += `<rect class="fs" x="${(W - (nTop - j) * bwid).toFixed(1)}" y="${Y(k).toFixed(1)}" width="${bwid}" height="${(k * per).toFixed(1)}"/>`; });
    g += Ln(0, base, W, base, "ln") + T(ph ? 8 : 18, base + 30, ph ? `[${N} readings, one bar each]` : `[${N} readings, each bar one reading, sorted by how many others it sees]`);
    const few = deg.filter(k => k <= 10).length, x78 = few * step, by = Y(10) - (ph ? 30 : 56);
    g += Ln(0, by, x78, by, "ln") + Ln(0, by - 7, 0, by + 7) + Ln(x78, by - 7, x78, by + 7) + T(x78 / 2, by - 12, `[${Math.round(few / N * 100)}% see 10 or fewer]`, { a: "middle" });
    const x5 = W - nTop * bwid;
    g += Ln(x5 - 4, Y(top[0]) - 6, x5 - 26, Y(top[0]) - 6, "ln th") + T(x5 - 32, Y(top[0]) - 2, `[${nTop} see 40 or more]`, { a: "end" });
    g += T(W - bwid * nTop - 10, Y(maxd) + 5, `[${maxd}]`, { a: "end" });
    put(m, W, H, g);
  });
  fig("f-deg2", (m, W) => {
    const ph = W < 400, H = Math.round(W * (ph ? 1 : .86)), ml = 56, mr = 12, mt = 14, mb = 52;
    const dd = D.degdist, kmax = Math.max(...dd.k), lx1 = Math.log10(kmax) + .16, ly0 = -3.8, ly1 = -.8;
    const X = k => ml + Math.log10(k) / lx1 * (W - ml - mr), Y = p => mt + (ly1 - Math.log10(p)) / (ly1 - ly0) * (H - mt - mb);
    const sup = { 1: "\u00b9", 2: "\u00b2", 3: "\u00b3", 4: "\u2074" }, bot = H - mb;
    let g = "";
    for (let e = Math.ceil(ly0); e <= Math.floor(ly1); e++) g += Ln(ml, Y(10 ** e), W - mr, Y(10 ** e), "ln th dash") + T(ml - 8, Y(10 ** e) + 4, "10\u207b" + sup[-e], { a: "end" });
    g += Ln(ml, bot, W - mr, bot, "ln") + Ln(ml, mt, ml, bot, "ln");
    for (const k of [1, 10]) g += Ln(X(k), bot, X(k), bot + 7, "ln th") + T(X(k), bot + 24, String(k), { a: "middle" });
    g += T((ml + W - mr) / 2, H - 8, "sightlines k, share of readings P(k)", { a: "middle" });
    const [fm, fb] = dd.fit, kA = 4, kB = Math.max(...dd.bin_k);
    g += `<line class="ln" x1="${X(kA).toFixed(1)}" y1="${Y(10 ** (fb + fm * Math.log10(kA))).toFixed(1)}" x2="${X(kB).toFixed(1)}" y2="${Y(10 ** (fb + fm * Math.log10(kB))).toFixed(1)}"/>`;
    for (let i = 0; i < dd.k.length; i++) g += `<circle class="hb-dot" style="fill-opacity:.55" cx="${X(dd.k[i]).toFixed(1)}" cy="${Y(dd.count[i] / N).toFixed(1)}" r="2.8"/>`;
    for (let i = 0; i < dd.bin_k.length; i++) g += `<circle class="fs" cx="${X(dd.bin_k[i]).toFixed(1)}" cy="${Y(dd.bin_p[i]).toFixed(1)}" r="6"/>`;
    g += T(ml + 14, bot - 16, `[slope ${MINUS}${D.stats.gamma}]`, { a: "start" });
    put(m, W, H, g);
  });

  /* ---------- the map, as path strings that both SVG and canvas (Path2D) can use ---------- */
  const WIN = { x0: 450, x1: 2750, y0: 430, y1: 1400 };
  const poly = (a, P, close) => { let d = ""; for (let i = 0; i < a.length; i += 2) { const q = P(a[i], a[i + 1]); d += (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); } return close ? d + "Z" : d; };
  const mapD = (P, kind) => {
    if (kind === "sea") { const c = MAP.coast[0], q = P(c[c.length - 2], 2600), r = P(c[0], 2600); return poly(c, P) + "L" + q[0].toFixed(1) + " " + q[1].toFixed(1) + "L" + r[0].toFixed(1) + " " + r[1].toFixed(1) + "Z"; }
    if (kind === "coast") return poly(MAP.coast[0], P);
    const closed = kind !== "roads" && kind !== "paths", src = kind === "water" ? MAP.water : MAP[kind];
    return src.map(a => poly(a, P, closed)).join("");
  };
  const winD = (P, z = 0) => { const c = [[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1]].map(([x, y]) => P(x, y, z)); return "M" + c.map(q => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L") + "Z"; };
  const CREDIT = MAP.credit;

  /* ---------- 7. communities, on the map and as a network ---------- */
  fig("f-comm", (m, W) => {
    const ph = W < 700, hA = ph ? 150 : 330, H = hA + (ph ? 560 : 760), k = (W - 24) / (WIN.x1 - WIN.x0 - 120);
    const ox = 12 - (WIN.x0 + 60) * k, oy = (hA - (1300 - 650) * k) / 2 - 650 * k;   // the route's band (y 650 to 1300) sits in the middle of part A
    const Pm = (x, y) => [ox + x * k, oy + y * k];
    let g = `<defs><clipPath id="hb-cm"><rect x="0" y="0" width="${W}" height="${hA}"/></clipPath></defs><g clip-path="url(#hb-cm)">`;
    g += `<path class="hb-sea" d="${mapD(Pm, "sea")}"/><path class="hb-beach" d="${mapD(Pm, "beach")}"/><path class="hb-marsh" d="${mapD(Pm, "marsh")}"/><path class="hb-wood" d="${mapD(Pm, "wood")}"/>`;
    g += `<path class="hb-roads" d="${mapD(Pm, "roads")}"/><path class="hb-bld" d="${mapD(Pm, "buildings")}"/><path class="ln th" fill="none" d="${mapD(Pm, "coast")}"/>`;
    // the route, each stretch of one community in its own tint; the way back runs a little lower so the two legs do not cover each other
    const lane = i => (i >= TURN ? 1 : -1) * (ph ? 4 : 8), w = ph ? 5 : 10;
    for (const r of runs) {
      let d = ""; for (let i = r.a; i <= Math.min(N - 1, r.b + 1); i++) { const q = Pm(G0.xy[i][0], G0.xy[i][1]); d += (i === r.a ? "M" : "L") + q[0].toFixed(1) + " " + (q[1] + lane(i)).toFixed(1); }
      g += `<path fill="none" stroke-linejoin="round" class="${r.c === BIG ? "sp" : "ln"}" style="stroke-width:${w}px;stroke-linecap:butt;${r.c === BIG ? "" : "stroke-opacity:" + tint(r.c) + ";"}" d="${d}"/>`;
    }
    g += `</g>` + T(12, hA - 8, CREDIT, { a: "start" });
    if (!ph) for (const r of [runs[6], runs[5], runs[2]]) {
      const i = (r.a + r.b) >> 1, q = Pm(G0.xy[i][0], G0.xy[i][1]), up = r === runs[6] ? 1 : -1, ly = r === runs[5] ? 26 : up > 0 ? q[1] + 62 : q[1] - 78;
      const lx = clamp(q[0], 150, W - 150);
      const t1 = `[community ${r.c + 1}, ${csize[r.c]} readings]`, bw = t1.length * 7.9 + 16;
      g += Ln(q[0], q[1] + up * 14, q[0], up > 0 ? ly - 16 : ly + 25, "ln th") + (r === runs[5] ? `<rect class="hb-paper" x="${(lx - bw / 2).toFixed(1)}" y="${ly - 17}" width="${bw.toFixed(1)}" height="42"/>` : "") + T(lx, ly, t1, { a: "middle" }) + T(lx, ly + 17, `${fmt(S[r.a])} to ${fmt(S[r.b])}`, { a: "middle" });
    }
    // the network under it
    const top = hA + 26, hh = H - top - 8, s = ph ? Math.min(W / 2 - 20, 230) : hh / 2 - 6;
    let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
    for (let i = 0; i < N; i++) if (D.comm[i] === BIG) { u0 = Math.min(u0, L.net[2 * i]); u1 = Math.max(u1, L.net[2 * i]); v0 = Math.min(v0, L.net[2 * i + 1]); v1 = Math.max(v1, L.net[2 * i + 1]); }
    const cx = ph ? W / 2 - (u0 + u1) / 2 * s : W - s * .98 + 40, cy = ph ? top + hh / 2 - (v0 + v1) / 2 * s : top + hh / 2;
    const X = i => cx + L.net[2 * i] * s, Y = i => cy + L.net[2 * i + 1] * s;
    let all = ""; for (const [a, b] of E) all += `M${X(a).toFixed(1)} ${Y(a).toFixed(1)}L${X(b).toFixed(1)} ${Y(b).toFixed(1)}`;
    let nodes = "", big = "";
    for (let i = 0; i < N; i++) {
      const r = (2.4 + Math.sqrt(deg[i]) * .6).toFixed(1);
      if (D.comm[i] === BIG) big += `<circle class="fs" cx="${X(i).toFixed(1)}" cy="${Y(i).toFixed(1)}" r="${r}"/>`;
      else nodes += `<circle class="fi" style="fill-opacity:${tint(D.comm[i])}" cx="${X(i).toFixed(1)}" cy="${Y(i).toFixed(1)}" r="${r}"/>`;
    }
    const f = 18, bx0 = cx + u0 * s, bx1 = cx + u1 * s, by0 = cy + v0 * s, by1 = cy + v1 * s, fx = bx0 - f, fy = by0 - f, fw = bx1 - bx0 + 2 * f, fh = by1 - by0 + 2 * f;
    // the right side of the frame goes down first, so links cross in front of it; the other three sides come after the nodes
    g += `<line class="sp" x1="${(fx + fw).toFixed(1)}" y1="${fy.toFixed(1)}" x2="${(fx + fw).toFixed(1)}" y2="${(fy + fh).toFixed(1)}"/><path class="hb-link" d="${all}"/>` + nodes + big;
    g += `<path class="sp" fill="none" d="M${(fx + fw).toFixed(1)} ${fy.toFixed(1)}H${fx.toFixed(1)}V${(fy + fh).toFixed(1)}H${(fx + fw).toFixed(1)}"/>`;
    if (!ph && fx > 330) {
      const grp = c => { let sx = 0, sy = 0, n = 0; for (let i = 0; i < N; i++) if (D.comm[i] === c) { sx += X(i); sy += Y(i); n++; } return { c, x: sx / n, y: sy / n }; };
      let prev = -99;
      for (const o of [grp(runs[5].c), grp(BIG)].sort((p, q) => p.y - q.y)) {
        const ly = Math.max(o.y, prev + 52); prev = ly;
        g += `<polyline class="ln th" fill="none" points="300,${(ly + 6).toFixed(1)} 320,${ly.toFixed(1)} ${o.x.toFixed(1)},${o.y.toFixed(1)}"/><circle class="hb-glass" cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="4"/>` + T(296, ly + 2, `[community ${o.c + 1}, ${csize[o.c]} readings]`, { a: "end" }) + T(296, ly + 20, span(o.c), { a: "end" });
      }
    }
    put(m, W, H, g);
  });
  fig("f-ribbon", (m, W) => {
    const H = 84, y0 = 6, h = 40, X = s => s / TOTAL * W;
    let g = "";
    runs.forEach((r, k) => {
      const xa = X(S[r.a]), xb = k + 1 < runs.length ? X(S[runs[k + 1].a]) : W, wd = Math.max(1, xb - xa - 1);
      g += r.c === BIG ? `<rect class="fs" x="${xa.toFixed(1)}" y="${y0}" width="${wd.toFixed(1)}" height="${h}"/>` : `<rect class="fi" style="fill-opacity:${tint(r.c)}" x="${xa.toFixed(1)}" y="${y0}" width="${wd.toFixed(1)}" height="${h}"/>`;
      g += T(xa + wd / 2, y0 + 26, String(r.c + 1), { a: "middle" });
    });
    g += ticks(X, y0 + h + 4);
    put(m, W, H, g);
  });

  /* ---------- 8. the heart ---------- */
  const hs = { mode: "run", shuf: null };
  const edgesOf = y => {   // the same rule as the data file: from each reading, every later reading whose slope beats all the slopes before it
    const out = [];
    for (let i = 0; i < N; i++) { let top = -Infinity; for (let j = i + 1; j < N; j++) { const sl = (y[j] - y[i]) / (S[j] - S[i]); if (sl > top + 1e-12) { out.push([i, j]); top = sl; } } }
    return out;
  };
  const shuffled = () => {
    let a = 7; const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const y = HR.slice(); for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [y[i], y[j]] = [y[j], y[i]]; }
    return edgesOf(y);
  };
  const hcap = $("#heart-cap");
  const heartFig = fig("f-heart", (m, W) => {
    const ph = W < 700, H = Math.round(W * (ph ? 1.32 : .9)), P = D.heart;
    let xmin = 9, xmax = -9, ymin = 9, ymax = -9;
    for (const [x, y] of P) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
    const sc = Math.min((W - 40) / (xmax - xmin), (H - 150) / (ymax - ymin)), cx = W / 2, cy = 52 + (H - 150) / 2 + 30;
    const X = x => cx + (x - (xmin + xmax) / 2) * sc, Y = y => cy + (y - (ymin + ymax) / 2) * sc;
    let g = "";
    if (hs.mode !== "dots") {
      const ed = hs.mode === "run" ? E : (hs.shuf || (hs.shuf = shuffled()));
      let d = ""; for (const [a, b] of ed) d += `M${X(P[a][0]).toFixed(1)} ${Y(P[a][1]).toFixed(1)}L${X(P[b][0]).toFixed(1)} ${Y(P[b][1]).toFixed(1)}`;
      g += `<path class="hb-chord" d="${d}"/>`;
      hcap.textContent = hs.mode === "run" ? `${nf(E.length)} lines of sight, from the run.` : `${nf(ed.length)} lines of sight, from the same readings shuffled in time (one fixed shuffle, computed in your browser).`;
    } else hcap.textContent = `${N} points on a heart-shaped curve, in time order. No lines yet.`;
    let dots = ""; for (const [x, y] of P) dots += `<circle class="hb-dot" cx="${X(x).toFixed(1)}" cy="${Y(y).toFixed(1)}" r="${ph ? 1.7 : 2.2}"/>`;
    g += dots;
    const tip = P[0], hp = P[HUB], hx = X(hp[0]), hy = Y(hp[1]), ly = Y(ymin) - 26;
    g += Ln(X(tip[0]), Y(tip[1]) + 8, X(tip[0]), Y(tip[1]) + 36, "ln th") + T(X(tip[0]), Y(tip[1]) + 54, "[first and last readings]", { a: "middle" });
    g += `<circle class="hb-glass" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="6" style="fill:var(--ink)"/>` + Ln(hx, hy - 8, hx, ly + 8, "ln th") + T(hx, ly, `[reading ${HUB + 1} of ${N}, the ${bpm(HR[HUB])} bpm peak]`, { a: "middle" });
    put(m, W, H, g);
  });
  $$("#f-heart [data-h]").forEach(b => b.addEventListener("click", () => {
    hs.mode = b.dataset.h; $$("#f-heart [data-h]").forEach(x => x.setAttribute("aria-pressed", x === b)); renderOne(heartFig, true);
  }));

  /* ---------- 9. three runs, three networks ---------- */
  GS.forEach((q, k) => fig("f-r3-" + k, (m, W) => {
    const ph = W < 500, H = ph ? 480 : Math.round(W * 1.4), s = Math.min(W, H) / 2 - 36, cx = W / 2, cy = H / 2 + 6, X = i => cx + q.L.net[2 * i] * s, Y = i => cy + q.L.net[2 * i + 1] * s;
    const hub = q.HUB, pk = q.PEAK, same = hub === pk;
    let all = ""; for (const [a, b] of q.E) all += `M${X(a).toFixed(1)} ${Y(a).toFixed(1)}L${X(b).toFixed(1)} ${Y(b).toFixed(1)}`;
    let mine = ""; for (const j of q.adj[hub]) mine += `M${X(hub).toFixed(1)} ${Y(hub).toFixed(1)}L${X(j).toFixed(1)} ${Y(j).toFixed(1)}`;
    let nodes = ""; for (let i = 0; i < q.N; i++) nodes += `<circle class="fi" style="fill-opacity:.6" cx="${X(i).toFixed(1)}" cy="${Y(i).toFixed(1)}" r="${(1.8 + Math.sqrt(q.deg[i]) * .45).toFixed(1)}"/>`;
    let g = `<path class="hb-link" d="${all}"/><path class="hb-sight" d="${mine}"/>` + nodes + `<circle class="fs" cx="${X(hub).toFixed(1)}" cy="${Y(hub).toFixed(1)}" r="8"/>`;
    const lab = (i, text, top) => { const x = X(i), y = Y(i), tw = text.length * 7.9, lx = clamp(x, tw / 2 + 4, W - tw / 2 - 4); return Ln(x, top ? 22 : H - 20, x, y + (top ? -9 : 9), "ln th") + T(lx, top ? 14 : H - 6, text, { a: "middle" }); };
    if (!same) g += `<circle class="hb-glass" cx="${X(pk).toFixed(1)}" cy="${Y(pk).toFixed(1)}" r="9"/>` + lab(pk, `[highest, ${bpm(q.HR[pk])} bpm, sees ${q.deg[pk]}]`, false);
    else g += `<circle class="hb-glass" cx="${X(hub).toFixed(1)}" cy="${Y(hub).toFixed(1)}" r="13"/>`;
    g += lab(hub, same ? `[busiest and highest, ${bpm(q.HR[hub])} bpm]` : `[busiest, ${bpm(q.HR[hub])} bpm at ${fmt(q.S[hub])}]`, true);
    put(m, W, H, g);
  }));

  /* ---------- 5. the graph on its own map: stacked sheets seen at an angle ---------- */
  (function iso() {
    const cv = $("#iso"); if (!cv) return;
    const info = $("#iso-info"), lift$ = $("#iso-lift"), liftOut = $("#iso-lift-out");
    let G = GS[CUR], lift = reduce ? .8 : 0, sel = G.HUB, hover = -1, pm = pal(cv), raf = 0, onscreen = false, nodesXY = [], cache = { key: "", d: null }, started = false;
    const ZG = 340, HK = .3;   // layer gap in metres, arc height per metre of link
    const LO = 12, ok = i => i >= LO && i <= G.N - 1 - LO;
    const cxm = (WIN.x0 + WIN.x1) / 2, cym = (WIN.y0 + WIN.y1) / 2;
    let geo = null;   // projection and fit of the current size
    const setGeo = (w, h) => {
      const ph = w < 700, psi = (ph ? 82 : -24) * Math.PI / 180, el = (ph ? 46 : 36) * Math.PI / 180, cs = Math.cos(psi), sn = Math.sin(psi), se = Math.sin(el), ce = Math.cos(el);
      const raw = (x, y, z) => { const dx = x - cxm, dy = y - cym; return [dx * cs - dy * sn, (dx * sn + dy * cs) * se - z * ce]; };
      const zt = 3 * ZG;
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
      for (const [x, y] of [[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1]]) for (const z of [0, zt]) { const q = raw(x, y, z); a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
      const mL = ph ? 14 : w * .05, mR = ph ? 14 : w * .04, mT = ph ? 60 : 70, mB = ph ? 30 : 40;
      const k = Math.min((w - mL - mR) / (b - a), (h - mT - mB) / (d - c));
      const ox = mL + (w - mL - mR - (b - a) * k) / 2 - a * k, oy = mT + (h - mT - mB - (d - c) * k) / 2 - c * k;
      geo = { w, h, ph, k, P: (x, y, z = 0) => { const q = raw(x, y, z); return [ox + q[0] * k, oy + q[1] * k]; }, ce, hk: HK * k * ce };
    };
    function build() {
      const key = [geo.w, geo.h, lift.toFixed(3), CUR].join();
      if (cache.key === key) return cache.d;
      const zl = n => lift * ZG * n, d = { z: [0, 1, 2, 3].map(zl) };
      const L0 = (x, y) => geo.P(x, y, d.z[0]), L1 = (x, y) => geo.P(x, y, d.z[1]), L2 = (x, y) => geo.P(x, y, d.z[2]);
      d.win = d.z.map(z => new Path2D(winD((x, y) => geo.P(x, y, z))));
      d.sea = new Path2D(mapD(L0, "sea")); d.beach = new Path2D(mapD(L0, "beach")); d.coast = new Path2D(mapD(L0, "coast"));
      d.marsh = new Path2D(mapD(L1, "marsh")); d.wood = new Path2D(mapD(L1, "wood")); d.roads = new Path2D(mapD(L1, "roads")); d.paths = new Path2D(mapD(L1, "paths")); d.bld = new Path2D(mapD(L1, "buildings"));
      let r = ""; for (let i = 0; i < G.N; i++) { const q = L2(G.xy[i][0], G.xy[i][1]); r += (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); } d.route = new Path2D(r);
      nodesXY = G.xy.map(([x, y]) => geo.P(x, y, d.z[3]));
      const bucket = [new Path2D(), new Path2D(), new Path2D()];
      for (const [a, b] of G.E) {
        const A = nodesXY[a], B = nodesXY[b], len = Math.hypot(G.xy[a][0] - G.xy[b][0], G.xy[a][1] - G.xy[b][1]), h = lift * len * geo.hk;
        const t = bucket[len < G.D.stats.link_m_median ? 0 : len < 1000 ? 1 : 2]; t.moveTo(A[0], A[1]); t.quadraticCurveTo((A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 2 * h, B[0], B[1]);
      }
      d.arcs = bucket; cache = { key, d };
      return d;
    }
    const arcPath = (a, b, d) => { const A = nodesXY[a], B = nodesXY[b], len = Math.hypot(G.xy[a][0] - G.xy[b][0], G.xy[a][1] - G.xy[b][1]), h = lift * len * geo.hk, p = new Path2D(); p.moveTo(A[0], A[1]); p.quadraticCurveTo((A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 2 * h, B[0], B[1]); return p; };
    const act = () => hover >= 0 ? hover : sel;
    function draw() {
      raf = 0;
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width), h = Math.round(r.height);
      if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      if (!geo || geo.w !== w || geo.h !== h) { setGeo(w, h); cache.key = ""; }
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const d = build(), ink = a => rgba(pm.ink, a), L2 = (x, y) => geo.P(x, y, d.z[2]);
      g.lineJoin = "round"; g.lineCap = "round"; g.font = "13px " + (getComputedStyle(cv).getPropertyValue("--mono") || "monospace");
      const sheet = (n, fill) => { if (fill) { g.fillStyle = rgba(pm.bg, fill); g.fill(d.win[n]); } g.strokeStyle = ink(.7); g.lineWidth = 1.2; g.stroke(d.win[n]); };
      const clipTo = n => { g.save(); g.clip(d.win[n]); };
      const hasSel = act() >= 0, a0 = act();
      // layer 0: sea, beach, coast
      sheet(0, 1); clipTo(0); g.fillStyle = ink(.14); g.fill(d.sea); g.fillStyle = ink(.3); g.fill(d.beach); g.strokeStyle = ink(.9); g.lineWidth = 1.4; g.stroke(d.coast); g.restore();
      // layer 1: land cover, roads, paths, buildings
      sheet(1, .8 * clamp(lift / .3, 0, 1)); clipTo(1); g.fillStyle = ink(.24); g.fill(d.wood); g.fillStyle = ink(.14); g.fill(d.marsh); g.strokeStyle = ink(.3); g.lineWidth = .8; g.stroke(d.marsh);
      g.strokeStyle = ink(.34); g.lineWidth = .8; g.stroke(d.roads); g.setLineDash([3, 3]); g.strokeStyle = ink(.5); g.stroke(d.paths); g.setLineDash([]); g.fillStyle = ink(.62); g.fill(d.bld); g.restore();
      // layer 2: the route
      sheet(2, 0); g.strokeStyle = ink(.9); g.lineWidth = 2.2; g.stroke(d.route);
      // layer 3: the graph
      sheet(3, 0);
      g.lineWidth = .7; g.strokeStyle = ink(hasSel ? .2 : .3); g.stroke(d.arcs[0]); g.strokeStyle = ink(hasSel ? .3 : .45); g.stroke(d.arcs[1]); g.lineWidth = 1; g.strokeStyle = ink(hasSel ? .55 : .7); g.stroke(d.arcs[2]);
      // the hub's links, or the chosen reading's, in the spot ink; its thread runs down to the ground
      g.strokeStyle = rgba(pm.spot, .95); g.lineWidth = 1.5; for (const j of G.adj[a0]) g.stroke(arcPath(a0, j, d));
      const thr = new Set([G.HUB, G.TURN, a0, ...G.D.stats.hubs.slice(1, 4).map(q => q.i)].filter(ok));
      for (const i of thr) { const top = nodesXY[i], low = geo.P(G.xy[i][0], G.xy[i][1], 0), hot = i === a0; g.strokeStyle = hot ? rgba(pm.spot) : ink(.6); g.lineWidth = hot ? 1.4 : .8; g.beginPath(); g.moveTo(top[0], top[1]); g.lineTo(low[0], low[1]); g.stroke(); g.fillStyle = rgba(pm.bg); g.beginPath(); g.arc(low[0], low[1], 3.5, 0, 7); g.fill(); g.strokeStyle = hot ? rgba(pm.spot) : ink(.8); g.lineWidth = 1.2; g.stroke(); }
      for (let i = 0; i < G.N; i++) { const q = nodesXY[i], on = i === a0 || G.adj[a0].includes(i); g.fillStyle = on ? rgba(pm.spot) : ink(.85); g.beginPath(); g.arc(q[0], q[1], i === a0 ? 5.5 : on && ok(i) ? 3 : 2.1, 0, 7); g.fill(); }
      g.strokeStyle = ink(1); g.lineWidth = 1.6; g.beginPath(); g.arc(nodesXY[a0][0], nodesXY[a0][1], 9, 0, 7); g.stroke();
      // labels, each with a halo in the ground colour
      const lab = (t, x, y, al = "left") => { const tw = g.measureText(t).width; x = al === "center" ? clamp(x, tw / 2 + 10, w - tw / 2 - 10) : al === "right" ? clamp(x, tw + 10, w - 10) : clamp(x, 10, w - tw - 10); g.textAlign = al; g.lineWidth = 5; g.strokeStyle = rgba(pm.bg); g.strokeText(t, x, y); g.fillStyle = ink(1); g.fillText(t, x, y); };
      let q = geo.P(1900, 1380, d.z[0]); lab("Atlantic", q[0], q[1], "center");
      q = geo.P(700, 1330, d.z[0]); lab("beach", q[0], q[1], "center");
      q = geo.P(1520, 900, d.z[1]); lab("salt marsh", q[0], q[1], "center");
      const c0 = geo.P(WIN.x0, WIN.y0, d.z[3]), c1 = geo.P(WIN.x1, WIN.y0, d.z[3]), edgeY = x => c0[1] + (c1[1] - c0[1]) * clamp((x - c0[0]) / (c1[0] - c0[0]), 0, 1);
      const flag = (i, t, al, hot, up) => { const q = nodesXY[i], y = edgeY(q[0] + (al === "left" && hot ? 290 : 0)) - up; g.strokeStyle = hot ? rgba(pm.spot) : ink(.9); g.lineWidth = hot ? 1.6 : 1; g.beginPath(); g.moveTo(q[0], q[1] - (hot ? 12 : 6)); g.lineTo(q[0], y); g.stroke(); lab(t, q[0] + (al === "right" ? -7 : 7), y + 9, al); };
      if (geo.ph) {
        const lo = geo.P(G.xy[G.TURN][0], G.xy[G.TURN][1], 0), by = Math.max(...[[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1]].map(c => geo.P(c[0], c[1], 0)[1])) + 4;
        g.strokeStyle = ink(.9); g.lineWidth = 1; g.beginPath(); g.moveTo(lo[0], lo[1] + 4); g.lineTo(lo[0], by + 8); g.stroke();
        lab(`[turning point, ${fmt(G.S[G.TURN])}]`, lo[0], by + 22, "center"); flag(a0, `[${bpm(G.HR[a0])} bpm at ${fmt(G.S[a0])}, sees ${G.deg[a0]}]`, "right", true, 38); }
      else { flag(G.TURN, `[turning point, ${fmt(G.S[G.TURN])}]`, "left", false, 26); flag(a0, `[${a0 === G.HUB ? "busiest: " : ""}${bpm(G.HR[a0])} bpm at ${fmt(G.S[a0])}, sees ${G.deg[a0]}]`, nodesXY[a0][0] < w * .6 ? "left" : "right", true, 26); }
      if (lift > .25) { const names = geo.ph ? [] : [[0, "sea and coast"], [1, "land, roads, buildings"], [2, "route"], [3, "visibility graph"]]; for (const [n, t] of names) { const p = geo.P(WIN.x0, WIN.y1, d.z[n]), q = geo.P(WIN.x1, WIN.y1, d.z[n]); g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(q[1] - p[1], q[0] - p[0])); g.textAlign = "left"; g.lineWidth = 5; g.strokeStyle = rgba(pm.bg); g.strokeText(`[${t}]`, n === 3 ? 72 : 12, 17); g.fillStyle = ink(.9); g.fillText(`[${t}]`, n === 3 ? 72 : 12, 17); g.restore(); } }
      
      // read-out
      const sp = G.speed[a0];
      info.textContent = `Reading at ${fmt(G.S[a0])}, ${bpm(G.HR[a0])} bpm, ${pace(sp)} per km: sees ${G.deg[a0]} other readings${a0 === G.HUB ? ", the most of the run" : ""}.`;
    }
    const want = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const setLift = v => { lift = clamp(v, 0, 1); lift$.value = lift; liftOut.textContent = lift.toFixed(2); want(); };
    lift$.addEventListener("input", () => { setLift(+lift$.value); started = true; });
    let tw = 0, rising = false;
    const rise = () => { if (rising) return; rising = true; const t0 = performance.now(), v1 = .8; const step = t => { const u = clamp((t - t0) / 1800, 0, 1), e = 1 - Math.pow(1 - u, 3); if (started) return; setLift(v1 * e); if (u < 1) tw = requestAnimationFrame(step); }; tw = requestAnimationFrame(step); };
    runListeners.push(k => { G = GS[k]; sel = G.HUB; hover = -1; geo = null; cache.key = ""; want(); });
    const pick = ev => { const r = cv.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top; let best = -1, bd = (ev.pointerType === "touch" ? 30 : 16) ** 2; nodesXY.forEach((q, i) => { if (!ok(i)) return; const dd = (q[0] - mx) ** 2 + (q[1] - my) ** 2; if (dd < bd) { bd = dd; best = i; } }); return best; };
    cv.addEventListener("pointermove", ev => { if (ev.pointerType === "mouse") { const b = pick(ev); if (b !== hover) { hover = b; want(); } } });
    cv.addEventListener("pointerleave", () => { hover = -1; want(); });
    cv.addEventListener("pointerdown", ev => { const b = pick(ev); if (b >= 0) { sel = b; hover = -1; want(); } });
    cv.addEventListener("keydown", e => {
      if (e.key === "ArrowRight") sel = clamp(sel + 1, LO, G.N - 1 - LO); else if (e.key === "ArrowLeft") sel = clamp(sel - 1, LO, G.N - 1 - LO); else if (e.key === "Home") sel = G.HUB; else if (e.key === "Escape") sel = G.HUB; else return;
      hover = -1; e.preventDefault(); want();
    });
    new ResizeObserver(want).observe(cv);
    document.addEventListener("themechange", () => { pm = pal(cv); want(); });
    new IntersectionObserver(es => { onscreen = es[0].isIntersecting; if (onscreen) { want(); if (!started && !reduce && lift === 0) rise(); } }, { threshold: .08 }).observe(cv);
    setLift(lift);
    cv.dataset.ready = "1";
  })();

  figs.forEach(g => { new ResizeObserver(() => renderOne(g)).observe(g.m); renderOne(g, true); });

  /* ---------- 5. the live replay ---------- */
  (function monitor() {
    const root = $("#mon"); if (!root) return;
    let N, S, HR, TOTAL, HMIN, HMAX, NC, E, edgeUpTo, adj, deg, HUB, D, L, MT;   // the run on show; useRun() fills them
    const cNet = $("#mon-net"), cEcg = $("#mon-ecg"), cHeart = $("#mon-heart"), cStrip = $("#mon-strip");
    const gb = id => document.getElementById(id);
    let pm = pal(cNet);
    const lowOf = () => mix(pm.ink, pm.bg, .55), ramp = u => mix(lowOf(), pm.spot, clamp(u, 0, 1));
    const sw = $(".hb-sw"); sw.innerHTML = Array.from({ length: 8 }, (_, i) => `<i style="background:${cssRamp(i / 7)}"></i>`).join("");
    const fit = c => { const r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(1, r.width), h = Math.max(1, r.height), pw = Math.round(w * dpr), ph = Math.round(h * dpr); if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; } const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w, h }; };
    const mono = () => getComputedStyle(root).getPropertyValue("--mono") || "monospace";
    const box = (name, w, h) => name === "map" ? { cx: w / 2, cy: h / 2, sx: (w - 40) / 2, sy: (w - 40) / 2 } : name === "series" ? { cx: w / 2, cy: (44 + h - 50) / 2, sx: (w - 56) / 2, sy: (h - 44 - 50) / 2 } : (s => ({ cx: w / 2, cy: h / 2, sx: name === "net" ? Math.min(w - 40, (h - 24) * 1.45) / 2 : s, sy: name === "net" ? (h - 24) / 2 : s }))(Math.min(w - 40, h - 40) / 2);
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    let layout = "net", fromN = "net", toN = "net", from, to, morphT0 = -1e9;
    const MORPH = 1.2; let cur;

    let colorMode = "hr", playing = false, speed = 1, cursor = 1, lastShown = 1, touched = false, appear;
    const DURATION = 48;
    let hover = -1, pin = -1, soundOn = false, actx = null, onscreen = false, raf = 0, prev = performance.now() / 1000, lastAppearT = -1e9;
    const nodeU = i => colorMode === "hr" ? (HR[i] - HMIN) / (HMAX - HMIN) : D.comm[i] / (NC - 1);

    // heartbeat timing: only while the replay plays
    let lastBeat = -10, nextBeat = 0, beatInterval = .6, rTime = -10, ripples = [];
    const curIdx = () => clamp(Math.floor(cursor) - 1, 0, N - 1);
    const g_ = (x, m, w) => Math.exp(-((x - m) * (x - m)) / (2 * w * w));
    const ecgAt = (tau, s) => { const x = tau / s; return .12 * g_(x, .08, .025) - .12 * g_(x, .17, .009) + g_(x, .2, .012) - .26 * g_(x, .226, .011) + .28 * g_(x, .42, .05); };
    const squeeze = () => clamp(beatInterval / .75, .55, 1);
    function thump(t0, f, gain) {
      const o = actx.createOscillator(), v = actx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * .45, t0 + .12);
      v.gain.setValueAtTime(.0001, t0); v.gain.exponentialRampToValueAtTime(gain, t0 + .012); v.gain.exponentialRampToValueAtTime(.0001, t0 + .16);
      o.connect(v).connect(actx.destination); o.start(t0); o.stop(t0 + .2);
    }
    function beat(now) {
      beatInterval = 60 / HR[curIdx()]; lastBeat = now; nextBeat = now + beatInterval;
      const s = squeeze(); rTime = now + .2 * s; ripples.push(rTime);
      if (soundOn && actx) { const t = actx.currentTime + .2 * s; thump(t, 78, .55); thump(t + .2 * s + .02, 64, .3); }
    }
    const live = () => playing && !reduce;   // the heart and the ECG move only while the run plays

    // ECG: a standard PQRST shape, spaced by the reading on screen. A drawing, not a recording
    let ecgCol = null, sweepX = 0, ecgW = 0;
    function drawEcg(now, dt) {
      const { g, w, h } = fit(cEcg), W = Math.floor(w);
      g.clearRect(0, 0, w, h);
      const mid = h * .68, amp = h * .56;
      g.lineWidth = 2; g.lineJoin = "round"; g.lineCap = "round";
            if (!live()) {
        const iv = 60 / HR[curIdx()], s = clamp(iv / .75, .55, 1), pxps = 150;
        g.strokeStyle = rgba(pm.spot); g.beginPath();
        for (let x = 0; x < W; x++) { const y = mid - ecgAt((x / pxps) % iv, s) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke(); ecgW = 0; return;
      }
      if (W !== ecgW) { ecgW = W; ecgCol = new Float32Array(W).fill(NaN); sweepX = 0; }
      const pxps = 150, s = squeeze(), adv = Math.min(W, pxps * dt);
      for (let k = 0; k < adv; k++) { const tau = now - (adv - k) / pxps - lastBeat; ecgCol[(Math.floor(sweepX) + k) % W] = tau >= 0 && tau < beatInterval + .3 ? ecgAt(tau, s) : 0; }
      sweepX = (sweepX + adv) % W;
      for (let k = 0; k < 26; k++) ecgCol[(Math.floor(sweepX) + k) % W] = NaN;
      const CH = 12;
      for (let x0 = 0; x0 < W; x0 += CH) {
        const behind = ((Math.floor(sweepX) - x0 - CH) % W + W) % W;
        g.strokeStyle = rgba(pm.spot, Math.max(.16, 1 - behind / W)); g.beginPath(); let pen = false;
        for (let x = x0; x <= Math.min(W - 1, x0 + CH); x++) { const v = ecgCol[x]; if (Number.isNaN(v)) { pen = false; continue; } const y = mid - v * amp; if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y); }
        g.stroke();
      }
      const hx = Math.floor(sweepX) % W, hv = ecgCol[(hx - 1 + W) % W];
      if (!Number.isNaN(hv)) { g.fillStyle = rgba(pm.ink); g.beginPath(); g.arc(hx, mid - hv * amp, 4, 0, 7); g.fill(); }
    }

    // the heart, drawn like the one on the cover: dots on a heart curve, joined by arcs. It beats only while the run plays
    const curve = t => [16 * Math.pow(Math.sin(t), 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 - .08];
    const RIM = 20, hNodes = Array.from({ length: RIM }, (_, k) => curve((k + .5) / RIM * Math.PI * 2)).concat([[-.5, -.42], [.47, -.45], [-.16, -.2], [.3, -.05], [-.42, .06], [.02, .2], [.56, .02], [-.1, .52]]);
    const hArcs = [];   // [from, to, bend, dotted]
    for (let q = RIM; q < hNodes.length; q++) hNodes.map((n, i) => [Math.hypot(n[0] - hNodes[q][0], n[1] - hNodes[q][1]), i]).filter(d => d[1] !== q).sort((m, n) => m[0] - n[0]).slice(0, 7)
      .forEach(([, i], n) => { if (i < RIM || i > q) hArcs.push([q, i, (n % 2 ? .13 : -.13), n > 4 ? 1 : 0]); });
    for (const [i, j] of [[2, 9], [17, 10], [4, 13], [15, 6], [1, 7], [18, 12]]) hArcs.push([i, j, .16, 1]);
    for (const [i, j] of [[1, 5], [18, 14], [3, 8], [16, 11], [0, 4], [19, 15], [5, 9], [14, 10]]) hArcs.push([i, j, i < 10 ? .2 : -.2, 0]);
    const hBits = Array.from({ length: 16 }, (_, i) => { const u = Math.sin(i * 91.7) * 43758.5, v = Math.sin(i * 37.3) * 24634.6; return [u - Math.floor(u), v - Math.floor(v)]; });
    const kick = x => x < 0 ? 0 : (1 - Math.exp(-x / .018)) * Math.exp(-x / .07);
    function drawHeart(now) {
      const { g, w, h } = fit(cHeart); g.clearRect(0, 0, w, h);
      const cx = w * .47, cy = h * .53, s = squeeze(), pulse = live() ? .17 * kick(now - rTime) / .62 + .08 * kick(now - rTime - .2 * s) / .62 : 0;
      const r = Math.min(w, h) * .41 * (1 + pulse), P = i => [cx + hNodes[i][0] * r, cy + hNodes[i][1] * r], hot = Math.min(1, pulse * 7);
      ripples = ripples.filter(t => now - t < 1.1);
      for (const [i, j, bend, dots] of hArcs) {
        const [x0, y0] = P(i), [x1, y1] = P(j), mx = (x0 + x1) / 2 - (y1 - y0) * bend, my = (y0 + y1) / 2 + (x1 - x0) * bend;
        g.setLineDash(dots ? [1.2, 2.6] : []); g.lineWidth = 1;
        for (const [c, al] of [[pm.ink, dots ? .7 : .85], [pm.spot, hot]]) if (al > .02) { g.strokeStyle = rgba(c, al); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke(); }
      }
      g.setLineDash([]); g.lineWidth = 1.5; g.beginPath();
      for (let k = 0; k <= 120; k++) { const [x, y] = curve(k / 120 * Math.PI * 2); g.lineTo(cx + x * r, cy + y * r); }
      for (const [c, al] of [[pm.ink, .9], [pm.spot, hot]]) if (al > .02) { g.strokeStyle = rgba(c, al); g.stroke(); }
      g.fillStyle = rgba(pm.spot);
      hNodes.forEach((_, i) => { const [x, y] = P(i); g.beginPath(); g.arc(x, y, (i < RIM ? 2.6 : 3.4) * (1 + pulse * 2.5), 0, 7); g.fill(); });
      // each beat throws a few square pixels off the upper right side, as on the cover
      for (const t of ripples) { const k = (now - t) / 1.1; if (k < 0) continue; g.fillStyle = rgba(pm.spot, 1 - k); hBits.forEach(([u, v]) => { const a = -1.45 + u * 1.5, d = r * (.92 + (.12 + .42 * v) * Math.sqrt(k)), z = 2 + 2 * v; g.fillRect(cx + Math.cos(a) * d - z / 2, cy - r * .1 + Math.sin(a) * d - z / 2, z, z); }); }
    }

    // the graph; what has not been revealed yet is already there, faint
    let view = null;
    const BUCKETS = 10, labelHub = (g, X, Y, shown, name) => {
      if (HUB >= shown) return;
      g.font = "14px " + mono(); g.lineJoin = "round";
      const x = X(HUB), y = Y(HUB), t = `[${bpm(HR[HUB])} bpm]`, dir = x < view.w - 160 ? 1 : -1, ex = x + dir * 95, ey = name === "map" ? y - 80 : name === "series" ? y - 30 : y - 14;
      g.strokeStyle = rgba(pm.ink); g.lineWidth = 1; g.beginPath(); g.moveTo(x + dir * 8, y - 4); g.lineTo(ex - dir * 6, ey); g.stroke();
      g.textAlign = dir > 0 ? "left" : "right"; g.textBaseline = "middle";
      g.strokeStyle = rgba(pm.bg); g.lineWidth = 5; g.strokeText(t, ex, ey); g.fillStyle = rgba(pm.ink); g.fillText(t, ex, ey); g.textBaseline = "alphabetic";
    };
    // a light copy of the map under the nodes in the Map layout; under the Network layout the contour lines, with a mark where the reading was taken
    let mapC = { key: "", p: null };
    const mapLayers = (w, h) => {
      const key = w + "x" + h + "r" + CUR; if (mapC.key === key) return mapC.p;
      const b = box("map", w, h), P = (x, y) => [b.cx + (x - MT.mx) * MT.s * b.sx, b.cy + (y - MT.my) * MT.s * b.sy], p = {};
      for (const k of ["sea", "beach", "marsh", "wood", "roads", "buildings", "coast"]) p[k] = new Path2D(mapD(P, k));
      p.at = i => P(...RUNS[CUR].xy[i]);
      p.thin = new Path2D(); p.thick = new Path2D();   // contour lines, one a metre, rounded through the midpoints
      for (const l of window.HEARTRELIEF.lines) {
        const c = l[0] % 5 ? p.thin : p.thick, q = i => P(l[i], l[i + 1]), n = l.length; c.moveTo(...q(1));
        for (let i = 3; i < n - 2; i += 2) { const [x, y] = q(i), [u, v] = q(i + 2); c.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2); }
        c.lineTo(...q(n - 2));
      }
      mapC = { key, p }; return p;
    };
    function drawNet(now, shown) {
      const { g, w, h } = fit(cNet);
      const e = ease(clamp((now - morphT0) / MORPH, 0, 1)), a = box(fromN, w, h), b = box(toN, w, h);
      view = { w, h, cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, sx: a.sx + (b.sx - a.sx) * e, sy: a.sy + (b.sy - a.sy) * e };
      for (let i = 0; i < 2 * N; i++) cur[i] = from[i] + (to[i] - from[i]) * e;
      const X = i => view.cx + cur[2 * i] * view.sx, Y = i => view.cy + cur[2 * i + 1] * view.sy;
      g.clearRect(0, 0, w, h);
      const mapA = toN === "map" ? e : fromN === "map" ? 1 - e : 0;
      if (mapA > .01) {
        const p = mapLayers(w, h), ink = a => rgba(pm.ink, a * mapA);
        g.fillStyle = ink(.08); g.fill(p.sea); g.fillStyle = ink(.2); g.fill(p.beach); g.fillStyle = ink(.13); g.fill(p.wood); g.fillStyle = ink(.09); g.fill(p.marsh);
        g.strokeStyle = ink(.26); g.lineWidth = .7; g.stroke(p.roads); g.fillStyle = ink(.34); g.fill(p.buildings); g.strokeStyle = ink(.7); g.lineWidth = 1.1; g.stroke(p.coast);
        g.fillStyle = ink(.95); g.font = "13px " + mono(); g.textAlign = "left"; g.fillText(CREDIT, 0, h - 8);
      }
      const act = hover >= 0 ? hover : pin, series = toN === "series";
      const netA = toN === "net" ? e : fromN === "net" ? 1 - e : 0;
      if (netA > .01) {
        const p = mapLayers(w, h), ink = a => rgba(pm.ink, a * netA);
        g.strokeStyle = ink(.3); g.lineWidth = .8; g.stroke(p.thin); g.strokeStyle = ink(.5); g.lineWidth = 1.7; g.stroke(p.thick);
        g.font = "13px " + mono(); g.textAlign = "left"; g.lineJoin = "round"; g.strokeStyle = rgba(pm.bg, netA); g.lineWidth = 5; g.strokeText("Relief: IGN, EMODnet", 0, h - 8); g.fillStyle = ink(.8); g.fillText("Relief: IGN, EMODnet", 0, h - 8);
      }
      if (series) {
        g.fillStyle = rgba(pm.ink2); g.font = "13px " + mono(); g.textAlign = "left";
        g.fillText(`[${bpm(HMAX)} bpm]`, 0, view.cy - view.sy - 14); g.fillText(`[axis starts at ${bpm(HMIN)} bpm]`, 0, view.cy + view.sy + 22);
        g.strokeStyle = rgba(pm.ink, .6); g.lineWidth = 1; g.beginPath(); g.moveTo(view.cx - view.sx, view.cy + view.sy + 6); g.lineTo(view.cx + view.sx, view.cy + view.sy + 6); g.stroke();
        g.textAlign = "center"; const last = Math.floor(TOTAL / 300) * 5; for (let mi = 0; mi <= last; mi += 5) { const x = view.cx + (mi * 60 / TOTAL * 2 - 1) * view.sx; g.fillText(mi === last ? mi + " min" : String(mi), x, h - 8); }
      }
      const nE = edgeUpTo[shown], paths = Array.from({ length: BUCKETS }, () => new Path2D()), fresh = [], future = new Path2D();
      for (let k = 0; k < E.length; k++) {
        const [p, q] = E[k];
        if (k >= nE) { future.moveTo(X(p), Y(p)); future.lineTo(X(q), Y(q)); continue; }
        if (now - appear[q] < .9) { fresh.push(k); continue; }
        const u = colorMode === "hr" ? (Math.min(HR[p], HR[q]) - HMIN) / (HMAX - HMIN) : D.comm[q] / (NC - 1);
        const pt = paths[Math.min(BUCKETS - 1, Math.floor(u * BUCKETS))]; pt.moveTo(X(p), Y(p)); pt.lineTo(X(q), Y(q));
      }
      if (shown < N) { g.lineWidth = .7; g.strokeStyle = rgba(pm.ink, .07); g.stroke(future); }
      g.lineWidth = series ? .8 : .9;
      for (let k = 0; k < BUCKETS; k++) { g.strokeStyle = rgba(ramp((k + .5) / BUCKETS), act >= 0 ? .07 : .28); g.stroke(paths[k]); }
      for (const k of fresh) { const [p, q] = E[k], f = (now - appear[q]) / .9; g.strokeStyle = rgba(pm.spot, 1 - f); g.lineWidth = 2 - f; g.beginPath(); g.moveTo(X(p), Y(p)); g.lineTo(X(q), Y(q)); g.stroke(); }
      if (act >= 0 && act < shown) { g.strokeStyle = rgba(pm.ink, .85); g.lineWidth = 1.2; g.beginPath(); for (const j of adj[act]) if (j < shown) { g.moveTo(X(act), Y(act)); g.lineTo(X(j), Y(j)); } g.stroke(); }
      const mapM = toN === "map", endI = i => mapM && (i < LO || i > N - 1 - LO), glow = live() ? Math.max(0, 1 - (now - rTime) / .45) : 0, newest = shown - 1, ego = new Set(newest >= 0 ? adj[newest].filter(j => j < shown) : []);
      for (let i = 0; i < N; i++) {
        let r = 2 + Math.sqrt(deg[i]) * .55;
        if (i >= shown) { g.fillStyle = rgba(pm.ink, .12); g.beginPath(); g.arc(X(i), Y(i), r, 0, 7); g.fill(); continue; }
        const age = now - appear[i];
        if (age < .5 && !endI(i)) r *= 1 + 1.6 * (1 - age / .5);
        if ((i === newest || ego.has(i)) && playing && shown < N && !endI(i)) r *= 1 + glow * (i === newest ? 1.2 : .45);
        g.fillStyle = rgba(ramp(nodeU(i)), act >= 0 ? (i === act || adj[act].includes(i) ? 1 : .3) : .95);
        g.beginPath(); g.arc(X(i), Y(i), r, 0, 7); g.fill();
      }
      if (newest >= 0 && shown < N && !endI(newest)) { g.strokeStyle = rgba(pm.ink, .5 + glow * .5); g.lineWidth = 1.5; g.beginPath(); g.arc(X(newest), Y(newest), 8 + glow * 8, 0, 7); g.stroke(); }
      if (act >= 0 && act < shown && !endI(act)) { g.strokeStyle = rgba(pm.ink); g.lineWidth = 2; g.beginPath(); g.arc(X(act), Y(act), 9, 0, 7); g.stroke(); }
      if (netA > .5) {   // where on the coast the reading on screen (or the one under the pointer) was taken
        const i = act >= 0 && act < shown ? act : newest;
        if (i >= LO && i <= N - 1 - LO) {
          const [x, y] = mapLayers(w, h).at(i), left = x > w - 90;
          g.fillStyle = rgba(pm.spot, netA); g.fillRect(x - 6, y - 6, 12, 12); g.strokeStyle = rgba(pm.bg, netA); g.lineWidth = 2; g.strokeRect(x - 6, y - 6, 12, 12);
          g.font = "14px " + mono(); g.textAlign = left ? "right" : "left"; g.lineJoin = "round"; g.lineWidth = 5; const tx = x + (left ? -13 : 13), ty = y + 24;
          g.strokeText("[here]", tx, ty); g.fillStyle = rgba(pm.ink, netA); g.fillText("[here]", tx, ty);
        }
      }
      labelHub(g, X, Y, shown, toN);
    }

    // the run as a strip, also the scrubber
    const SP = 14;
    function drawStrip(now, shown) {
      const { g, w, h } = fit(cStrip); g.clearRect(0, 0, w, h);
      const pt = 20, pb = 26, X = i => SP + S[i] / TOTAL * (w - 2 * SP), Y = i => pt + (1 - (HR[i] - HMIN) / (HMAX - HMIN)) * (h - pt - pb);
      const bw = Math.max(1, (w - 2 * SP) / N * .86);
      for (let i = 0; i < N; i++) { g.fillStyle = i < shown ? rgba(ramp(nodeU(i)), .95) : rgba(pm.ink, .16); g.fillRect(X(i) - bw / 2, Y(i), bw, h - pb - Y(i)); }
      const c = hover >= 0 && hover < shown ? hover : shown - 1;
      if (c >= 0) {
        g.strokeStyle = rgba(pm.ink, .6); g.lineWidth = 1; g.beginPath(); for (const j of adj[c]) if (j < shown) { g.moveTo(X(c), Y(c)); g.lineTo(X(j), Y(j)); } g.stroke();
        g.fillStyle = rgba(pm.ink); g.fillRect(X(c) - .75, pt - 8, 1.5, h - pb - pt + 8); g.beginPath(); g.arc(X(c), Y(c), 4, 0, 7); g.fill();
      }
      g.fillStyle = rgba(pm.ink2); g.font = "13px " + mono(); g.textAlign = "center";
      const last = Math.floor(TOTAL / 300) * 5; for (let mi = 0; mi <= last; mi += 5) g.fillText(mi === last ? mi + " min" : String(mi), SP + mi * 60 / TOTAL * (w - 2 * SP), h - 7);
      g.textAlign = "left"; g.fillText(`[bars start at ${bpm(HMIN)} bpm]`, SP, 13);
    }

    let lastKey = "";
    function readouts(shown) {
      const i = Math.max(0, shown - 1), act = hover >= 0 ? hover : pin, key = shown + "|" + act;
      if (key === lastKey) return; lastKey = key;
      gb("mon-bpm").textContent = bpm(HR[i]);
      gb("mon-clock").textContent = `minute ${fmt(S[i])} of ${fmt(TOTAL)}`;
      gb("mon-links").textContent = `${nf(edgeUpTo[shown])} lines of sight, ${shown} ${shown === 1 ? "reading" : "readings"}`;
      gb("mon-info").textContent = act >= 0 && act < shown ? `Reading at ${fmt(S[act])}, ${bpm(HR[act])} bpm: sees ${adj[act].filter(j => j < shown).length} other readings, community ${D.comm[act] + 1}.` : "Hover or tap a reading to see what it sees.";
      cStrip.setAttribute("aria-valuenow", shown); cStrip.setAttribute("aria-valuetext", `reading ${shown} of ${N}, ${bpm(HR[i])} bpm at ${fmt(S[i])}`);
    }

    // one frame; the loop keeps going only while something moves (playing, a morph, a flash, a ripple)
    function frame() {
      raf = 0; if (!onscreen) return;
      const now = performance.now() / 1000, dt = Math.min(.1, now - prev); prev = now;
      if (playing) { cursor += dt * speed * N / DURATION; if (cursor >= N) { cursor = N; playing = false; setPlay(); } }
      const shown = clamp(Math.floor(cursor), 1, N);
      for (let i = lastShown; i < shown; i++) { appear[i] = now; lastAppearT = now; }
      if (shown < lastShown) for (let i = shown; i < lastShown; i++) appear[i] = -1e9;
      lastShown = shown;
      if (live() && now >= nextBeat) beat(now);
      drawEcg(now, dt); drawHeart(now); drawNet(now, shown); drawStrip(now, shown); readouts(shown);
      const moving = playing || now - morphT0 < MORPH + .05 || now - lastAppearT < 1 || ripples.length;
      if (moving) raf = requestAnimationFrame(frame);
    }
    const wake = () => { if (!raf && onscreen) { prev = performance.now() / 1000; raf = requestAnimationFrame(frame); } };

    function setPlay() { const b = gb("mon-play"); b.textContent = playing ? "Pause" : cursor >= N ? "Replay the run" : "Play"; }
    gb("mon-play").onclick = () => { touched = true; if (cursor >= N) cursor = 1; playing = !playing; if (playing) { nextBeat = 0; ripples = []; } setPlay(); wake(); };
    $$("#mon [data-speed]").forEach(b => b.onclick = () => { touched = true; speed = +b.dataset.speed; $$("#mon [data-speed]").forEach(x => x.setAttribute("aria-pressed", x === b)); });
    const okI2 = i => i >= LO && i <= N - 1 - LO;
    function setLayout(name) {
      if (name === layout) return;
      const now = performance.now() / 1000;
      if (name === "map") { if (!okI2(pin)) pin = -1; hover = -1; }
      from = cur.slice(); to = L[name]; fromN = toN; toN = name; morphT0 = reduce ? -1e9 : now; layout = name;
      $$("#mon [data-layout]").forEach(x => x.setAttribute("aria-pressed", x.dataset.layout === name)); wake();
    }
    $$("#mon [data-layout]").forEach(b => b.onclick = () => { touched = true; setLayout(b.dataset.layout); });
    $$("#mon [data-color]").forEach(b => b.onclick = () => {
      touched = true; colorMode = b.dataset.color; $$("#mon [data-color]").forEach(x => x.setAttribute("aria-pressed", x === b));
      legend(); wake();
    });
    gb("mon-sound").onclick = e => {
      touched = true; soundOn = !soundOn;
      if (soundOn && !actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (err) { soundOn = false; } }
      if (actx && actx.state === "suspended") actx.resume();
      e.currentTarget.textContent = soundOn ? "Sound on" : "Sound off"; e.currentTarget.setAttribute("aria-pressed", soundOn);
    };

    const LO = 12, okI = i => toN !== "map" || (i >= LO && i <= N - 1 - LO);
    const pick = ev => {
      if (!view) return -1;
      const r = cNet.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top, shown = clamp(Math.floor(cursor), 1, N);
      let best = -1, bd = 18 * 18;
      for (let i = 0; i < shown; i++) { if (!okI(i)) continue; const dx = view.cx + cur[2 * i] * view.sx - mx, dy = view.cy + cur[2 * i + 1] * view.sy - my, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
      return best;
    };
    cNet.addEventListener("pointermove", ev => { if (ev.pointerType === "mouse") { hover = pick(ev); wake(); } });
    cNet.addEventListener("pointerleave", () => { hover = -1; wake(); });
    cNet.addEventListener("pointerdown", ev => { const b = pick(ev); pin = b === pin ? -1 : b; hover = ev.pointerType === "mouse" ? b : -1; wake(); });
    cNet.addEventListener("keydown", e => {
      const shown = clamp(Math.floor(cursor), 1, N);
      const lo = toN === "map" ? LO : 0, hi = toN === "map" ? Math.min(shown - 1, N - 1 - LO) : shown - 1;
      if (e.key === "ArrowRight") pin = hi < lo ? -1 : clamp((pin < 0 ? lo - 1 : pin) + 1, lo, hi); else if (e.key === "ArrowLeft") pin = hi < lo ? -1 : clamp((pin < 0 ? hi + 1 : pin) - 1, lo, hi); else if (e.key === "Escape") pin = -1; else return;
      e.preventDefault(); wake();
    });

    const scrub = ev => {
      const r = cStrip.getBoundingClientRect(), u = clamp((ev.clientX - r.left - SP) / (r.width - 2 * SP), 0, 1), t = u * TOTAL; let k = 0; while (k < N && S[k] <= t) k++;
      touched = true; cursor = Math.max(1, k); playing = false; setPlay(); wake();
    };
    cStrip.addEventListener("pointerdown", ev => { cStrip.setPointerCapture(ev.pointerId); scrub(ev); });
    cStrip.addEventListener("pointermove", ev => { if (ev.buttons) scrub(ev); });
    cStrip.addEventListener("keydown", e => {
      const step = { ArrowLeft: -5, ArrowRight: 5, PageDown: -50, PageUp: 50 }[e.key];
      if (step !== undefined) cursor = clamp(Math.floor(cursor) + step, 1, N); else if (e.key === "Home") cursor = 1; else if (e.key === "End") cursor = N; else return;
      touched = true; playing = false; setPlay(); e.preventDefault(); wake();
    });
    new ResizeObserver(() => wake()).observe(root);

    // draws only while on screen; the first time it comes into view the replay starts by itself
    let started = false;
    new IntersectionObserver(es => {
      onscreen = es[0].isIntersecting; if (onscreen) wake();
      if (onscreen && !started && es[0].intersectionRatio > .3) { started = true; if (!reduce) setTimeout(() => { if (!touched) { cursor = 1; lastShown = 1; playing = true; nextBeat = 0; setPlay(); wake(); } }, 900); }
    }, { threshold: [0, .3] }).observe(root);
    document.addEventListener("themechange", () => { pm = pal(cNet); lastKey = ""; wake(); });
    const legend = () => { $(".hb-lg0").textContent = colorMode === "hr" ? bpm(HMIN) : "first"; $(".hb-lg1").textContent = colorMode === "hr" ? bpm(HMAX) + " bpm" : "last community"; };
    function useRun(Gx) {
      ({ N, S, HR, TOTAL, HMIN, HMAX, NC, E, edgeUpTo, adj, deg, HUB, D, L } = Gx); MT = Gx.mapT;
      cur = new Float32Array(2 * N); cur.set(L[toN]); from = to = L[toN]; morphT0 = -1e9;
      appear = new Float64Array(N).fill(-1e9); hover = pin = -1; lastKey = ""; view = null; ecgW = 0;
      cursor = N; lastShown = N; cStrip.setAttribute("aria-valuemax", N); legend();
    }
    useRun(GS[CUR]);
    runListeners.push(k => { touched = true; useRun(GS[k]); cursor = reduce ? N : 1; lastShown = cursor; playing = !reduce; nextBeat = 0; ripples = []; setPlay(); wake(); });
    root.dataset.ready = "1";
    setPlay();
  })();
})();
