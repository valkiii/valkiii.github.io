// Precog's recogniser, ported from precog/features.py and precog/recognizer.py.
// Landmarks are arrays of 21 [x, y, z] with x in [0, aspect], y in [0, 1], as Precog records them.
(function (root) {
  "use strict";
  const PALM = [0, 5, 9, 13, 17];
  const N_RESAMPLE = 16;
  const FINGERS = { index: [5, 6, 8], middle: [9, 10, 12], ring: [13, 14, 16], pinky: [17, 18, 20] };
  const SETTINGS = { cooldown: 0.8, pose_hold: 0.45, motion_traj_weight: 0.35 };

  const hypot2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const handScale = lm => hypot2(lm[9], lm[0]) + 1e-6;
  function palmCenter(lm) {
    let x = 0, y = 0;
    for (const i of PALM) { x += lm[i][0]; y += lm[i][1]; }
    return [x / PALM.length, y / PALM.length];
  }
  function poseVec(lm) {
    const s = handScale(lm), w = lm[0];
    return lm.map(p => [(p[0] - w[0]) / s, (p[1] - w[1]) / s]);
  }
  function poseDist(a, b) {
    let d = 0;
    for (let i = 0; i < a.length; i++) d += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]);
    return d / a.length;
  }
  function extended(lm, finger) {
    const [, pip, tip] = FINGERS[finger], w = lm[0];
    return hypot2(lm[tip], w) > 1.25 * hypot2(lm[pip], w);
  }
  const d3 = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (0.5 * (a[2] - b[2])) ** 2);
  const pinchRatio = (lm, tip = 8) => d3(lm[4], lm[tip]) / (d3(lm[9], lm[0]) + 1e-6);

  function windowPair(frames, window) {
    const [t1, lm1] = frames[frames.length - 1];
    let t0 = t1, lm0 = lm1;
    for (let k = frames.length - 1; k >= 0; k--) { [t0, lm0] = frames[k]; if (t1 - t0 >= window) break; }
    return [t0, lm0, t1, lm1];
  }
  function palmSpeed(frames, window = 0.15) {
    if (frames.length < 2) return 0;
    const [t0, lm0, t1, lm1] = windowPair(frames, window);
    if (t1 - t0 <= 1e-3) return 0;
    return hypot2(palmCenter(lm1), palmCenter(lm0)) / handScale(lm1) / (t1 - t0);
  }
  const isPair = lm => Array.isArray(lm[0][0]);
  const splitPair = frames => [frames.map(([t, lm]) => [t, lm[0]]), frames.map(([t, lm]) => [t, lm[1]])];
  function pathLength(frames) {
    if (frames.length < 2) return 0;
    const c = frames.map(([, lm]) => palmCenter(lm));
    const s = median(frames.map(([, lm]) => handScale(lm)));
    let L = 0;
    for (let i = 1; i < c.length; i++) L += hypot2(c[i], c[i - 1]);
    return L / s;
  }
  function motionAmount(frames) {
    if (frames.length < 2) return 0;
    if (isPair(frames[0][1])) {
      const [a, b] = splitPair(frames);
      const gap = a.map(([, x], i) => hypot2(palmCenter(b[i][1]), palmCenter(x)) / handScale(x));
      return Math.max(motionAmount(a), motionAmount(b), Math.max(...gap) - Math.min(...gap));
    }
    const p0 = poseVec(frames[0][1]);
    let shape = 0;
    for (const [, lm] of frames) shape = Math.max(shape, poseDist(poseVec(lm), p0));
    return Math.max(pathLength(frames), 2 * shape);
  }
  function median(v) {
    const s = v.slice().sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  // linear interpolation of a list of flat vectors onto `grid`
  function resample(u, grid, rows) {
    return grid.map(g => {
      let k = 0;
      while (k < u.length - 2 && u[k + 1] < g) k++;
      const span = u[k + 1] - u[k], f = span > 0 ? Math.min(1, Math.max(0, (g - u[k]) / span)) : 0;
      const a = rows[k], b = rows[Math.min(k + 1, rows.length - 1)];
      return a.map((v, j) => v + (b[j] - v) * f);
    });
  }
  // movement -> n steps of (hand shape, trajectory); see features.seq_features
  function seqFeatures(frames, n = N_RESAMPLE) {
    const ts = frames.map(f => f[0]);
    const span = Math.max(ts[ts.length - 1] - ts[0], 1e-6);
    const u = ts.map(t => (t - ts[0]) / span);
    const grid = Array.from({ length: n }, (_, i) => i / (n - 1));
    let poses, traj;
    if (!isPair(frames[0][1])) {
      const scale = median(frames.map(([, lm]) => handScale(lm)));
      const c0 = palmCenter(frames[0][1]);
      traj = frames.map(([, lm]) => { const c = palmCenter(lm); return [(c[0] - c0[0]) / scale, (c[1] - c0[1]) / scale]; });
      poses = frames.map(([, lm]) => poseVec(lm).flat());
    } else {
      const scale = median(frames.map(([, [a, b]]) => (handScale(a) + handScale(b)) / 2));
      const mids = frames.map(([, [a, b]]) => { const ca = palmCenter(a), cb = palmCenter(b); return [ca, cb, [(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2]]; });
      const m0 = mids[0][2];
      traj = mids.map(([ca, cb, m]) => [(cb[0] - ca[0]) / scale, (cb[1] - ca[1]) / scale, (m[0] - m0[0]) / scale, (m[1] - m0[1]) / scale]);
      poses = frames.map(([, [a, b]]) => poseVec(a).concat(poseVec(b)).flat());
    }
    return { poses: resample(u, grid, poses), traj: resample(u, grid, traj) };
  }
  function costMatrix(A, B, tw) {
    const n = A.poses.length, m = B.poses.length, C = [];
    for (let i = 0; i < n; i++) {
      const row = new Float64Array(m), pa = A.poses[i], ta = A.traj[i];
      for (let j = 0; j < m; j++) {
        const pb = B.poses[j], tb = B.traj[j];
        let pc = 0;
        for (let k = 0; k < pa.length; k += 2) pc += Math.hypot(pa[k] - pb[k], pa[k + 1] - pb[k + 1]);
        pc /= pa.length / 2;
        let tc = 0;
        for (let k = 0; k < ta.length; k++) tc += (ta[k] - tb[k]) ** 2;
        row[j] = pc + tw * Math.sqrt(tc);
      }
      C.push(row);
    }
    return C;
  }
  // banded DTW; returns {dist, path} (path only when asked)
  function dtw(C, withPath = false) {
    const n = C.length, m = C[0].length, band = Math.max(2, n >> 2);
    const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
    D[0][0] = 0;
    for (let i = 1; i <= n; i++)
      for (let j = Math.max(1, i - band); j <= Math.min(m, i + band); j++)
        D[i][j] = C[i - 1][j - 1] + Math.min(D[i - 1][j - 1], D[i - 1][j], D[i][j - 1]);
    const out = { dist: D[n][m] / n };
    if (withPath) {
      const path = [];
      let i = n, j = m;
      while (i > 0 && j > 0) {
        path.push([i - 1, j - 1]);
        const a = D[i - 1][j - 1], b = D[i - 1][j], c = D[i][j - 1];
        if (a <= b && a <= c) { i--; j--; } else if (b <= c) i--; else j--;
      }
      out.path = path.reverse();
    }
    return out;
  }
  const seqDist = (a, b, tw) => dtw(costMatrix(a, b, tw)).dist;

  // a recorded gesture ready for matching (recognizer.Compiled)
  function compile(g, tw = SETTINGS.motion_traj_weight) {
    const samples = g.samples.map(s => s.t.map((t, i) => [t, s.lm[i]])).filter(s => s.length >= 2);
    let templates, dist, slack, def, lo, hi, k, c;
    if (g.kind === "pose") {
      templates = samples.map(s => {
        const vs = s.map(([, lm]) => poseVec(lm));
        return vs[0].map((_, i) => [vs.reduce((a, v) => a + v[i][0], 0) / vs.length, vs.reduce((a, v) => a + v[i][1], 0) / vs.length]);
      });
      dist = poseDist; [slack, def, lo, hi, k, c] = [0.25, 0.30, 0.18, 0.45, 1.6, 0.10];
    } else {
      templates = samples.map(s => seqFeatures(s));
      dist = (a, b) => seqDist(a, b, tw); [slack, def, lo, hi, k, c] = [0.5, 0.9, 0.35, 1.2, 1.4, 0.15];
    }
    const loo = templates.length < 2 ? null : templates.map((a, i) => Math.min(...templates.map((b, j) => j === i ? Infinity : dist(a, b))));
    let keep = templates.map((_, i) => i);
    if (loo) {
      const med = median(loo);
      const good = keep.filter(i => loo[i] <= Math.max(3 * med, med + slack));
      if (good.length >= 2) keep = good;
    }
    const spread = loo ? Math.max(...keep.map(i => loo[i])) : null;
    const base = spread === null ? def : Math.min(hi, Math.max(lo, spread * k + c));
    const cg = {
      g, name: g.name, kind: g.kind, action: g.action, loo, keep, spread,
      dropped: templates.length - keep.length, threshold: base * (g.sensitivity || 1),
      templates: keep.map(i => templates[i]), formula: { k, c, lo, hi },
    };
    if (g.kind !== "pose") {
      cg.durations = keep.map(i => samples[i][samples[i].length - 1][0] - samples[i][0][0]);
      cg.paths = keep.map(i => motionAmount(samples[i]));
    }
    return cg;
  }

  class Recognizer {
    constructor(gestures, settings = SETTINGS) {
      this.s = settings; this.tw = settings.motion_traj_weight;
      this.gestures = gestures.filter(g => g.samples.length).map(g => compile(g, this.tw));
      this.buffers = {}; this.pair = []; this.pairSeen = -9; this.lastSeen = {};
      this.hasPair = this.gestures.some(g => g.kind === "motion2");
      this.hold = {}; this.latched = new Set(); this.cooldownUntil = 0; this.scores = {}; this.frame = 0;
    }
    update(t, hands) {
      this.frame++;
      for (const h of hands) {
        if (t - (this.lastSeen[h.label] || 0) > 0.35) this.buffers[h.label] = [];
        const buf = (this.buffers[h.label] ||= []);
        buf.push([t, h.lm]);
        while (buf.length && t - buf[0][0] > 3.5) buf.shift();
        this.lastSeen[h.label] = t;
      }
      if (hands.length >= 2) {
        const [a, b] = hands.slice(0, 2).sort((x, y) => palmCenter(x.lm)[0] - palmCenter(y.lm)[0]);
        if (t - this.pairSeen > 0.35) this.pair = [];
        this.pair.push([t, [a.lm, b.lm]]);
        while (this.pair.length && t - this.pair[0][0] > 3.5) this.pair.shift();
        this.pairSeen = t;
      }
      const twoHanded = this.hasPair && t - this.pairSeen < 0.5;
      if (t < this.cooldownUntil) return null;
      const present = Object.fromEntries(hands.map(h => [h.label, h]));
      let best = null;
      const scores = {};
      for (const cg of this.gestures) {
        let labels;
        if (cg.kind === "motion2") labels = t - this.pairSeen < 0.1 ? ["both"] : [];
        else if (cg.kind === "motion" && twoHanded) labels = [];
        else labels = cg.g.hand === "any" ? Object.keys(present) : (present[cg.g.hand] ? [cg.g.hand] : []);
        for (const label of labels) {
          let d;
          if (cg.kind === "pose") d = this._pose(cg, label, present[label], t);
          else {
            if (this.frame % 2) continue; // DTW every other frame is plenty
            d = this._motion(cg, label === "both" ? this.pair : (this.buffers[label] || []), t);
          }
          if (d == null) continue;
          if (!scores[cg.name] || d < scores[cg.name][0]) scores[cg.name] = [d, cg.threshold];
          if (d < cg.threshold && (cg.kind !== "pose" || this._held(cg, label, t))) {
            const r = d / cg.threshold;
            if (!best || r < best[0]) best = [r, cg, label];
          }
        }
      }
      Object.assign(this.scores, scores);
      if (this.frame % 2 === 0) for (const k of Object.keys(this.scores)) if (!scores[k]) delete this.scores[k];
      if (!best) return null;
      const [, cg, label] = best;
      this.cooldownUntil = t + this.s.cooldown;
      if (cg.kind === "pose") this.latched.add(cg.name + "|" + label);
      else if (label === "both") { this.pair = []; this.buffers = {}; }
      else this.buffers[label] = [];
      this.hold = {};
      return { gesture: cg, label };
    }
    _pose(cg, label, hand, t) {
      const pv = poseVec(hand.lm);
      const d = Math.min(...cg.templates.map(tpl => poseDist(pv, tpl)));
      const key = cg.name + "|" + label;
      const still = palmSpeed((this.buffers[label] || []).slice(-8)) < 1.2;
      if (d < cg.threshold && still) { if (!(key in this.hold)) this.hold[key] = t; } else delete this.hold[key];
      if (d > cg.threshold * 1.25) this.latched.delete(key);
      return d;
    }
    _held(cg, label, t) {
      const key = cg.name + "|" + label;
      return !this.latched.has(key) && key in this.hold && t - this.hold[key] >= this.s.pose_hold;
    }
    _motion(cg, buf, t) {
      if (buf.length < 6) return null;
      let best = null;
      cg.templates.forEach((tpl, i) => {
        for (const k of [0.7, 1.0, 1.4]) {
          const win = buf.filter(f => f[0] >= t - cg.durations[i] * k);
          if (win.length < 5 || motionAmount(win) < 0.5 * cg.paths[i]) continue;
          const d = seqDist(seqFeatures(win), tpl, this.tw);
          if (best === null || d < best) best = d;
        }
      });
      return best;
    }
  }

  // ten spread fingers on both hands, held still -> standby (precog/standby.py)
  function spreadWide(lm, gap = 0.46, thumb = 0.85) {
    const s = handScale(lm);
    if (!["index", "middle", "ring", "pinky"].every(f => extended(lm, f))) return false;
    const gaps = [[8, 12], [12, 16], [16, 20]].map(([a, b]) => hypot2(lm[a], lm[b]) / s);
    return gaps.reduce((a, b) => a + b) / 3 >= gap && hypot2(lm[4], lm[5]) / s >= thumb;
  }
  class TenFingers {
    constructor(hold = 0.8) { this.hold = hold; this.since = null; this.latched = false; this.progress = 0; }
    update(t, hands) {
      const ok = hands.length === 2 && hands.every(h => spreadWide(h.lm));
      if (!ok) { this.since = null; this.progress = 0; this.latched = false; return false; }
      if (this.latched) { this.progress = 0; return false; }
      this.since ??= t;
      this.progress = Math.min(1, (t - this.since) / this.hold);
      if (this.progress >= 1) { this.latched = true; this.progress = 0; return true; }
      return false;
    }
  }

  root.Precog = { PALM, N_RESAMPLE, SETTINGS, handScale, palmCenter, poseVec, poseDist, pinchRatio, extended, spreadWide,
    seqFeatures, costMatrix, dtw, seqDist, motionAmount, compile, Recognizer, TenFingers, median };
})(typeof window !== "undefined" ? window : globalThis);


