/* PULP: the printed fruit, the three canvas drawings and the playable cut. No camera, no network.
   Everything numeric comes from src/*.js of the game: kinds.js (sizes), game.js (hands and eyes profiles, launch ranges),
   blade.js (the speed rule). The fruit are drawn by this file, as stipple and hatching in the page's ink, lit from the
   upper left; the same sprites serve the figures and the live canvas. */
(() => {
  "use strict";
  const TAU = Math.PI * 2, $ = id => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + (b - a) * Math.random();
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const SIZE = { watermelon: 1.32, orange: 1.0, lemon: 0.95, apple: 0.98, kiwi: 0.86, plum: 0.84, coconut: 1.12 };
  const WEIGHT = { watermelon: 1, orange: 1.2, lemon: 1, apple: 1.2, kiwi: 1, plum: 1, coconut: 0.6 };
  const KINDS = Object.keys(SIZE);
  const HANDS = { gravity: 1.25, radius: 0.066, interval: [1.9, 0.85], perWave: [2, 5] }, EYES = { gravity: 0.62, radius: 0.092, hitPad: 1.25 };
  const RULE = { start: 0.75, hold: 0.55, trailMs: 170 };

  // ================================ colours and canvases ================================
  const hex = s => { s = s.trim(); if (s[0] === "#") { if (s.length === 4) s = "#" + [...s.slice(1)].map(c => c + c).join(""); return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); } const m = s.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0]; };
  const lum = s => { const [r, g, b] = hex(s); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  function colours(el) {
    const c = getComputedStyle(el), v = n => c.getPropertyValue(n).trim();
    const k = { ink: v("--ink"), bg: v("--bg"), spot: v("--spot"), dim: v("--ink-3"), line: v("--line-2"), mono: v("--mono") || "ui-monospace, Menlo, monospace" };
    k.inv = lum(k.ink) > lum(k.bg);   // light ink on dark paper: the lit side must carry the dots
    return k;
  }
  function fit(cv) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(1, r.width), H = Math.max(1, r.height);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    return { g, W, H, dpr };
  }

  // ================================ the printing: stipple and hatching ================================
  const prng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const seedOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const LIGHT = (v => { const n = Math.hypot(...v); return v.map(x => x / n); })([-0.5, -0.6, 0.62]);
  // darkness of a sphere at (u, v) in the unit disc, light from the upper left
  const shade = (u, v) => { const rr = u * u + v * v; if (rr >= 1) return 1; const nz = Math.sqrt(1 - rr), d = Math.max(0, u * LIGHT[0] + v * LIGHT[1] + nz * LIGHT[2]); return clamp(1.04 - d + (1 - nz) * (1 - nz) * 0.4, 0, 1); };
  const tone = (P, u, v) => { const s = shade(u, v); return P.inv ? clamp(1.02 - s, 0.05, 1) : s; };
  const win = (u, v, cx, cy, s) => Math.exp(-((u - cx) ** 2 + (v - cy) ** 2) / s);   // a soft window, for highlights and blooms

  function stip(P, fn, spMul = 1, dotMul = 1, rmax = 1, rmin = 0) {
    const { g, R, rd } = P, sp = P.sp * spMul, n = Math.ceil((R * rmax) / sp);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (i + rd() - 0.5) * sp, y = (j + rd() - 0.5) * sp, rad = Math.hypot(x, y) / R;
      if (rad > rmax || rad < rmin) continue;
      const d = Math.min(1, fn(x / R, y / R, rad, Math.atan2(y, x)) * P.k);
      if (d <= 0 || rd() > d) continue;
      g.beginPath(); g.arc(x, y, P.dot * dotMul * (0.6 + 0.6 * Math.min(1, d)), 0, TAU); g.fill();
    }
  }
  const stroke = (P, w = 1) => { P.g.lineWidth = P.lw * w; P.g.stroke(); };
  const line = (P, x1, y1, x2, y2, w = 1) => { const g = P.g; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); stroke(P, w); };
  const circ = (P, r, w = 1, a0 = 0, a1 = TAU) => { const g = P.g; g.beginPath(); g.arc(0, 0, r * P.R, a0, a1); stroke(P, w); };
  const dotAt = (P, x, y, r) => { P.g.beginPath(); P.g.arc(x, y, r, 0, TAU); P.g.fill(); };
  const seed = (P, x, y, a, l, w) => { const g = P.g; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(l, 0); g.quadraticCurveTo(0, w * 1.1, -l * 0.8, 0); g.quadraticCurveTo(0, -w * 1.1, l, 0); g.fill(); g.restore(); };
  // shadow arcs hugging the dark side, like the lines of an engraving (on the lit side when the ink is light)
  function rimArcs(P, n = 4, w = 1) {
    const c = 0.8 + (P.inv ? Math.PI : 0), R = P.R;
    for (let i = 0; i < n; i++) { const k = 0.95 - i * 0.065, half = 1.25 - i * 0.24; P.g.beginPath(); P.g.arc(0, 0, k * R, c - half, c + half); stroke(P, w * 0.8); }
  }

  const WHOLE = {
    orange(P) {
      stip(P, (u, v) => Math.pow(tone(P, u, v), 1.2) * 0.9 + 0.05);
      stip(P, (u, v, r) => (r < 0.96 ? 0.3 : 0), 1.7, 0.8);
      rimArcs(P); const g = P.g, R = P.R; g.beginPath(); g.ellipse(-0.05 * R, -0.52 * R, 0.09 * R, 0.05 * R, -0.3, 0, TAU); stroke(P, 1.2);
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - 0.3; line(P, -0.05 * R + Math.cos(a) * 0.03 * R, -0.52 * R + Math.sin(a) * 0.02 * R, -0.05 * R + Math.cos(a) * 0.11 * R, -0.52 * R + Math.sin(a) * 0.07 * R, 0.8); }
    },
    lemon(P) {
      const g = P.g, R = P.R;
      stip(P, (u, v) => Math.pow(tone(P, u, v), 1.25) * 0.85 + 0.05);
      stip(P, (u, v, r) => (r < 0.96 ? 0.32 : 0), 1.5, 0.9); rimArcs(P, 3);
      for (const s of [1, -1]) { g.beginPath(); g.moveTo(s * 0.97 * R, -0.13 * R); g.lineTo(s * 1.13 * R, s > 0 ? 0 : -0.03 * R); g.lineTo(s * 0.97 * R, 0.13 * R); g.closePath(); g.fill(); }
    },
    apple(P) {
      const g = P.g, R = P.R;
      stip(P, (u, v) => Math.pow(tone(P, u, v), 1.2) * 0.82 * (1 - 0.8 * win(u, v, P.inv ? 0.55 : -0.42, P.inv ? 0.5 : -0.4, 0.035)) + 0.04);
      for (let i = 0; i < 16; i++) { const a = -1.2 + i * 0.16 + (P.inv ? Math.PI : 0), r0 = 0.5 + 0.4 * P.rd(); g.beginPath(); g.arc(0, 0, r0 * R, a, a + 0.2 + P.rd() * 0.2); stroke(P, 0.7); }
      g.beginPath(); g.ellipse(0, -0.8 * R, 0.14 * R, 0.06 * R, 0, 0, TAU); stroke(P, 1.2);
      g.beginPath(); g.moveTo(0, -0.82 * R); g.quadraticCurveTo(0.03 * R, -1.02 * R, 0.14 * R, -1.14 * R); g.lineWidth = P.lw * 3; g.stroke();
    },
    kiwi(P) {
      const g = P.g, R = P.R;
      stip(P, (u, v) => Math.pow(tone(P, u, v), 1.0) * 0.9 + 0.12);
      for (let i = 0; i < R * 5; i++) { const a = P.rd() * TAU, r = Math.sqrt(P.rd()) * 0.97 * R, x = Math.cos(a) * r, y = Math.sin(a) * r; if (P.rd() > tone(P, x / R, y / R) * 1.1) continue; const b = P.rd() * TAU; line(P, x, y, x + Math.cos(b) * 0.1 * R, y + Math.sin(b) * 0.1 * R, 0.6); }
      rimArcs(P, 3);
    },
    plum(P) {
      const g = P.g, R = P.R;
      stip(P, (u, v) => Math.pow(tone(P, u, v), 0.9) * 1.0 * (1 - 0.85 * win(u, v, P.inv ? 0.45 : -0.42, P.inv ? 0.42 : -0.42, 0.03)) + 0.12);
      rimArcs(P, 5, 1.1);
      g.beginPath(); g.moveTo(0.02 * R, -0.9 * R); g.bezierCurveTo(0.22 * R, -0.5 * R, 0.2 * R, 0.1 * R, 0.02 * R, 0.5 * R); g.setLineDash([P.lw * 2, P.lw * 3]); stroke(P, 1); g.setLineDash([]);
      g.beginPath(); g.moveTo(0, -0.92 * R); g.lineTo(0.04 * R, -1.1 * R); g.lineWidth = P.lw * 2.4; g.stroke();
    },
    watermelon(P) {
      stip(P, (u, v, r) => { const nz = Math.sqrt(Math.max(0, 1 - u * u - v * v)), lon = Math.atan2(u, nz), st = Math.sin(7 * lon + 1.5 * Math.sin(2.6 * v + 1)), band = st > 0.1 ? 0.62 : 0; return clamp(tone(P, u, v) * 0.5 + band * (0.35 + 0.65 * tone(P, u, v)) + 0.05, 0, 1); });
      rimArcs(P, 4);
      const g = P.g, R = P.R; g.beginPath(); g.moveTo(0.1 * R, -0.95 * R); g.lineTo(0.12 * R, -1.12 * R); g.lineWidth = P.lw * 2.6; g.stroke();
    },
    coconut(P) {
      const g = P.g, R = P.R;
      stip(P, (u, v) => Math.pow(tone(P, u, v), 1.0) * 0.9 + 0.12);
      for (let i = 0; i < R * 7; i++) { const a = P.rd() * TAU, r = Math.sqrt(P.rd()) * 0.98 * R, x = Math.cos(a) * r, y = Math.sin(a) * r; if (P.rd() > tone(P, x / R, y / R) * 1.2 + 0.1) continue; const b = a + 1.6 + (P.rd() - 0.5) * 2.2; line(P, x, y, x + Math.cos(b) * 0.13 * R, y + Math.sin(b) * 0.13 * R, 0.6); }
      for (const [x, y] of [[-0.3, -0.34], [-0.15, -0.46], [-0.38, -0.18]]) { g.beginPath(); g.arc(x * R, y * R, 0.065 * R, 0, TAU); g.fillStyle = P.bg; g.fill(); g.fillStyle = P.ink; stroke(P, 1.2); dotAt(P, x * R, y * R, 0.03 * R); }
    },
  };

  // the cut face, drawn as a full disc; a half sprite is this disc clipped at the cut line
  const FACE = {
    orange(P) { citrus(P, 10, 0.9, 0.84, 0); },
    lemon(P) { citrus(P, 9, 0.94, 0.88, 1); },
    kiwi(P) {
      const g = P.g, R = P.R;
      stip(P, (u, v, r) => (r > 0.93 ? 0.95 : 0), 0.8, 0.9, 1, 0.93); circ(P, 0.93, 1);
      stip(P, (u, v, r) => (r > 0.3 ? (0.1 + 0.34 * r) * (0.8 + 0.45 * tone(P, u, v)) : 0), 1, 0.9, 0.93, 0.3);
      for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU + P.rd() * 0.05, r0 = 0.3, r1 = 0.55 + P.rd() * 0.35; line(P, Math.cos(a) * r0 * R, Math.sin(a) * r0 * R, Math.cos(a) * r1 * R, Math.sin(a) * r1 * R, 0.7); }
      g.beginPath(); g.ellipse(0, 0, 0.3 * R, 0.27 * R, 0, 0, TAU); g.fillStyle = P.bg; g.fill(); g.fillStyle = P.ink; stroke(P, 1);
      for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU + P.rd() * 0.1, r = 0.41 + (P.rd() - 0.5) * 0.06; seed(P, Math.cos(a) * r * R, Math.sin(a) * r * R, a, 0.045 * R, 0.022 * R); }
    },
    watermelon(P) {
      const R = P.R;
      stip(P, (u, v, r) => (r > 0.91 ? 0.98 : 0), 0.75, 0.95, 1, 0.91); circ(P, 0.91, 1); circ(P, 0.985, 1.3); circ(P, 0.86, 0.9);
      stip(P, (u, v, r) => (r < 0.85 ? (0.13 + 0.3 * r) * (0.8 + 0.5 * tone(P, u, v)) * (0.8 + 0.4 * Math.sin(u * 17) * Math.sin(v * 13)) : 0), 1, 0.9, 0.85);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + P.rd() * 0.4, r = 0.28 + 0.42 * P.rd(); seed(P, Math.cos(a) * r * R, Math.sin(a) * r * R, a, 0.085 * R, 0.04 * R); }
    },
    plum(P) {
      const R = P.R, g = P.g;
      stip(P, (u, v, r) => (r > 0.92 ? 0.96 : 0), 0.8, 0.9, 1, 0.92); circ(P, 0.92, 1);
      stip(P, (u, v, r) => (r < 0.92 ? (0.2 + 0.2 * r) * (0.75 + 0.5 * tone(P, u, v)) : 0), 1, 0.85, 0.92, 0.36);
      for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU + P.rd() * 0.1; line(P, Math.cos(a) * 0.4 * R, Math.sin(a) * 0.46 * R, Math.cos(a) * (0.55 + P.rd() * 0.3) * R, Math.sin(a) * (0.6 + P.rd() * 0.3) * R, 0.6); }
      g.save(); g.rotate(-0.5); g.beginPath(); g.ellipse(0, 0, 0.27 * R, 0.37 * R, 0, 0, TAU); g.fillStyle = P.bg; g.fill(); g.fillStyle = P.ink; stroke(P, 1.4);
      g.clip(); stip(P, (u, v) => 0.55 * (0.6 + 0.6 * tone(P, u, v)), 0.7, 0.8, 0.4);
      g.beginPath(); g.ellipse(0, 0, 0.18 * R, 0.28 * R, 0, 0, TAU); stroke(P, 0.8); line(P, 0, -0.34 * R, 0, 0.34 * R, 0.8); g.restore();
    },
    apple(P) {
      const R = P.R, g = P.g;
      stip(P, (u, v, r) => (r > 0.95 ? 0.95 : 0), 0.7, 0.9, 1, 0.95); circ(P, 0.95, 1.1);
      stip(P, (u, v, r) => (r < 0.95 && r > 0.36 ? (0.09 + 0.12 * r) * (0.7 + 0.6 * tone(P, u, v)) : 0), 1, 0.8, 0.95, 0.36);
      circ(P, 0.4, 0.8, 0.3, 5.9);
      g.beginPath(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 0.2 : 0.3; g.lineTo(Math.cos(a) * r * R, Math.sin(a) * r * R * 0.95); } g.closePath(); g.fillStyle = P.bg; g.fill(); g.fillStyle = P.ink; stroke(P, 1.2);
      for (const s of [-1, 1]) seed(P, s * 0.075 * R, 0.01 * R, s * 1.2 + Math.PI / 2, 0.09 * R, 0.045 * R);
    },
    coconut(P) {
      const R = P.R;
      stip(P, (u, v, r) => (r > 0.86 ? 0.98 : 0), 0.7, 1, 1, 0.86); circ(P, 0.86, 1.2); circ(P, 0.99, 1.4);
      for (let i = 0; i < 90; i++) { const a = P.rd() * TAU, r0 = 0.88 + P.rd() * 0.05; line(P, Math.cos(a) * r0 * R, Math.sin(a) * r0 * R, Math.cos(a + 0.12) * (r0 + 0.08) * R, Math.sin(a + 0.12) * (r0 + 0.08) * R, 0.6); }
      stip(P, (u, v, r) => (r > 0.66 && r < 0.86 ? 0.07 * (0.7 + 0.6 * tone(P, u, v)) : 0), 1, 0.8, 0.86, 0.66);
      circ(P, 0.66, 1);
      stip(P, (u, v, r) => (r < 0.66 ? 0.62 * (0.6 + 0.6 * tone(P, u, v)) : 0), 0.8, 0.9, 0.66);   // the hollow, dense: the flesh reads as a pale ring between two darks
    },
  };
  function citrus(P, N, rind, pith, seeds) {
    const g = P.g, R = P.R, gap = 0.035;
    stip(P, (u, v, r) => (r > rind ? 0.92 : 0), 0.75, 0.9, 1, rind); circ(P, rind, 1); circ(P, 0.995, 1.2); circ(P, pith, 0.8);
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * TAU + gap, a1 = ((i + 1) / N) * TAU - gap, r0 = 0.07, r1 = pith - 0.015;
      g.save(); g.beginPath(); g.arc(0, 0, r1 * R, a0, a1); g.lineTo(Math.cos(a1) * r0 * R, Math.sin(a1) * r0 * R); g.arc(0, 0, r0 * R, a1, a0, true); g.closePath(); stroke(P, 1.1); g.clip();
      stip(P, (u, v, r) => (0.05 + 0.3 * r * r) * (0.75 + 0.55 * tone(P, u, v)), 1, 0.85);
      const m = (a0 + a1) / 2; for (let k = -2; k <= 2; k++) { const a = m + k * (a1 - a0) * 0.17, rs = r0 + 0.1 + (k % 2 ? 0.05 : 0); line(P, Math.cos(a) * rs * R, Math.sin(a) * rs * R, Math.cos(a) * (r1 - 0.04 - (k % 2 ? 0.1 : 0)) * R, Math.sin(a) * (r1 - 0.04 - (k % 2 ? 0.1 : 0)) * R, 0.7); }
      g.restore();
      if (seeds && i % 3 === 1) seed(P, Math.cos(m) * 0.45 * R, Math.sin(m) * 0.45 * R, m, 0.07 * R, 0.035 * R);
    }
  }

  const cache = new Map();
  function sprite(kind, type, R, k, solid) {
    const key = [kind, type, Math.round(R), k.ink, k.bg, solid ? 1 : 0].join("|");
    if (cache.has(key)) return cache.get(key);
    const S = Math.ceil(R * 2 * (type === "w" ? 1.3 : 1.04)), c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d"); g.translate(S / 2, S / 2);
    const sp = clamp(R / 42, 2.2, 7), P = { g, R, sp, dot: Math.max(0.6, sp * 0.4), k: 1.3, lw: Math.max(0.9, R / 80), inv: k.inv, ink: k.ink, bg: k.bg, rd: prng(seedOf(kind + type)) };
    if (solid) { g.fillStyle = k.bg; g.beginPath(); g.arc(0, 0, R * 0.995, 0, TAU); g.fill(); }
    g.fillStyle = k.ink; g.strokeStyle = k.ink; g.lineCap = "round"; g.lineJoin = "round";
    (type === "w" ? WHOLE : FACE)[kind](P);
    if (type === "w") { P.lw = Math.max(1, R / 60); circ(P, 0.99, 1.15); }
    const out = { c, S }; cache.set(key, out); return out;
  }
  // x, y, r in css pixels; dpr maps sprite pixels back
  function drawWhole(g, kind, x, y, r, rot, k, dpr, solid) {
    const s = sprite(kind, "w", r * dpr, k, solid), w = s.S / dpr;
    g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(s.c, -w / 2, -w / 2, w, w); g.restore();
  }
  function drawHalf(g, kind, x, y, r, angle, side, k, dpr, solid) {
    const s = sprite(kind, "f", r * dpr, k, solid), w = s.S / dpr;
    g.save(); g.translate(x, y); g.rotate(angle); g.beginPath(); g.rect(-r * 1.3, side > 0 ? 0 : -r * 1.3, r * 2.6, r * 1.3); g.clip();
    g.drawImage(s.c, -w / 2, -w / 2, w, w); g.restore();
    g.save(); g.translate(x, y); g.rotate(angle); g.strokeStyle = k.ink; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke(); g.restore();
  }
  // a blade bar between two points: butt ends, the page's ochre
  function bar(g, x1, y1, x2, y2, w, color) { g.save(); g.strokeStyle = color; g.lineWidth = w; g.lineCap = "butt"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.restore(); }
  function label(g, k, text, x, y, align = "left") { g.font = `13px ${k.mono}`; g.textAlign = align; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.lineWidth = 5; g.strokeStyle = k.bg; g.strokeText(text, x, y); g.fillStyle = k.ink; g.fillText(text, x, y); }

  // ================================ figure: the seven fruit along one arc ================================
  function figRules(cv) {
    const { g, W, H, dpr } = fit(cv), k = colours(cv), land = W / H > 1.15;
    const Wv = land ? W : H, Hv = land ? H : W, base = land ? 90 * W / 1440 : W * 0.105;
    const V = (x, y) => (land ? [x, y] : [Hv - y, x]);
    const arc = [["watermelon", 0.07, 0.74], ["coconut", 0.19, 0.5], ["orange", 0.35, 0.3], ["apple", 0.5, 0.17], ["lemon", 0.65, 0.27], ["kiwi", 0.81, 0.52], ["plum", 0.965, 0.84]];
    const at = Object.fromEntries(arc.map(([n, x, y]) => [n, [x * Wv, y * Hv, base * SIZE[n]]]));
    const [cx, cy, cr] = at.coconut, tilt = 0.6, d = [Math.sin(tilt), -Math.cos(tilt)], L = land ? 0.5 * Hv : Math.max(Wv, Hv);   // a finite blade, square ends, leaning like a "/" through the coconut
    const dir = [d[0], d[1]], nrm = [-d[1], d[0]], off = cr * 0.22;
    const sp = (px, py) => V(px, py), ang = (dx, dy) => { const [a, b] = land ? [dx, dy] : [-dy, dx]; return Math.atan2(b, a); };
    for (const side of [1, -1]) { const [x, y] = sp(cx + nrm[0] * off * side, cy + nrm[1] * off * side); drawHalf(g, "coconut", x, y, cr, ang(dir[0], dir[1]), side, k, dpr, false); }
    const [ax, ay] = sp(cx - dir[0] * L, cy - dir[1] * L), [bx, by] = sp(cx + dir[0] * L, cy + dir[1] * L);
    bar(g, ax, ay, bx, by, base * 0.5, k.spot);
    for (const [n] of arc) { if (n === "coconut") continue; const [x, y, r] = at[n], [X, Y] = sp(x, y); drawWhole(g, n, X, Y, r, 0, k, dpr, n === "watermelon"); }
    for (const [n] of arc) {
      const [x, y, r] = at[n], [X, Y] = sp(x, y), t = `${n} ${SIZE[n].toFixed(2)}`;
      if (land) { const up = n === "plum"; label(g, k, t, clamp(X + (n === "watermelon" ? 30 : 0), 8, W - 120), (up ? Y - r - 10 : Y + r + 22) + (n === "coconut" ? 14 : 0), "left"); }
      else if (X > W * 0.5) label(g, k, t, X - r - 8, Y + 5, "right"); else label(g, k, t, X + r + 10, Y + 5, "left");
    }
  }

  // ================================ figure: one fruit, a dwell ring and a flick ================================
  function figGaze(cv) {
    const { g, W, H, dpr } = fit(cv), k = colours(cv), wideSheet = W / H > 1.2;
    const R = wideSheet ? Math.min(210, H * 0.3, W * 0.17) : Math.min(W * 0.36, 190), rr = R * 1.14, cx = wideSheet ? W * 0.75 : W * 0.56, cy = wideSheet ? H * 0.46 : H * 0.5;
    drawWhole(g, "apple", cx, cy, R, 0, k, dpr, true);
    g.strokeStyle = k.ink; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.stroke();
    g.strokeStyle = k.spot; g.lineWidth = Math.max(7, R * 0.045); g.lineCap = "butt"; g.beginPath(); g.arc(cx, cy, rr, -Math.PI / 2, Math.PI); g.stroke();
    // the flick: from the left edge, across the front of the fruit, about 120px past the ring
    const y0 = wideSheet ? H * 0.36 : cy + R * 0.9, tx = cx, ty = cy + R * 0.08, len = Math.hypot(tx, ty - y0), ux = tx / len, uy = (ty - y0) / len, end = len + rr + 120, nx = -uy, ny = ux;
    g.fillStyle = k.spot; g.beginPath(); g.moveTo(0 - nx * 1.5, y0 - ny * 1.5); g.lineTo(ux * end - nx * 8, y0 + uy * end - ny * 8); g.lineTo(ux * end + nx * 8, y0 + uy * end + ny * 8); g.lineTo(nx * 1.5, y0 + ny * 1.5); g.closePath(); g.fill();
    label(g, k, "0.38 s", cx + 12, cy - rr - 12, "left");
    label(g, k, "900 to 3,200 px/s", wideSheet ? 24 : 8, wideSheet ? y0 - 18 : y0 + 24, "left");
  }

  // ================================ figure: the same throw with hands and with eyes ================================
  function figPhys(cv) {
    const { g, W, H, dpr } = fit(cv), k = colours(cv), land = W / H > 1.2, ss = H;   // the sheet is the screen; sizes are fractions of its height
    const apexY = 0.27 * H, [hx0, hx1] = land ? [0.42, 0.62] : [0.05, 0.42], [ex0, ex1] = land ? [0.68, 0.96] : [0.52, 0.95];
    const prof = (grav, r, a, b) => { const R = r * ss, rise = H + R - apexY, vy = Math.sqrt(2 * grav * H * rise), flight = (2 * vy) / (grav * H), x0 = a * W, x1 = b * W; return { R, flight, pos: t => [x0 + ((x1 - x0) * t) / flight, H + R - (vy * t - 0.5 * grav * H * t * t)] }; };
    const hands = prof(HANDS.gravity, HANDS.radius, hx0, hx1), eyes = prof(EYES.gravity, EYES.radius, ex0, ex1);
    const [ax, ay] = eyes.pos(eyes.flight / 2), [hx, hy] = hands.pos(hands.flight / 2);
    // the blade crosses the eye fruit only, and sits behind it
    const bl = 0.46 * H, tl = 0.5, bw = Math.max(30, ss * 0.07);
    bar(g, ax - Math.sin(tl) * bl, ay + Math.cos(tl) * bl, ax + Math.sin(tl) * bl, ay - Math.cos(tl) * bl, bw, k.spot);
    const ring = (p, color, w) => { g.strokeStyle = color; g.lineWidth = w; for (let t = 0; t <= p.flight + 1e-6; t += 0.25) { const [x, y] = p.pos(t); g.beginPath(); g.arc(x, y, p.R, 0, TAU); g.stroke(); } };
    ring(hands, k.ink, 1); ring(eyes, k.spot, 1.6);
    drawWhole(g, "apple", hx, hy, hands.R, 0, k, dpr, true);
    drawWhole(g, "apple", ax, ay, eyes.R, 0, k, dpr, true);
    g.strokeStyle = k.ink; g.lineWidth = 1; g.setLineDash([2, 5]); g.beginPath(); g.arc(ax, ay, eyes.R * 0.95 * EYES.hitPad, 0, TAU); g.stroke(); g.setLineDash([]);
    label(g, k, `hands, ${hands.flight.toFixed(1)} s`, hx, hy - hands.R - 16, "center");
    label(g, k, `eyes, ${eyes.flight.toFixed(1)} s`, ax - 12, ay - eyes.R * 0.95 * EYES.hitPad - 14, "right");  // clear of the blade
    cv.dataset.flight = `${hands.flight.toFixed(2)} ${eyes.flight.toFixed(2)}`;
  }

  const figs = [["pfig-rules", figRules], ["pfig-gaze", figGaze], ["pfig-phys", figPhys]].map(([id, fn]) => [$(id), fn]).filter(([el]) => el);
  let figTimer = 0;
  const drawFigs = () => figs.forEach(([el, fn]) => fn(el));
  const redrawSoon = () => { clearTimeout(figTimer); figTimer = setTimeout(drawFigs, 60); };
  figs.forEach(([el]) => new ResizeObserver(redrawSoon).observe(el));
  document.addEventListener("themechange", () => { cache.clear(); drawFigs(); liveTheme(); });
  requestAnimationFrame(drawFigs);

  // ================================ the playable cut ================================
  const cv = $("pcut");
  let liveTheme = () => {};
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const playBtn = $("pcut-play"), sweepBtn = $("pcut-sweep"), anyBtn = $("pcut-any"), touchBtn = $("pcut-touch"), score = $("pcut-score"), say = $("pcut-say");

  class Blade {   // src/blade.js, cut down
    constructor() { this.minSpeed = 1; this.points = []; this.pos = null; this.active = false; this.swipe = 0; this.lastOn = -1; this.v = 0; this.vt = 0; }
    add(x, y, t) {
      const prev = this.pos; this.pos = { x, y, t };
      if (!prev || t - prev.t > 0.25) { this.active = false; this.points.push({ x, y, t, on: false }); return null; }
      const dt = Math.max(t - prev.t, 1 / 240), speed = Math.hypot(x - prev.x, y - prev.y) / dt;
      this.v = speed; this.vt = t;
      const on = speed >= (this.active ? this.minSpeed * RULE.hold : this.minSpeed);
      if (on && !this.active && t - this.lastOn > 0.12) this.swipe++;
      this.active = on; if (on) this.lastOn = t;
      if (on && this.points.length) this.points[this.points.length - 1].on = true;
      this.points.push({ x, y, t, on });
      return on ? { ax: prev.x, ay: prev.y, bx: x, by: y } : null;
    }
    swipeEnded(t) { return !this.active && this.lastOn > 0 && t - this.lastOn > 0.12; }
    trim(t) {
      const cut = t - RULE.trailMs / 1000;
      while (this.points.length > 2 && this.points[0].t < cut) this.points.shift();
      if (this.points.length && t - this.points[this.points.length - 1].t > RULE.trailMs / 1000) this.points.length = 0;
    }
    lose() { this.pos = null; this.active = false; this.points.length = 0; }
  }
  const segHit = (ax, ay, bx, by, cx, cy, r) => {
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L > 0 ? clamp(((cx - ax) * dx + (cy - ay) * dy) / L, 0, 1) : 0;
    return (ax + t * dx - cx) ** 2 + (ay + t * dy - cy) ** 2 <= r * r;
  };

  let W = 600, H = 340, dpr = 1, base = 22, g = 400, K = colours(cv);
  let fruits = [], halves = [], bits = [], popups = [], nextWave = 1e9, time = 0, cuts = 0, drops = 0, engaged = false, phase = "open", settle = false;
  const mouse = new Blade(), kb = new Blade(), blades = [mouse, kb], rec = new Map();
  let any = false, aimY = 0.54, aimShown = false, sweep = null, sweepDir = 1;
  const short = () => Math.min(W, H), setSpeeds = () => { for (const b of blades) b.minSpeed = any ? 0 : RULE.start * short(); };
  const difficulty = () => clamp(time / 150, 0, 1);
  const pick = () => { let u = Math.random() * KINDS.reduce((s, n) => s + WEIGHT[n], 0); for (const n of KINDS) { u -= WEIGHT[n]; if (u <= 0) return n; } return KINDS[0]; };
  const orangeR = () => Math.min(0.36 * H, 0.3 * W);
  function launch(delay = 0) {
    const kind = pick(), r = base * SIZE[kind], y0 = H + r, top = rnd(0.12, 0.42) * H, vy = -Math.sqrt(2 * g * (y0 - top)), flight = (2 * -vy) / g, x0 = rnd(0.14, 0.86) * W;
    const xEnd = clamp(x0 + rnd(-0.3, 0.3) * W, 0.12 * W, 0.88 * W);
    fruits.push({ kind, r, x: x0, y: y0, vx: (xEnd - x0) / flight, vy, rot: rnd(0, 6.28), vr: rnd(-2.5, 2.5), wait: delay, cut: false });
  }
  function wave() {
    const d = difficulty(), n = Math.floor(rnd(2, Math.max(2, Math.round(lerp(HANDS.perWave[0], HANDS.perWave[1], d))) + 1)), burst = Math.random() < 0.5;
    for (let i = 0; i < n; i++) launch(burst ? rnd(0, 0.12) : i * rnd(0.22, 0.4));
  }
  function cutFruit(f, angle, blade) {
    f.cut = true; cuts++;
    const nx = -Math.sin(angle), ny = Math.cos(angle), sep = H * 0.22, tx = Math.cos(angle) * H * 0.12, ty = Math.sin(angle) * H * 0.12;
    for (const side of [1, -1]) halves.push({ kind: f.kind, r: f.r, x: f.x, y: f.y, a: angle, side, spin: 0, vr: side * rnd(1.5, 4), vx: f.vx * 0.6 + side * nx * sep + tx, vy: Math.min(f.vy, 0) * 0.4 + side * ny * sep + ty - H * 0.08, age: 0 });
    for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1, s = rnd(0.1, 0.55) * H, a = angle + side * Math.PI / 2 + rnd(-0.9, 0.9); bits.push({ x: f.x, y: f.y, vx: Math.cos(a) * s + tx, vy: Math.sin(a) * s + ty, life: rnd(0.35, 0.8), age: 0, r: rnd(f.r * 0.04, f.r * 0.1) }); }
    if (f.still) { phase = "play"; engaged = true; nextWave = running ? 0.8 : 1e9; settle = !running; playBtn.hidden = false; playBtn.textContent = running ? "Pause" : "Play"; }   // the first cut starts the game
    const s = rec.get(blade);
    if (s && s.swipe === blade.swipe) { s.n++; s.x = f.x; s.y = f.y; } else rec.set(blade, { swipe: blade.swipe, n: 1, x: f.x, y: f.y });
    update();
  }
  function slice(seg, blade) { for (const f of fruits) if (!f.cut && f.wait <= 0 && segHit(seg.ax, seg.ay, seg.bx, seg.by, f.x, f.y, f.r * 0.95)) cutFruit(f, Math.atan2(seg.by - seg.ay, seg.bx - seg.ax), blade); }
  function update() { score.textContent = `Score ${cuts}  Dropped ${drops}`; cv.dataset.cuts = cuts; cv.dataset.drops = drops; }
  function openStage() {   // no waves: one whole orange waits to be cut
    fruits = [{ kind: "orange", r: orangeR(), x: 0.66 * W, y: 0.54 * H, vx: 0, vy: 0, rot: 0, vr: 0, wait: 0, cut: false, still: true }];
    halves = []; bits = []; popups = []; rec.clear(); blades.forEach(b => b.lose());
    cuts = 0; drops = 0; time = 0; nextWave = 1e9; engaged = false; phase = "open"; sweep = null; settle = false; playBtn.hidden = true; update();
  }

  function advance(dt) {   // fruit, halves and juice only
    for (const f of fruits) {
      if (f.still) continue;
      if (f.wait > 0) { f.wait -= dt; continue; }
      f.vy += g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
      if (f.vy > 0 && f.y - f.r > H && !f.cut) { f.cut = true; if (engaged) { drops++; update(); } }   // nothing counts as dropped before the first cut
    }
    fruits = fruits.filter(f => !f.cut);
    for (const h of halves) { h.age += dt; h.vy += g * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.spin += h.vr * dt; }
    halves = halves.filter(h => h.y - h.r < H + 40 && h.age < 6);
    for (const p of bits) { p.age += dt; p.vy += g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; }
    bits = bits.filter(p => p.age < p.life);
    for (const p of popups) p.age += dt;
    popups = popups.filter(p => p.age < 1.3);
  }
  function step(dt, now) {
    if (phase === "play") { time += dt; nextWave -= dt; }
    if (nextWave <= 0 && (fruits.filter(f => !f.cut).length < 2 || nextWave < -1.2)) { wave(); nextWave = lerp(HANDS.interval[0], HANDS.interval[1], difficulty()) * rnd(0.85, 1.15); }
    advance(dt);
    if (sweep) {   // a keyboard sweep is a scripted stroke through the same blade rule
      const q = clamp((now - sweep.t0) / sweep.dur, 0, 1), seg = kb.add(sweep.from + (sweep.to - sweep.from) * q, sweep.y, now);
      if (seg) slice(seg, kb); if (q >= 1) sweep = null;
    }
    combos(now);
  }
  function combos(now) {
    for (const b of blades) {
      b.trim(now); const s = rec.get(b);
      if (s && (b.swipe !== s.swipe || b.swipeEnded(now))) { rec.delete(b); if (s.n >= 3) { popups.push({ text: `${s.n} fruit combo`, x: s.x, y: s.y, age: 0 }); cuts += s.n; update(); } }
    }
  }

  function drawTrail(b, now) {
    const on = b.points.filter(p => p.on && p.t >= now - RULE.trailMs / 1000);
    if (b.points.length > 1) { ctx.strokeStyle = K.dim; ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); b.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); ctx.setLineDash([]); }
    for (let i = 1; i < on.length; i++) { ctx.strokeStyle = K.spot; ctx.lineCap = "butt"; ctx.lineWidth = 2 + 11 * (i / on.length); ctx.beginPath(); ctx.moveTo(on[i - 1].x, on[i - 1].y); ctx.lineTo(on[i].x, on[i].y); ctx.stroke(); }
    if (b.pos && now - b.pos.t < 1.2) { ctx.strokeStyle = b.active ? K.spot : K.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.pos.x, b.pos.y, 7, 0, TAU); ctx.stroke(); }
  }
  function drawMeter(now) {
    const s = short(), bw = Math.min(210, W * 0.42), x = 34, y = H - 38, vmax = 2, v = Math.max(0, ...blades.map(b => (now - b.vt < 0.12 ? b.v / s : 0)));
    ctx.font = `13px ${K.mono}`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ctx.fillStyle = K.ink;
    ctx.fillText(any ? "any speed cuts" : `speed ${v.toFixed(2)}`, x, y - 14);
    ctx.strokeStyle = K.ink; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y - 8.5, bw, 9);
    ctx.fillStyle = blades.some(b => b.active) ? K.spot : K.ink; ctx.fillRect(x + 1, y - 7, Math.min(1, v / vmax) * (bw - 1), 8);
    for (const [val, txt, al] of [[RULE.start * RULE.hold, "0.41", "right"], [RULE.start, "0.75", "left"]]) {
      const tx = x + 0.5 + (val / vmax) * bw; ctx.fillStyle = K.ink; ctx.fillRect(tx - 0.5, y - 13, 1.5, 17); ctx.textAlign = al; ctx.fillText(txt, tx + (al === "left" ? 4 : -4), y + 17); ctx.textAlign = "left";
    }
  }
  function drawGuide() {   // the dashed diagonal through the waiting orange
    const f = fruits.find(q => q.still && !q.cut); if (!f) return;
    const sx = f.x - f.r * 1.35, sy = f.y + f.r * 0.55, ex = f.x + f.r * 1.2, ey = f.y - f.r * 0.6;
    ctx.strokeStyle = K.spot; ctx.lineWidth = 2.5; ctx.setLineDash([12, 9]); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = K.spot; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, TAU); ctx.fill();
    ctx.font = `15px ${K.mono}`; ctx.textBaseline = "alphabetic"; const t = "drag through it, fast", left = sx - 200 < 10, tx = left ? 10 : sx + 10;
    ctx.textAlign = left ? "left" : "right"; ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = K.bg; const ty = left ? sy + 32 : sy - 18; ctx.strokeText(t, tx, ty); ctx.fillStyle = K.ink; ctx.fillText(t, tx, ty); ctx.textAlign = "left";
  }
  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = K.bg; ctx.fillRect(0, 0, W, H);
    for (const f of fruits) if (f.wait <= 0) drawWhole(ctx, f.kind, f.x, f.y, f.r, 0, K, dpr, true);
    for (const h of halves) drawHalf(ctx, h.kind, h.x, h.y, h.r, h.a + h.spin, h.side, K, dpr, true);
    ctx.fillStyle = K.spot; for (const p of bits) { ctx.globalAlpha = 1 - p.age / p.life; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, p.r), 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
    drawGuide();
    for (const b of blades) drawTrail(b, now);
    if (aimShown) { ctx.strokeStyle = K.ink; ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(14, aimY * H); ctx.lineTo(W - 14, aimY * H); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = K.spot; ctx.fillRect(10, aimY * H - 6, 6, 12); }
    for (const p of popups) { ctx.globalAlpha = 1 - p.age / 1.3; ctx.fillStyle = K.spot; ctx.font = "800 28px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(p.text.toUpperCase(), clamp(p.x, 110, W - 110), p.y - p.age * 30); ctx.textAlign = "left"; }
    ctx.globalAlpha = 1; drawMeter(now);
  }
  const redraw = () => { const t = performance.now() / 1000; for (const b of blades) b.trim(t); draw(t); };

  let running = false, visible = false, raf = 0, last = 0;
  const frame = ms => { raf = 0; const now = ms / 1000, dt = Math.min(now - last, 1 / 30); last = now; step(dt, now); draw(now); if (running && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  const kick = () => { if (running && visible && !document.hidden && !raf) { last = performance.now() / 1000; raf = requestAnimationFrame(frame); } };
  function setRunning(on) {
    running = on; playBtn.textContent = on ? "Pause" : "Play";
    if (on) { say.textContent = ""; if (phase === "play" && nextWave > 1e8) nextWave = 0.8; kick(); }
    else { cancelAnimationFrame(raf); raf = 0; redraw(); if (phase === "play") say.textContent = `Paused. Score ${cuts}, dropped ${drops}.`; }
  }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); else { cancelAnimationFrame(raf); raf = 0; } }, { threshold: 0.2 }).observe(cv);
  document.addEventListener("visibilitychange", kick);

  function size() {
    const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(200, r.width); H = Math.max(200, r.height); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    base = short() * 0.10; g = H * HANDS.gravity; setSpeeds(); K = colours(cv); cache.clear();
    if (phase === "open") openStage(); else if (running) { fruits = []; halves = []; }
    redraw();
  }
  new ResizeObserver(size).observe(cv);
  liveTheme = () => { K = colours(cv); if (!running) redraw(); };

  const where = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };
  cv.addEventListener("pointermove", e => {
    if (!running && phase !== "open") return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of list.length ? list : [e]) { const [x, y] = where(ev), t = ev.timeStamp / 1000, seg = mouse.add(x, y, t); if (seg) slice(seg, mouse); }
    if (!running) { if (settle) { settle = false; for (let i = 0; i < 12; i++) advance(1 / 30); } redraw(); }
  });
  cv.addEventListener("pointerleave", () => mouse.lose());
  cv.addEventListener("pointercancel", () => mouse.lose());
  cv.addEventListener("keydown", e => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { aimY = clamp(aimY + (e.key === "ArrowUp" ? -0.07 : 0.07), 0.06, 0.94); aimShown = true; if (!running) redraw(); e.preventDefault(); }
    else if (e.key === " " || e.key === "Enter") { doSweep(); e.preventDefault(); }
  });
  function doSweep() {
    aimShown = true; const from = sweepDir > 0 ? -10 : W + 10, to = sweepDir > 0 ? W + 10 : -10; sweepDir *= -1; kb.lose();
    if (!running && phase === "open") {   // reduced motion, before the first cut: one scripted stroke, played at once
      const t0 = performance.now() / 1000; for (let i = 0; i <= 30; i++) { const seg = kb.add(from + ((to - from) * i) / 30, aimY * H, t0 + i * 0.015); if (seg) slice(seg, kb); }
      if (settle) { settle = false; for (let i = 0; i < 12; i++) advance(1 / 30); } kb.lose(); redraw(); return;
    }
    if (!running) setRunning(true);
    sweep = { t0: performance.now() / 1000, dur: 0.45, y: aimY * H, from, to }; kick();
  }
  playBtn.addEventListener("click", () => setRunning(!running));
  sweepBtn.addEventListener("click", doSweep);
  anyBtn.addEventListener("click", () => { any = !any; anyBtn.setAttribute("aria-pressed", String(any)); setSpeeds(); });
  touchBtn.addEventListener("click", () => { const on = touchBtn.getAttribute("aria-pressed") !== "true"; touchBtn.setAttribute("aria-pressed", String(on)); cv.style.touchAction = on ? "none" : ""; });

  size(); update();
  if (!still.matches) { running = true; kick(); }
  cv.pulp = { get fruits() { return fruits; }, get running() { return running; }, get phase() { return phase; }, get engaged() { return engaged; }, mouse, kb };   // for the page tests
})();