/* ======================================================================================================
   Precog article. Everything below draws from my own recordings (takes.json) and runs the recogniser
   above, which is Precog's matcher written out in JavaScript. No camera is used.
   ====================================================================================================== */
(() => {
  "use strict";
  const Pc = window.Precog;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const root = $(".cv[data-takes]");
  if (!root || !Pc) return;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const f2 = v => v.toFixed(2);

  // ---------- stages: one canvas each, redrawn on resize, theme change and (when it animates) every frame ----------
  const css = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const colours = el => ({ ink: css(el, "--ink"), ink2: css(el, "--ink-2"), bg: css(el, "--bg"), spot: css(el, "--spot"), line: css(el, "--line-2"), pcw: css(el, "--pc-white") || "#ece6da", mono: css(el, "--mono") || "monospace", disp: css(el, "--display") || "sans-serif" });
  const stages = [];
  let raf = 0, last = 0;
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    let any = false;
    for (const s of stages) if (s.vis && s.tick && (!still.matches || s.go)) { s.tick(dt); s.render(); any = true; }
    if (any) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  function stage(cv, o) {
    const s = Object.assign({ cv, g: cv.getContext("2d"), w: 0, h: 0, vis: false, dpr: 1 }, o);
    s.render = () => {
      if (!s.w || !s.draw) return;
      s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); s.g.clearRect(0, 0, s.w, s.h);
      s.draw(s.g, s.w, s.h, s.c);
    };
    s.fit = () => {
      const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
      s.dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r.width * s.dpr); cv.height = Math.round(r.height * s.dpr);
      s.w = r.width; s.h = r.height; s.c = colours(cv); if (s.layout) s.layout(s.w, s.h); s.render();
    };
    new ResizeObserver(s.fit).observe(cv);
    new IntersectionObserver(e => { s.vis = e[0].isIntersecting; if (s.vis) { s.onshow && s.onshow(); kick(); } }, { rootMargin: "120px" }).observe(cv);
    stages.push(s); return s;
  }
  document.addEventListener("themechange", () => stages.forEach(s => { if (s.w) { s.c = colours(s.cv); s.render(); } }));
  const pointerXY = (ev, cv) => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  const mark = (g, c, x, y, text, dx, dy, align) => {   // a bracketed label whose leader ends on empty paper next to the thing
    g.font = `400 13px ${c.mono}`; g.textAlign = align || "left"; g.fillStyle = c.ink; g.fillText(text, x + dx, y + dy);
  };

  // ---------- the hand as an x-ray dot figure, from the 21 landmarks ----------
  const FING = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  const HALF = [[.125, .11, .095, .07], [.17, .15, .13, .095]];   // half widths in hand sizes along a finger / the thumb
  const SEGS = [];
  FING.forEach((f, i) => { const w = HALF[i ? 0 : 1]; for (let k = 0; k < 3; k++) SEGS.push([f[k], f[k + 1], w[k], w[k + 1]]); });
  SEGS.push([0, 1, .2, .17]);
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const BINS = [.3, .5, .72, 1];
  // dots are fixed in the frame of the hand (along a bone, across it), so they move with the landmarks
  function makeDots(ref, spx, cell, seed) {
    const r = rng(seed), bins = BINS.map(() => []), hs = Pc.handScale(ref), put = (d, a) => bins[clamp(Math.floor(a * 4), 0, 3)].push(d);
    const gauss = () => (r() + r() + r() - 1.5) / 1.35;
    SEGS.forEach(([a, b, w0, w1]) => {
      const L = Math.hypot(ref[a][0] - ref[b][0], ref[a][1] - ref[b][1]) / hs, n = Math.round(L * (w0 + w1) * spx * spx / (cell * cell) * .95);
      for (let i = 0; i < n; i++) { const v = gauss(); put([0, a, b, r(), v, w0, w1], 1 - .6 * Math.abs(v) - .12 * r()); }
    });
    const poly = [0, 5, 9, 13, 17], pn = Math.round(.5 * spx * spx / (cell * cell));
    for (let i = 0; i < pn; i++) {
      const k = Math.floor(r() * 5), s1 = Math.sqrt(r()), s2 = r();
      const e = r(); put([1, poly[k], poly[(k + 1) % 5], 1 - s1, s1 * (1 - s2), s1 * s2], .35 + .5 * e);
    }
    [[3, 4], [7, 8], [11, 12], [15, 16], [19, 20]].forEach(([dip, tip]) => {
      for (let i = 0; i < 40; i++) { const d = -Math.log(1 - r()) * .22; put([2, dip, tip, d, gauss() * .06 * (.6 + d * 4)], Math.max(.1, .62 - d * 1.9)); }
    });
    return bins;
  }
  // px(i) -> [x, y] of landmark i on the canvas; hs: hand size in px
  function drawDots(g, bins, P, hs, color, size, alpha = 1, sink = null) {   // sink: collects the dot centres, for placing labels clear of them
    g.fillStyle = color;
    bins.forEach((list, bi) => {
      g.globalAlpha = BINS[bi] * alpha;
      for (const d of list) {
        let x, y;
        if (d[0] === 0) {
          const A = P[d[1]], B = P[d[2]], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, w = (d[5] + (d[6] - d[5]) * d[3]) * hs * d[4];
          x = A[0] + dx * d[3] - dy / L * w; y = A[1] + dy * d[3] + dx / L * w;
        } else if (d[0] === 1) {
          const A = P[d[1]], B = P[d[2]], C = P[0]; const m = [(P[0][0] + P[5][0] + P[9][0] + P[13][0] + P[17][0]) / 5, (P[0][1] + P[5][1] + P[9][1] + P[13][1] + P[17][1]) / 5];
          const px = m[0] * d[3] + A[0] * d[4] + B[0] * d[5], py = m[1] * d[3] + A[1] * d[4] + B[1] * d[5];
          x = m[0] + (px - m[0]) * 1.12; y = m[1] + (py - m[1]) * 1.12; void C;
        } else {
          const A = P[d[1]], B = P[d[2]], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, w = d[4] * hs;
          x = B[0] + dx / L * d[3] * hs - dy / L * w; y = B[1] + dy / L * d[3] * hs + dx / L * w;
        }
        g.fillRect(x - size / 2, y - size / 2, size, size); if (sink) sink.push(x, y);
      }
    });
    g.globalAlpha = 1;
  }
  const squares = (g, P, color, s) => { g.fillStyle = color; for (const p of P) g.fillRect(p[0] - s / 2, p[1] - s / 2, s, s); };
  const lerpLm = (a, b, u) => a.map((p, i) => [p[0] + (b[i][0] - p[0]) * u, p[1] + (b[i][1] - p[1]) * u, p[2] + (b[i][2] - p[2]) * u]);
  const at = (s, tau) => {   // landmarks of a take at time tau
    const t = s.t; if (tau <= t[0]) return s.lm[0]; if (tau >= t[t.length - 1]) return s.lm[t.length - 1];
    let k = 0; while (t[k + 1] < tau) k++;
    return lerpLm(s.lm[k], s.lm[k + 1], (tau - t[k]) / (t[k + 1] - t[k]));
  };
  const isOpen = lm => ["index", "middle", "ring", "pinky"].every(f => Pc.extended(lm, f));
  const metrics = lm => { const s = Pc.handScale(lm), d = (a, b) => Math.hypot(lm[a][0] - lm[b][0], lm[a][1] - lm[b][1]) / s; return { gap: (d(8, 12) + d(12, 16) + d(16, 20)) / 3, thumb: d(4, 5) }; };
  const palmAt = lm => Pc.palmCenter(lm);

  let G = null;      // the five recorded gestures
  const byName = n => G.find(g => g.name === n);
  const ready = fetch(root.dataset.takes).then(r => r.json()).then(j => { G = j; }).catch(() => { G = null; });
  const when = fn => ready.then(() => G && fn());

  window.__precog = { Pc, stages };   // for the page tests
  // ---------- what it does: six takes of one swipe, replayed ----------
  when(() => {
    const cv = $("#pc-replay"), sw = byName("swipe left").samples, btns = $$("#pc-takes > button:not(#pc-play)"), scrub = $("#pc-scrub"), play = $("#pc-play"), info = $("#pc-replay-out");
    let k = 3, tau = 0, playing = !still.matches, hold = 0;
    const dur = i => sw[i].t[sw[i].t.length - 1];
    let box = null;
    { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; sw.forEach(s => s.lm.forEach(lm => lm.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }))); box = { x0, x1, y0, y1 }; }
    const palmY = Pc.median(sw.flatMap(s => s.lm.map(lm => palmAt(lm)[1])));
    const hsBase = Pc.median(sw.map(s => Pc.handScale(s.lm[0])));
    const travelled = i => Math.abs(palmAt(sw[i].lm[sw[i].lm.length - 1])[0] - palmAt(sw[i].lm[0])[0]) / Pc.handScale(sw[i].lm[0]);
    let bins = null;
    const label = () => { play.textContent = playing ? "Pause" : "Play"; };
    const set = (i, t) => {
      k = i; tau = t; btns.forEach((b, j) => b.setAttribute("aria-pressed", String(j === k))); scrub.max = 1000; scrub.value = Math.round(tau / dur(k) * 1000);
      scrub.setAttribute("aria-valuetext", `take ${k + 1}, ${f2(tau)} of ${f2(dur(k))} seconds`);
      info.textContent = `[take ${k + 1} of 6] [${f2(dur(k))} s, ${sw[k].t.length} frames] [palm travelled ${travelled(k).toFixed(1)} hand sizes]`;
    };
    const st = stage(cv, {
      layout(w, h) {
        const bw = box.x1 - box.x0, bh = box.y1 - box.y0, narrow = w < 700;
        this.k = narrow ? w * 1.1 / bw : Math.min(w * .86 / bw, h * .74 / bh);
        this.Z = clamp(h * (narrow ? .4 : .44) / (hsBase * this.k), 1.4, 2.5);   // the hand is drawn larger than the paths, around the palm
        this.ox = (w - bw * this.k) / 2 - box.x0 * this.k + (narrow ? 0 : w * .02); this.oy = h * (narrow ? .7 : .72) - palmY * this.k;   // the palm sits low enough that the whole hand, wrist included, is inside the picture
        bins = makeDots(sw[0].lm[0], hsBase * this.k * this.Z, Math.max(3, hsBase * this.k * this.Z / 36), 5);
      },
      draw(g, w, h, c) {
        const narrow = w < 700, pan = narrow ? w * .5 - (palmAt(at(sw[k], tau))[0] * this.k + this.ox) : 0, m = p => [this.ox + pan + p[0] * this.k, this.oy + p[1] * this.k];
        const path = (i, color, lw, dash, a) => {
          const pts = sw[i].lm.map(lm => m(palmAt(lm)));
          g.strokeStyle = color; g.lineWidth = lw; g.globalAlpha = a; g.setLineDash(dash);
          g.beginPath(); pts.forEach((p, j) => j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; return pts;
        };
        // the five other palm paths sit behind the hand, the one being shown passes in front of it
        sw.forEach((s, i) => { if (i !== k) { const pts = path(i, c.ink2, 1, [2, 5], .8); g.fillStyle = c.ink2; pts.forEach(p => g.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3)); } });
        const lm = at(sw[k], tau), o = m(palmAt(lm)), Z = this.Z, P = lm.map(m).map(p => [o[0] + (p[0] - o[0]) * Z, o[1] + (p[1] - o[1]) * Z]), hs = Pc.handScale(lm) * this.k * Z;
        drawDots(g, bins, P, hs, c.ink, Math.max(2.4, hs / 36));
        path(k, c.spot, 4, [], 1);
        squares(g, P, c.spot, 6);
      },
      tick(dt) {
        if (!playing) return;
        if (tau >= dur(k)) { hold -= dt; if (hold <= 0) set((k + 1) % 6, 0); return; }
        tau += dt;
        if (tau >= dur(k)) { tau = dur(k); hold = .7; }
        scrub.value = Math.round(tau / dur(k) * 1000);
      },
    });
    const go = on => { playing = on; st.go = on; label(); if (on) kick(); };   // an explicit click on Play plays, even with reduced motion
    btns.forEach((b, i) => b.addEventListener("click", () => { set(i, 0); hold = 0; go(true); st.render(); }));
    scrub.addEventListener("input", () => { go(false); tau = scrub.value / 1000 * dur(k); set(k, tau); st.render(); });
    play.addEventListener("click", () => { if (!playing && tau >= dur(k)) tau = 0; go(!playing); st.render(); });
    set(3, still.matches ? dur(3) * .55 : 0); label();
    st.fit();
    window.__precog.replay = { go, get: () => ({ k, tau, playing }) };
  });

  // ---------- try it: the recogniser, driven by the pointer ----------
  when(() => {
    const cv = $("#pc-live"), bv = $("#pc-bars"), log = $("#pc-log"), btns = $$("#pc-presets button");
    const shapeSrc = byName("swipe left").samples[3].lm[0];
    const R = new Pc.Recognizer(G), names = ["swipe left", "swipe right"];
    const hs0 = Pc.handScale(shapeSrc), c0 = palmAt(shapeSrc), Z = 1.6, LINE = .72;
    const pose = shapeSrc.map(p => [p[0] - c0[0], p[1] - c0[1], p[2]]);   // the shape, centred on the palm
    let bins = null, K = 600, pos = [0, 0], home = [0, 0], present = false, flash = null, shown = [];
    const keys = new Set();
    let script = null, T0 = performance.now(), lastSeen = 0;
    const now = () => (performance.now() - T0) / 1000;
    const PATHS = {   // palm centre as a function of progress u, in hand sizes from the rest position
      left: { T: 1.0, f: u => { const e = u * u * (3 - 2 * u); return [2 - 4 * e, -.15 * Math.sin(Math.PI * u)]; } },
      right: { T: 1.0, f: u => { const e = u * u * (3 - 2 * u); return [-2 + 4 * e, -.15 * Math.sin(Math.PI * u)]; } },
      drift: { T: 4.0, f: u => [2 - 4 * u, 0] },
      fidget: { T: 3.0, f: u => [.4 * Math.sin(u * 10 * Math.PI), .3 * Math.cos(u * 13 * Math.PI)] },
      updown: { T: 3.0, f: u => [0, 1.2 * Math.sin(u * 4 * Math.PI)] },
      sway: { T: 3.0, f: u => [2 * Math.sin(u * 2 * Math.PI), .5 * Math.sin(u * 4 * Math.PI)] },
    };
    const place = (hx, hy) => { pos = [clamp(hx, .5 * hs0, 99), hy]; };
    const lmNow = () => pose.map(p => [p[0] + pos[0], p[1] + pos[1], p[2]]);
    const runScript = name => {
      const p = PATHS[name]; if (!p) return;
      script = { p, t0: now() + .35 };   // the hand walks into view, then moves
      present = true;
    };
    function feed(t) {
      if (!present) return;
      const lm = lmNow(), r = R.update(t, [{ label: "Right", lm }]); lastSeen = t;
      if (r) {
        const sc = R.scores[r.gesture.name] || [0, 0];
        flash = { name: r.gesture.name, t, d: sc[0], thr: sc[1] };
        const msg = `${r.gesture.name} fired${script ? ` ${f2(Math.max(0, t - script.t0))} s into the move` : ""}, distance ${f2(sc[0])}, threshold ${f2(sc[1])}`;
        shown.unshift(msg); shown.length = Math.min(shown.length, 3); log.textContent = shown[0];
      }
    }
    const lift = h => h * .06;   // the drawn hand sits a little lower than the point the recogniser sees
    const st = stage(cv, {
      layout(w, h) {
        K = w / (5.4 * hs0); home = [w / K * .62, h / K * (w < 640 ? .6 : .52)]; if (!present && !script) place(home[0], home[1]);
        bins = makeDots(shapeSrc, hs0 * K * Z, Math.max(3, hs0 * K * Z / 34), 7);
      },
      draw(g, w, h, c) {
        const narrow = w < 640, hit = flash && now() - flash.t < 1.1;
        // the word that fired, large, behind the hand
        if (hit) {
          let size = 200; g.font = `800 ${size}px ${c.disp}`; const tw = g.measureText(flash.name).width; if (tw > w - 36) size = Math.floor(size * (w - 36) / tw);
          g.font = `800 ${size}px ${c.disp}`; g.fillStyle = c.spot; g.textAlign = "left"; g.fillText(flash.name, 18, h * .5 + size * .3);
        }
        const lm = lmNow(), P = lm.map(p => [(pos[0] + (p[0] - pos[0]) * Z) * K, (pos[1] + (p[1] - pos[1]) * Z) * K + lift(h)]), hs = hs0 * K * Z;
        drawDots(g, bins, P, hs, c.ink, Math.max(2.4, hs / 36));
        squares(g, P, c.spot, 5);
        // the trail the recogniser is looking at: its buffer of the last second and a half
        const buf = R.buffers.Right || [];
        if (present && buf.length > 1) {
          g.strokeStyle = c.spot; g.lineWidth = 3; g.beginPath();
          buf.filter(f => f[0] > now() - 1.4).forEach((f, i) => { const q = palmAt(f[1]); const y = q[1] * K + lift(h); i ? g.lineTo(q[0] * K, y) : g.moveTo(q[0] * K, y); }); g.stroke();
        }
        if (!present && !hit) { g.font = `800 ${narrow ? 30 : 48}px ${c.disp}`; g.fillStyle = c.ink; g.textAlign = "left"; g.fillText("Sweep right to left", 18, h - 22); }
      },
    });
    // the two bars, in a strip of their own: the fill is threshold over distance, so the bar reaches the line exactly when the gesture fires
    const bst = stage(bv, {
      draw(g, w, h, c) {
        const narrow = w < 640, rows = names.length, rh = (h - 22) / rows, hit = n => flash && flash.name === n && now() - flash.t < 1.1;
        g.font = `400 13px ${c.mono}`; g.textAlign = "left"; g.fillStyle = c.ink; g.fillText("fires here", w * LINE + 10, 14);
        names.forEach((n, i) => {
          const sc = R.scores[n], y = 22 + rh * i, by = y + rh - 22, v = hit(n) ? 1 : sc ? Math.min(1, sc[1] / Math.max(sc[0], 1e-6)) : 0;
          g.textAlign = "left"; g.font = `800 ${narrow ? 17 : 22}px ${c.disp}`; g.fillStyle = c.ink; g.fillText(n, 0, by - 8);
          g.fillStyle = c.ink2; g.fillRect(0, by + 6, w, 1);
          g.fillStyle = v >= 1 ? c.spot : c.ink; g.fillRect(0, by - 3, w * LINE * v, 12);
          g.fillStyle = c.ink; g.fillRect(w * LINE - 1.5, y - 4, 3, rh - 6 + 4);
          if (sc) { g.font = `400 13px ${c.mono}`; g.textAlign = "right"; g.fillText(`distance ${f2(sc[0])}`, w, by - 10); }
        });
      },
    });
    // 30 frames a second, only while the sheet is on screen; the camera is replaced by these frames
    let timer = 0;
    const step = () => {
      const t = now(), dt = (t - (step.l || t)); step.l = t;
      if (script) {
        const u = (t - script.t0) / script.p.T;
        if (u >= 1.6) { script = null; present = false; keys.clear(); place(home[0], home[1]); }
        else { const o = script.p.f(clamp(u, 0, 1)); place(home[0] + o[0] * hs0, home[1] + o[1] * hs0); }
      } else if (keys.size) {
        const v = (keys.has("Shift") ? .8 : 3.6) * hs0 * dt;
        place(pos[0] + ((keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0)) * v, pos[1] + ((keys.has("ArrowDown") ? 1 : 0) - (keys.has("ArrowUp") ? 1 : 0)) * v);
      }
      if (present) feed(t);
      else if (t - lastSeen > .45) R.scores = {};
      st.render(); bst.render();
    };
    const run = () => { if (!timer) { step.l = now(); timer = setInterval(step, 1000 / 30); } };
    const halt = () => { clearInterval(timer); timer = 0; };
    st.onshow = run;
    new IntersectionObserver(e => { e[0].isIntersecting ? run() : halt(); }).observe(cv);
    const point = ev => { if (script) return; const [x, y] = pointerXY(ev, cv); present = true; place(x / K, (y - lift(st.h)) / K); };
    cv.addEventListener("pointermove", point); cv.addEventListener("pointerdown", point);
    cv.addEventListener("pointerleave", () => { if (!script && !keys.size) { present = false; place(home[0], home[1]); } });
    cv.addEventListener("pointercancel", () => { present = false; place(home[0], home[1]); });
    cv.addEventListener("keydown", ev => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(ev.key)) { ev.preventDefault(); if (!script) { if (!present) place(home[0] * 1.42, home[1]); keys.add(ev.key); present = true; } }
      else if (ev.key === "Shift") keys.add("Shift");
      else if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); runScript("left"); }
    });
    const rest = () => { if (!script) { present = false; place(home[0], home[1]); } };
    cv.addEventListener("keyup", ev => { keys.delete(ev.key); if (![...keys].some(k => k.startsWith("Arrow"))) { keys.clear(); rest(); } });
    cv.addEventListener("blur", () => { keys.clear(); rest(); });
    btns.forEach(b => b.addEventListener("click", () => runScript(b.dataset.path)));
    st.fit(); bst.fit();
    window.__precog.live = { R, pos: () => pos, hs0, key: (k, on) => { if (on) { keys.add(k); present = true; } else { keys.delete(k); } } };
  });
  // ---------- the pinch: a recorded hand, the fingers in your hand ----------
  when(() => {
    const cv = $("#pc-pinch"), slider = $("#pc-thumb"), out = $("#pc-pinch-out");
    const base = byName("swipe left").samples[0].lm[2], S = Pc.handScale(base);
    const ON = .32, OFF = .48, SLOW = .6;
    // where thumb and index tip meet when closed: close to the thumb, which has the shorter reach
    const M = [base[4][0] + (base[8][0] - base[4][0]) * .12, base[4][1] + (base[8][1] - base[4][1]) * .12];
    let bins = null, u = 0, pinched = false, dir = null;
    const bend = (lm, o, chain, tip) => {   // a finger turned and stretched about its base so that its tip lands on `tip`
      const t0 = base[chain[2]], a0 = Math.atan2(t0[1] - base[o][1], t0[0] - base[o][0]), l0 = Math.hypot(t0[0] - base[o][0], t0[1] - base[o][1]);
      const a1 = Math.atan2(tip[1] - base[o][1], tip[0] - base[o][0]), k = clamp(Math.hypot(tip[0] - base[o][0], tip[1] - base[o][1]) / l0, chain[0] === 2 ? .5 : .3, 1.5), da = a1 - a0;
      chain.forEach(i => { const dx = base[i][0] - base[o][0], dy = base[i][1] - base[o][1]; lm[i][0] = base[o][0] + k * (dx * Math.cos(da) - dy * Math.sin(da)); lm[i][1] = base[o][1] + k * (dx * Math.sin(da) + dy * Math.cos(da)); });
    };
    const shape = () => {
      const lm = base.map(p => p.slice()), mix = (a, b) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      bend(lm, 1, [2, 3, 4], mix(base[4], M)); bend(lm, 5, [6, 7, 8], mix(base[8], M));
      // depth: the fingertips come to the same depth as they meet, as they do in a real pinch
      lm[4][2] = base[4][2] + (lm[8][2] - base[4][2]) * u;
      return lm;
    };
    const read = () => {
      const lm = shape(), r = Pc.pinchRatio(lm);
      pinched = pinched ? r < OFF : r < ON;
      const ev = pinched ? "Pinched: the cursor is frozen where it was" : r < SLOW ? "Closing: the cursor moves at a quarter of the speed" : "Open: the cursor follows the hand";
      out.textContent = `Pinch ratio ${f2(r)}. ${ev}.`;
      return { lm, r };
    };
    const st = stage(cv, {
      layout(w, h) {
        const narrow = matchMedia("(max-width: 860px)").matches; this.narrow = narrow;   // narrow = the sheet is stacked, whatever the canvas width
        const xs = base.map(q => q[0]), bw = (Math.max(...xs) - Math.min(...xs)) / S, hs = narrow ? Math.min(w * .8 / bw, 400) : Math.min(h * .4, w * .53);   // the hand is drawn large, about 1.8 hand sizes tall
        this.k = hs / S; this.hs = hs;
        const px = narrow ? w * .5 : w * .5, py = narrow ? h * .62 : h * .5;
        this.ox = (narrow ? w * .5 - (Math.max(...xs) + Math.min(...xs)) / 2 * this.k : px - base[9][0] * this.k); this.oy = py - base[9][1] * this.k;
        bins = makeDots(base, hs, Math.max(3, hs / 36), 9);
      },
      draw(g, w, h, c) {
        const { lm, r } = read(), m = p => [this.ox + p[0] * this.k, this.oy + p[1] * this.k], P = lm.map(m), hs = this.hs, narrow = this.narrow;
        const T = P[4], I = P[8], L = Math.hypot(I[0] - T[0], I[1] - T[1]);
        if (L > 8) dir = [(I[0] - T[0]) / L, (I[1] - T[1]) / L]; else if (!dir) dir = [0, -1];
        const at_ = v => [T[0] + dir[0] * v * hs, T[1] + dir[1] * v * hs];
        // the gauge lies along the line from the thumb tip to the index tip: 0 at the thumb, hand sizes from there
        g.strokeStyle = c.spot; g.lineWidth = 7; g.beginPath(); const a = at_(ON), b = at_(OFF); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); const e0 = at_(0), e1 = at_(1.4); g.moveTo(e0[0], e0[1]); g.lineTo(e1[0], e1[1]); g.stroke();
        const nrm = [-dir[1], dir[0]];
        [ON, OFF].forEach(v => { const p = at_(v); g.beginPath(); g.moveTo(p[0] - nrm[0] * 9, p[1] - nrm[1] * 9); g.lineTo(p[0] + nrm[0] * 9, p[1] + nrm[1] * 9); g.lineWidth = 2; g.stroke(); });
        const dots = []; drawDots(g, bins, P, hs, c.ink, Math.max(2.4, hs / 36), 1, dots);
        squares(g, [P[4], P[8]], c.spot, 9);
        const rp = at_(Math.min(r, 1.4)); g.fillStyle = c.bg; g.fillRect(rp[0] - 11, rp[1] - 11, 22, 22); g.fillStyle = pinched ? c.spot : c.ink; g.fillRect(rp[0] - 8, rp[1] - 8, 16, 16);
        // labels: placed on empty paper, clear of every dot and inside the canvas; if there is no room the legend goes to the bottom
        const free = (x0, y0, x1, y1) => { for (let i = 0; i < dots.length; i += 2) if (dots[i] > x0 - 8 && dots[i] < x1 + 8 && dots[i + 1] > y0 - 8 && dots[i + 1] < y1 + 8) return false; return true; };
        g.font = `400 13px ${c.mono}`; g.fillStyle = c.ink;
        const placed = [];
        const put = (text, v) => {
          const p = at_(v), tw = g.measureText(text).width;
          for (const d of [26, 40, 60, 85, 115, 150, 200]) for (const sgn of [1, -1]) {
            const cx = p[0] + nrm[0] * sgn * d, cy = p[1] + nrm[1] * sgn * d, al = nrm[0] * sgn > .15 ? "left" : nrm[0] * sgn < -.15 ? "right" : "center";
            const x0 = al === "left" ? cx : al === "right" ? cx - tw : cx - tw / 2, y0 = cy - 12;
            if (x0 < 8 || x0 + tw > w - 8 || y0 < 8 || cy > h - 10) continue;
            if (!free(x0, y0, x0 + tw, cy + 4)) continue;
            let ok = true; for (let t = .2; t < 1; t += .2) if (!free(p[0] + (cx - p[0]) * t - 2, p[1] + (cy - p[1]) * t - 2, p[0] + (cx - p[0]) * t + 2, p[1] + (cy - p[1]) * t + 2)) ok = false;
            if (!ok) continue;
            if (placed.some(r => x0 < r[0] + r[2] + 12 && x0 + tw + 12 > r[0] && Math.abs(cy - r[1]) < 22)) continue;
            placed.push([x0, cy, tw]);
            g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(p[0] + nrm[0] * sgn * 9, p[1] + nrm[1] * sgn * 9); g.lineTo(cx - (al === "left" ? 4 : al === "right" ? -4 : 0), cy - 4); g.stroke();
            g.textAlign = al === "center" ? "center" : al; g.fillText(text, cx, cy); return true;
          }
          return false;
        };
        const roomy = !narrow && w >= 800, a1 = roomy && put("closes at 0.32", ON), a2 = roomy && put("opens at 0.48", OFF);
        if (!(a1 && a2)) { g.textAlign = "left"; if (w >= 440) g.fillText("Blue bar: closes at 0.32, opens at 0.48 hand sizes", 12, h - 8); else { g.fillText("Blue bar: closes at 0.32,", 12, h - 28); g.fillText("opens at 0.48 hand sizes", 12, h - 8); } }
        void narrow;
      },
    });
    // drag across the hand, or use the slider: u runs from the recorded thumb to the closed pinch
    const setU = v => { u = clamp(v, 0, 1); slider.value = Math.round(u * 100); st.render(); };
    slider.addEventListener("input", () => setU(slider.value / 100));
    const fromPointer = e => { const [x, y] = pointerXY(e, cv), t = [(x - st.ox) / st.k, (y - st.oy) / st.k], a = base[4], d = [M[0] - a[0], M[1] - a[1]]; setU(((t[0] - a[0]) * d[0] + (t[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])); };
    let dragging = false;
    cv.addEventListener("pointerdown", e => { dragging = true; cv.setPointerCapture(e.pointerId); fromPointer(e); });
    cv.addEventListener("pointermove", e => { if (dragging) fromPointer(e); });
    cv.addEventListener("pointerup", () => { dragging = false; });
    cv.addEventListener("keydown", e => {
      const step = { ArrowLeft: -.06, ArrowDown: -.06, ArrowRight: .06, ArrowUp: .06, Home: -1, End: 1 }[e.key]; if (!step) return;
      e.preventDefault(); setU(u + step);
    });
    st.fit(); setU(0);
    window.__precog.pinch = { read, set: v => { setU(v); return read(); } };
  });

  // ---------- ten fingers: the off switch ----------
  when(() => {
    const cv = $("#pc-ten"), slider = $("#pc-spread"), out = $("#pc-ten-out");
    const open = [];
    G.filter(g => g.kind !== "pose").forEach(g => g.samples.forEach(s => s.lm.forEach(f => (g.kind === "motion2" ? f : [f]).forEach(lm => { if (isOpen(lm)) open.push(metrics(lm)); }))));
    const q = (a, p) => { const s = [...a].sort((x, y) => x - y), k = (s.length - 1) * p / 100, f = Math.floor(k); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (k - f); };
    const gaps = open.map(m => m.gap), thumbs = open.map(m => m.thumb), med = q(gaps, 50);
    let pick = null; G.filter(g => g.kind === "motion").forEach(g => g.samples.forEach(s => s.lm.forEach(lm => { if (isOpen(lm)) { const d = Math.abs(metrics(lm).gap - med); if (!pick || d < pick.d) pick = { lm, d }; } })));
    window.__precog.ten = { n: open.length, gapMax: Math.max(...gaps), thumbOver: thumbs.filter(v => v >= .85).length, both: open.filter(m => m.thumb >= .85 && m.gap >= .46).length };
    const base = pick.lm, flip = base[4][0] < base[20][0] ? -1 : 1;
    const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
    const fan = s => {   // each finger turned away from the middle one about its knuckle; the thumb about its base
      const lm = base.map(p => p.slice()), mid = [base[12][0] - base[9][0], base[12][1] - base[9][1]];
      const turn = (idx, o, ang) => idx.forEach(i => { const dx = base[i][0] - base[o][0], dy = base[i][1] - base[o][1]; lm[i][0] = base[o][0] + dx * Math.cos(ang) - dy * Math.sin(ang); lm[i][1] = base[o][1] + dx * Math.sin(ang) + dy * Math.cos(ang); });
      const sg = (i, j) => Math.sign(cross(mid, [base[j][0] - base[i][0], base[j][1] - base[i][1]])) || 1;
      turn([6, 7, 8], 5, sg(5, 8) * .2 * s); turn([14, 15, 16], 13, sg(13, 16) * .2 * s); turn([18, 19, 20], 17, sg(17, 20) * .38 * s);
      const ix = [base[8][0] - base[5][0], base[8][1] - base[5][1]]; turn([2, 3, 4], 1, Math.sign(cross(ix, [base[4][0] - base[1][0], base[4][1] - base[1][1]])) * .45 * s);
      return lm;
    };
    let bins = null, spread = 0;
    const st = stage(cv, {
      layout(w, h) { this.narrow = w < 760; this.hs = this.narrow ? Math.min(w * .27, 100) : Math.min(w * .19, h * .36); bins = makeDots(base, this.hs, Math.max(3, this.hs / 34), 21); },
      draw(g, w, h, c) {
        const lm = fan(spread), m = metrics(lm), wide = Pc.spreadWide(lm), hs = this.hs, narrow = this.narrow;
        const pose = Pc.poseVec(lm).map(p => [p[0] * flip, p[1], 0]);
        const top = narrow ? 24 : h * .08, cy = top + .86 * hs, cxs = narrow ? [w * .29, w * .71] : [w * .2, w * .5];
        cxs.forEach((cx, hi) => {
          const sgn = hi ? -1 : 1, P = pose.map(p => [cx + p[0] * sgn * hs, cy + hs * .95 + p[1] * hs]);
          drawDots(g, bins, P, hs, c.ink, Math.max(2.4, hs / 36));
          if (wide) squares(g, P, c.spot, 5);
        });
        // two strips: every open hand of mine, and the line a hand has to cross. Names sit above, the number below.
        const wrist = cy + .95 * hs, sx = narrow ? 16 : w * .66, sw = narrow ? w - 32 : w * .31;
        const ys = narrow ? [wrist + 60 + 58, wrist + 60 + 58 + 150] : [h * .3, h * .66];
        g.font = `400 13px ${c.mono}`;
        [[gaps, "finger gap", .46, m.gap, .2, .6], [thumbs, "thumb from index base", .85, m.thumb, .25, 1.1]].forEach(([vals, label, thr, cur, lo, hi], i) => {
          const y = ys[i], X = v => sx + sw * (v - lo) / (hi - lo), rr = rng(5 + i);
          g.textAlign = "left"; g.fillStyle = c.ink; g.fillText(`${label}, ${vals.length} open hands`, sx, y - 50);
          g.fillStyle = c.ink2; g.fillRect(sx, y + 34, sw, 1);
          g.fillStyle = c.ink; g.globalAlpha = .6; vals.forEach(v => g.fillRect(X(v) - 1.5, y + rr() * 26, 3, 3)); g.globalAlpha = 1;
          g.fillStyle = c.spot; g.fillRect(X(thr) - 2, y - 24, 4, 62);
          const text = `needs ${thr}`, tw = g.measureText(text).width, right = X(thr) + 10 + tw > sx + sw + (narrow ? 0 : 20);
          g.fillStyle = c.ink; g.textAlign = right ? "right" : "left"; g.fillText(text, right ? X(thr) - 10 : X(thr) + 10, y - 28);
          g.textAlign = "left"; g.fillText(String(lo), sx, y + 56); g.textAlign = "right"; g.fillText(String(hi), sx + sw, y + 56);
          g.fillStyle = wide ? c.spot : c.ink; g.fillRect(X(clamp(cur, lo, hi)) - 5, y + 29, 10, 10);
        });
        out.textContent = `Finger gap ${f2(m.gap)}, thumb ${f2(m.thumb)}. ${wide ? "Wide enough: held still for 0.8 s, standby switches." : "Not wide enough: an ordinary open hand."}`;
      },
    });
    slider.addEventListener("input", () => { spread = slider.value / 100; st.render(); });
    st.fit();
    window.__precog.fan = s => { const lm = fan(s), m = metrics(lm); return { m, wide: Pc.spreadWide(lm) }; };
  });
  // ---------- the desktop slide: my swipes run through the three-finger rule ----------
  when(() => {
    const cv = $("#pc-dock"), sw = byName("swipe left").samples, btns = $$("#pc-dock-takes > button:not(#pc-early):not(#pc-dock-play)"), early = $("#pc-early"), note = $("#pc-dock-out"), play = $("#pc-dock-play");
    const START = .35, SPAN = 4, COMMIT = 1 / 3, CUT = .2;
    const prog = (s, tau) => { const lm0 = s.lm[0], dx = (palmAt(at(s, tau))[0] - palmAt(lm0)[0]) / Pc.handScale(lm0); return clamp(Math.max(Math.abs(dx) - START, 0) / SPAN, 0, 1); };
    const dur = i => sw[i].t[sw[i].t.length - 1];
    const endP = i => prog(sw[i], dur(i));   // the value the picture and the caption both show when the take ends
    window.__precog.dock = sw.map((s, i) => endP(i));
    const hsBase = Pc.median(sw.map(s => Pc.handScale(s.lm[0]))), shape = sw[3].lm[0];
    let k = 3, tau = 0, mode = "run", back = 0, hold = 0, playing = !still.matches, bins = null;
    const isEarly = () => early.getAttribute("aria-pressed") === "true";
    const state = () => {
      if (mode === "back") return { p: back, ph: "springing back" };
      const p = prog(sw[k], tau); return { p, ph: tau >= dur(k) - 1e-6 ? "let go" : p > 0 ? "following the hand" : "not moving yet" };
    };
    const setStill = () => { if (isEarly()) { mode = "back"; back = CUT; tau = 0; } else { mode = "run"; tau = dur(k); } };
    const set = i => {
      k = i; hold = 0; mode = "run"; tau = 0; btns.forEach((b, j) => b.setAttribute("aria-pressed", String(j === k)));
      if (!playing) setStill();
    };
    const label = () => { play.textContent = playing ? "Pause" : "Play"; };
    // a desktop: hatched, with two windows left clear. dir flips the hatching so the two desktops read as different.
    const desktop = (g, c, x, y, w, h, dir, wins) => {
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.strokeStyle = c.ink; g.globalAlpha = .5; g.lineWidth = 1; g.beginPath();
      for (let d = -h; d < w; d += 15) { if (dir > 0) { g.moveTo(x + d, y + h); g.lineTo(x + d + h, y); } else { g.moveTo(x + d, y); g.lineTo(x + d + h, y + h); } }
      g.stroke(); g.globalAlpha = 1;
      wins.forEach(([a, b, cw, ch]) => { const wx = x + a * w, wy = y + b * h, ww = cw * w, wh = ch * h; g.fillStyle = c.bg; g.fillRect(wx, wy, ww, wh); g.strokeStyle = c.ink; g.lineWidth = 2; g.strokeRect(wx, wy, ww, wh); g.fillStyle = c.ink; g.fillRect(wx, wy, ww, 20); });
      g.restore();
    };
    const st = stage(cv, {
      layout(w, h) { this.narrow = w < 700; this.fh = h - 124; this.hsd = this.fh * (this.narrow ? .4 : .46); bins = makeDots(shape, this.hsd, Math.max(3, this.hsd / 36), 11); },
      draw(g, w, h, c) {
        const { p, ph } = state(), fh = this.fh, narrow = this.narrow;
        // two desktops side by side, one hatched drawing; the edge between them is where the hand holds on
        const ex = w * (1 - p);
        desktop(g, c, ex - w, 0, w, fh, 1, [[.07, .16, .34, .5], [.5, .3, .38, .56]]);
        desktop(g, c, ex, 0, w, fh, -1, [[.12, .24, .4, .52], [.58, .12, .3, .4]]);
        g.fillStyle = c.ink; g.fillRect(ex - 2, 0, 4, fh);
        // the hand: one of my recorded takes, drawn large around the palm, holding the edge
        g.save(); g.beginPath(); g.rect(0, 0, w, fh); g.clip();
        const tt = mode === "back" ? 0 : tau, lm = at(sw[k], tt), o = palmAt(lm), kk = this.hsd / Pc.handScale(lm), hy = fh * (narrow ? .66 : .64);
        const P = lm.map(q => [ex + (q[0] - o[0]) * kk, hy + (q[1] - o[1]) * kk]);
        drawDots(g, bins, P, this.hsd, c.ink, Math.max(2.6, this.hsd / 34));
        g.restore();
        g.fillStyle = c.ink; g.fillRect(0, fh, w, 1);
        // one progress line, with the mark at a third
        const x0 = Math.min(64, w * .05), x1 = w - x0, X = v => x0 + (x1 - x0) * v, y = fh + 54;
        g.fillStyle = c.ink2; g.fillRect(x0, y, x1 - x0, 1.5);
        g.fillStyle = c.ink; g.fillRect(x0, y - 2, (x1 - x0) * p, 5);
        g.fillRect(X(COMMIT) - 1.5, y - 14, 3, 28);
        g.font = `400 13px ${c.mono}`; g.textAlign = "left"; g.fillStyle = c.ink;
        const lab = narrow ? "a third: past it, it switches" : "a third of the way: let go past it and the desktop switches";
        const lw = g.measureText(lab).width, lx = X(COMMIT) + 10; if (lx + lw > x1) { g.textAlign = "right"; g.fillText(lab, x1, y - 20); g.textAlign = "left"; } else g.fillText(lab, lx, y - 20);
        g.fillStyle = c.ink; g.fillRect(X(p) - 6, y - 6, 12, 13);
        g.fillText("0", x0, y + 28); g.textAlign = "right"; g.fillText("1 = a whole desktop", x1, y + 28);
        g.textAlign = "left"; g.fillText(`[progress ${f2(p)}] [${ph}]`, x0, y + 52);
        const msg = isEarly() ? `The hand is lowered at ${CUT} of the way: the slide is cancelled and springs back.` : `Take ${k + 1} ends at ${f2(endP(k))} of the way, ${endP(k) > COMMIT ? "above" : "below"} the third, so the desktop ${endP(k) > COMMIT ? "switches" : "springs back"}.`;
        if (note.textContent !== msg) note.textContent = msg;
      },
      tick(dt) {
        if (!playing) return;
        if (mode === "back") { if (back > 0) back = Math.max(0, back - dt * 1.6); else { hold += dt; if (hold > .8) set(k); } return; }
        if (tau >= dur(k)) { hold += dt; if (hold > 1.0) set((k + 1) % 6); return; }
        tau = Math.min(dur(k), tau + dt);
        if (isEarly() && prog(sw[k], tau) >= CUT) { mode = "back"; back = prog(sw[k], tau); hold = 0; }
      },
    });
    const go = on => { playing = on; st.go = on; label(); if (on) { if (mode === "back" || tau >= dur(k)) set(k); kick(); } };
    btns.forEach((b, i) => b.addEventListener("click", () => { set(i); if (still.matches && !st.go) setStill(); kick(); st.render(); }));
    early.addEventListener("click", () => { early.setAttribute("aria-pressed", String(!isEarly())); set(k); kick(); st.render(); });
    play.addEventListener("click", () => { go(!playing); st.render(); });
    set(3); label(); st.fit();
    window.__precog.dockCtl = { get: () => ({ k, mode, back, tau, playing, p: state().p, ph: state().ph }), go };
  });
  // ---------- how it matches: dynamic time warping, drawn on two of my swipes ----------
  when(() => {
    const cv = $("#pc-dtw"), sw = byName("swipe right").samples, sheet = cv.closest(".sh"), hd = $(".hd", sheet);
    const frames = i => sw[i].t.map((t, k) => [t, sw[i].lm[k]]);
    const A = Pc.seqFeatures(frames(3)), B = Pc.seqFeatures(frames(0));   // the slow take (2.00 s) and the fast one (1.20 s)
    const C = Pc.costMatrix(A, B, 0.35), res = Pc.dtw(C, true), N = Pc.N_RESAMPLE;
    let bins = null, hsPx = 40;
    const hand = p => { const l = []; for (let i = 0; i < 21; i++) l.push([p[i * 2], p[i * 2 + 1], 0]); return l; };
    const poseA = A.poses.map(hand), poseB = B.poses.map(hand);
    window.__precog.dtw = { dist: res.dist, path: res.path, n: N };
    const H = 1.81;   // a hand is 1.81 hand sizes from wrist to fingertip
    const st = stage(cv, {
      layout(w, h) {
        this.vert = w < 861;
        if (this.vert) { const cell = (h - 150) / N; hsPx = Math.min(cell * .52, w * .13); }
        else {
          hsPx = clamp(w / 17, 56, 100);
          hd.style.marginTop = `${Math.round(H * hsPx + 100)}px`; hd.style.marginBottom = `${Math.round(H * hsPx + 96)}px`;   // the two rows of hands sit above and below the heading
          const cr = cv.getBoundingClientRect(), hr = hd.getBoundingClientRect(); this.hT = hr.top - cr.top; this.hB = hr.bottom - cr.top;
        }
        bins = makeDots(poseA[0], hsPx, Math.max(2.4, hsPx / 22), 3);
      },
      draw(g, w, h, c) {
        const vert = this.vert, cell = vert ? (h - 150) / N : w / 14, dot = Math.max(1.8, hsPx / 22);
        let wristY0, tipY1;
        if (!vert) { wristY0 = this.hT - 28; tipY1 = this.hB + 28 + H * hsPx; }
        // landmark positions: the wrist of a hand sits at its origin, the fingers above it
        const origin = (row, i) => vert ? [row ? w * .76 : w * .3, 70 + (i + .5) * cell + H * hsPx * .5] : [w / 2 + (i - 7.5) * cell + hsPx * .57, row ? tipY1 : wristY0];
        const tie = (a, b) => {
          const pa = origin(0, a), pb = origin(1, b), ta = poseA[a][0], tb = poseB[b][12];
          return vert ? [[pa[0] + hsPx * .1, pa[1] - H * hsPx * .5], [pb[0] - hsPx * .1, pb[1] - H * hsPx * .5]] : [[pa[0] + ta[0] * hsPx, pa[1] + 10], [pb[0] + tb[0] * hsPx, pb[1] + tb[1] * hsPx - 6]];
        };
        g.strokeStyle = c.spot; g.lineWidth = vert ? 1.5 : 2;
        res.path.forEach(([i, j]) => { const [a, b] = tie(i, j); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); });
        [[poseA, 0], [poseB, 1]].forEach(([poses, row]) => poses.forEach((p, i) => {
          const o = origin(row, i), P = p.map(q => [o[0] + q[0] * hsPx, o[1] + q[1] * hsPx]);
          drawDots(g, bins, P, hsPx, c.ink, dot);
        }));
        g.font = `400 13px ${c.mono}`; g.fillStyle = c.ink;
        const edge = Math.min(64, w * .05);
        if (!vert) {
          const ty = wristY0 - H * hsPx - hsPx * 1.1 - 24, by = tipY1 + 34;
          g.textAlign = "left"; g.fillText("[take 4, 2.00 s, squeezed to 16 steps]", edge, ty); g.fillText("[take 1, 1.20 s, squeezed to 16 steps]", edge, by);
          g.textAlign = "right"; g.fillText(`[distance ${f2(res.dist)}] [${res.path.length} pairs, ${res.path.filter(q => q[0] !== q[1]).length} off the diagonal]`, w - edge, by);
        } else {
          g.textAlign = "left"; g.fillText("take 4, 2.00 s", 14, 24); g.textAlign = "right"; g.fillText("take 1, 1.20 s", w - 14, 24); g.textAlign = "center"; g.fillText(`distance ${f2(res.dist)}`, w / 2, h - 14);
        }
      },
    });
    st.fit();
  });
  // ---------- two big hands: one coming out of the black frame, one reaching for a window ----------
  const turned = (lm, to) => {   // the recorded hand turned about the wrist until its fingers point along `to` (degrees, 0 = right, 90 = up)
    const a0 = Math.atan2(-(lm[9][1] - lm[0][1]), lm[9][0] - lm[0][0]), da = to * Math.PI / 180 - a0, co = Math.cos(-da), si = Math.sin(-da);
    return lm.map(p => { const dx = p[0] - lm[0][0], dy = p[1] - lm[0][1]; return [dx * co - dy * si, dx * si + dy * co, p[2]]; });
  };
  when(() => {
    const cv = $("#pc-cam"), blk = $(".pc-blk"), src = byName("swipe left").samples[3].lm[0];
    const rel = turned(src, 168), hs0 = Pc.handScale(src);
    let bins = null;
    const st = stage(cv, {
      layout(w, h) {
        this.hs = w < 700 ? Math.min(w * .4, h * .36) : Math.min(w * .18, h * .42, 280); this.fx = blk.getBoundingClientRect().left - cv.getBoundingClientRect().left;
        bins = makeDots(src, this.hs, Math.max(3, this.hs / 34), 31);
      },
      draw(g, w, h, c) {
        const hs = this.hs, fx = this.fx, k = hs / hs0, wx = fx + hs * .75, wy = h * .5 + hs * .12;
        const P = rel.map(p => [wx + p[0] * k, wy + p[1] * k]), size = Math.max(2.6, hs / 36);
        // outside the frame the hand is a picture; inside it nothing shows, almost
        g.save(); g.beginPath(); g.rect(0, 0, fx, h); g.clip(); drawDots(g, bins, P, hs, c.ink, size); g.restore();
        g.save(); g.beginPath(); g.rect(fx, 0, w - fx, h); g.clip(); drawDots(g, bins, P, hs, c.pcw, size, .1); g.restore();
      },
    });
    st.fit();
  });
  when(() => {
    const cv = $("#pc-reach"), src = byName("swipe left").samples[3].lm[0];
    const hs0 = Pc.handScale(src);
    let bins = null;
    const st = stage(cv, {
      layout(w, h) { this.narrow = w < 861; this.hs = this.narrow ? Math.min(w * .46, h * .3) : Math.min(w * .26, h * .4); bins = makeDots(src, this.hs, Math.max(3, this.hs / 36), 41); },
      draw(g, w, h, c) {
        const hs = this.hs, k = hs / hs0, narrow = this.narrow;
        // the window: hatched outline, empty
        const ww = narrow ? w * .66 : w * .3, wh = narrow ? h * .26 : h * .27, wx = narrow ? w * .3 : w * .6, wy = narrow ? h * .05 : h * .07;
        g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip();
        g.strokeStyle = c.ink; g.globalAlpha = .45; g.lineWidth = 1; g.beginPath(); for (let d = -wh; d < ww; d += 14) { g.moveTo(wx + d, wy + wh); g.lineTo(wx + d + wh, wy); } g.stroke(); g.restore();
        g.strokeStyle = c.ink; g.lineWidth = 3; g.strokeRect(wx, wy, ww, wh); g.fillStyle = c.ink; g.fillRect(wx, wy, ww, 26);
        // the hand comes up from the bottom edge and stops short of it
        const rel = turned(src, 100), gap = Math.max(46, hs * .5), tipY = wy + wh + gap;
        let top = 1e9; rel.forEach(p => { top = Math.min(top, p[1] * k); });
        const wxh = narrow ? w * .62 : w * .74, wyh = tipY - top;
        const P = rel.map(p => [wxh + p[0] * k, wyh + p[1] * k]);
        drawDots(g, bins, P, hs, c.ink, Math.max(2.6, hs / 36));
      },
    });
    st.fit();
  });
})();
