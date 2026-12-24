/* Robot arm story. Everything numeric comes from my_robot: the URDF chain and the fitted calibration (physical_play/kinematics.py,
   calibration/arm_calibration.yaml), the touches (calibration/fk_observations.yaml), the homography (calibration/camera_calibration.yaml),
   the vision thresholds (vision_training/utils.py), the taught cells (config.yaml). The IK below is a line-by-line port of SO101Arm.ik
   and reach; tests/robot-ik.test.mjs style checks against the Python outputs were run once, see plans/articles/robot-facts.md. */
(function () {
  "use strict";
  const TAU = Math.PI * 2, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ====================================================================================== kinematics (port of kinematics.py)
  const ARM = ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex"];
  const URDF = [
    ["shoulder_pan", [38.8353, 0, 62.4], [3.14159, 0, -3.14159]],
    ["shoulder_lift", [-30.3992, -18.2778, -54.2], [-1.5708, -1.5708, 0]],
    ["elbow_flex", [-112.57, -28, 0], [0, 0, 1.5708]],
    ["wrist_flex", [-134.9, 5.2, 0], [0, 0, -1.5708]],
    ["wrist_roll", [0, -61.1, 18.1], [1.5708, 0.0486795, 3.14159]],
  ];
  const TIP = [[-7.9, -0.218121, -98.1274], [0, 3.14159, 0]];
  const LIMIT = { shoulder_pan: 110, shoulder_lift: 100, elbow_flex: 96.8, wrist_flex: 95 };
  // arm_calibration.yaml, 2026-09-28
  const CAL = { off: { shoulder_pan: 0, shoulder_lift: -2.217, elbow_flex: -5.667, wrist_flex: -4.742 }, base: [138.48, -153.04, -3.45, 89.45], tipCorr: [0.55, -3.09, -2.12], roll: -2.77 };

  const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[i * 4 + k] * b[k * 4 + j]; o[i * 4 + j] = s; } return o; };
  const rot = (r, p, y) => {   // R = Rz(y) Ry(p) Rx(r)
    const cr = Math.cos(r), sr = Math.sin(r), cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y);
    const rx = [1, 0, 0, 0, cr, -sr, 0, sr, cr], ry = [cp, 0, sp, 0, 1, 0, -sp, 0, cp], rz = [cy, -sy, 0, sy, cy, 0, 0, 0, 1];
    const m3 = (a, b) => { const o = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]; return o; };
    return m3(rz, m3(ry, rx));
  };
  const tf = (t, R) => [R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2], 0, 0, 0, 1];
  const ORIGINS = URDF.map(([n, xyz, rpy]) => [n, tf(xyz, rot(...rpy))]);
  const TABLE_FROM_BASE = tf(CAL.base.slice(0, 3), rot(0, 0, CAL.base[3] * D2R));
  const rigidInv = m => { const R = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], t = [m[3], m[7], m[11]];
    return tf([-(R[0] * t[0] + R[1] * t[1] + R[2] * t[2]), -(R[3] * t[0] + R[4] * t[1] + R[5] * t[2]), -(R[6] * t[0] + R[7] * t[1] + R[8] * t[2])], R); };

  /* joints: degrees in lerobot units. Returns the tip, the wrist-flex axis and every joint frame position (table mm) */
  function fk(j) {
    let m = TABLE_FROM_BASE, wrist = null; const pts = [[m[3], m[7], m[11]]];
    for (const [name, o] of ORIGINS) {
      m = mul(m, o); pts.push([m[3], m[7], m[11]]);
      if (name === "wrist_flex") wrist = [m[3], m[7], m[11]];
      const q = (j[name] !== undefined ? j[name] : name === "wrist_roll" ? CAL.roll : 0) + (CAL.off[name] || 0);
      m = mul(m, tf([0, 0, 0], rot(0, 0, q * D2R)));
    }
    const t = mul(m, tf(TIP[0], rot(...TIP[1]))), c = CAL.tipCorr;
    const tip = [t[3] + t[0] * c[0] + t[1] * c[1] + t[2] * c[2], t[7] + t[4] * c[0] + t[5] * c[1] + t[6] * c[2], t[11] + t[8] * c[0] + t[9] * c[1] + t[10] * c[2]];
    pts.push(tip);
    return { tip, wrist, pts };
  }

  function solve(a, b) {   // small Gauss elimination with pivoting
    const n = b.length, m = a.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
      [m[c], m[p]] = [m[p], m[c]];
      for (let r = c + 1; r < n; r++) { const f = m[r][c] / m[c][c]; for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = m[r][n]; for (let k = r + 1; k < n; k++) s -= m[r][k] * x[k]; x[r] = s / m[r][r]; }
    return x;
  }
  /* Levenberg-Marquardt with numeric Jacobian and box limits by clipping: least_squares() of kinematics.py. `trace` collects the accepted guesses */
  function lsq(residual, x0, lo, hi, iters, trace) {
    const n = x0.length, clip = x => x.map((v, i) => clamp(v, lo[i], hi[i]));
    let x = clip(x0), r = residual(x), cost = r.reduce((s, v) => s + v * v, 0), lam = 1e-3;
    if (trace) trace.push(x.slice());
    for (let it = 0; it < iters; it++) {
      const jac = [];   // jac[i] = column i
      for (let i = 0; i < n; i++) { const xd = x.slice(); xd[i] += 1e-5; const rd = residual(xd); jac.push(rd.map((v, k) => (v - r[k]) / 1e-5)); }
      const A = jac.map(ci => jac.map(cj => ci.reduce((s, v, k) => s + v * cj[k], 0))), g = jac.map(ci => ci.reduce((s, v, k) => s + v * r[k], 0));
      let xn, rn, cn;
      for (;;) {
        const M = A.map((row, i) => row.map((v, j) => v + (i === j ? lam * (A[i][i] + 1e-9) : 0)));
        const step = solve(M, g.map(v => -v)); xn = clip(x.map((v, i) => v + step[i])); rn = residual(xn); cn = rn.reduce((s, v) => s + v * v, 0);
        if (cn < cost) break;
        lam *= 4; if (lam > 1e10) return [x, r];
      }
      const conv = cost - cn < 1e-12 * (1 + cost) || Math.max(...xn.map((v, i) => Math.abs(v - x[i]))) < 1e-9;
      x = xn; r = rn; cost = cn; lam = Math.max(lam / 3, 1e-12);
      if (trace) trace.push(x.slice());
      if (conv) break;
    }
    return [x, r];
  }
  const dict = q => ({ shoulder_pan: q[0], shoulder_lift: q[1], elbow_flex: q[2], wrist_flex: q[3] });

  function ik(target, tiltDeg, seed) {
    const bx = CAL.base[0], by = CAL.base[1];
    let rx = target[0] - bx, ry = target[1] - by; const rn = Math.hypot(rx, ry) + 1e-9; rx /= rn; ry /= rn;
    const want = tiltDeg * D2R;
    const residual = q => {
      const { tip, wrist } = fk(dict(q)), dx = tip[0] - wrist[0], dy = tip[1] - wrist[1], dz = tip[2] - wrist[2];
      const tilt = Math.atan2(dx * rx + dy * ry, -dz);
      return [tip[0] - target[0], tip[1] - target[1], tip[2] - target[2], 30 * (tilt - want)];   // position wins, tilt only roughly
    };
    const lo = ARM.map(n => -LIMIT[n] - CAL.off[n]), hi = ARM.map(n => LIMIT[n] - CAL.off[n]);
    let seeds;
    if (seed) seeds = [ARM.map(n => seed[n])];
    else {
      const inv = rigidInv(TABLE_FROM_BASE), lx = inv[0] * target[0] + inv[1] * target[1] + inv[2] * target[2] + inv[3], ly = inv[4] * target[0] + inv[5] * target[1] + inv[6] * target[2] + inv[7];
      const pan = -Math.atan2(ly, lx) * R2D - CAL.off.shoulder_pan;
      seeds = [[0, 0, 60], [-40, 40, 60], [30, -30, 60]].map(s => [pan, ...s]);
    }
    let best = null;
    for (const s of seeds) {
      const trace = [], [q, r] = lsq(residual, s, lo, hi, 100, trace), c = r.reduce((a, v) => a + v * v, 0);
      if (!best || c < best.c) best = { q, r, c, trace };
    }
    return { joints: dict(best.q), err: Math.hypot(best.r[0], best.r[1], best.r[2]), trace: best.trace.map(dict) };
  }
  /* prefers a vertical gripper and tilts outward only as far as needed; a failure returns the last attempt, flagged */
  function reach(target, seed, tilts = [0, 10, 20, 30, 40, 50], tol = 1) {
    let last;
    for (const t of tilts) { const s = ik(target, t, seed); last = { ...s, tilt: t }; if (s.err <= tol) return { ...last, ok: true }; }
    return { ...last, ok: false };
  }

  if (typeof module !== "undefined") module.exports = { fk, ik, reach, CAL, ARM };
  if (typeof document === "undefined") return;

  // ====================================================================================== page helpers
  const $ = id => document.getElementById(id);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const nf = n => n.toLocaleString("en-GB");
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1).replace("-", "\u2212");
  const pal = el => { const c = getComputedStyle(el), v = n => c.getPropertyValue(n).trim(); return { ink: v("--ink"), bg: v("--bg"), spot: v("--spot"), dim: v("--ink-3"), line: v("--line-2"), mono: v("--mono") || "ui-monospace, Menlo, monospace" }; };
  function fit(cv) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(1, r.width), H = Math.max(1, r.height);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    return { g, W, H };
  }
  const prng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const redraws = [];   // every drawing that depends on size or paper
  const watch = (el, fn) => { redraws.push(fn); if (window.ResizeObserver) new ResizeObserver(() => fn()).observe(el); };
  document.addEventListener("themechange", () => redraws.forEach(f => f()));
  const hatchDef = (id, step = 6, w = 1.6) => `<defs><pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${step}" stroke="var(--ink)" stroke-width="${w}"/></pattern></defs>`;

  // ====================================================================================== sheet 1: two tokens, stippled and hatched
  function puck() {
    const cv = $("rb-puck"); if (!cv) return;
    const { g, W, H } = fit(cv), P = pal(cv), rnd = prng(11);
    const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    g.fillStyle = P.ink; g.strokeStyle = P.ink; g.lineCap = "butt";
    function token(cx, cy, R, mode) {
      const k = 0.3, T = R * 0.2, top = cy;                                   // top face ellipse centre, wall height
      const inTop = (x, y) => ((x - cx) / R) ** 2 + ((y - top) / (R * k)) ** 2 <= 1;
      const sp = Math.max(3.2, R / 42);
      // cast shadow on the table, to the right and low
      for (let y = top + T - R * .06; y < top + T + R * .3; y += sp * .8) for (let x = cx - R * .2; x < cx + R * 1.5; x += sp * .8) {
        const u = (x - (cx + R * .45)) / (R * 1.05), v = (y - (top + T + R * .1)) / (R * .2), d = u * u + v * v; if (d > 1) continue;
        if (rnd() < .3 * (1 - d) * (1 - d)) dot(x + (rnd() - .5) * sp, y + (rnd() - .5) * sp, sp * .2);
      }
      // wall: from the top ellipse's lower half down by T
      g.save(); g.beginPath(); g.ellipse(cx, top, R, R * k, 0, 0, Math.PI); g.lineTo(cx - R, top + T); g.ellipse(cx, top + T, R, R * k, 0, Math.PI, 0, true); g.closePath(); g.clip();
      if (mode === "dots") {
        for (let y = top; y < top + T + R * k; y += sp * .75) for (let x = cx - R; x < cx + R; x += sp * .75) { const d = .55 + .4 * ((x - cx) / R + 1) / 2; if (rnd() < d) dot(x + (rnd() - .5) * sp, y + (rnd() - .5) * sp, sp * .28); }
      } else { g.lineWidth = 1.4; for (let x = cx - R; x < cx + R; x += sp * .9) { g.beginPath(); g.moveTo(x, top); g.lineTo(x, top + T + R * k); g.stroke(); } }
      g.restore();
      // top face
      if (mode === "dots") {
        for (let y = top - R * k; y < top + R * k; y += sp * .85) for (let x = cx - R; x < cx + R; x += sp * .85) {
          if (!inTop(x, y)) continue;
          const u = (x - cx) / R, v = (y - top) / (R * k), d = .08 + .26 * Math.max(0, (u * .6 + v * .5 + 1) / 2) ** 1.5 + (u * u + v * v > .8 ? .35 : 0);
          if (rnd() < d) dot(x + (rnd() - .5) * sp, y + (rnd() - .5) * sp, sp * .24);
        }
      } else {
        g.save(); g.beginPath(); g.ellipse(cx, top, R, R * k, 0, 0, TAU); g.clip(); g.lineWidth = 1.2;
        for (let s = -R * 2; s < R * 2; s += sp * 1.3) { g.beginPath(); g.moveTo(cx + s - R * k, top + R * k); g.lineTo(cx + s + R * k, top - R * k); g.stroke(); } g.restore();
      }
      g.lineWidth = 1.6; g.beginPath(); g.ellipse(cx, top, R, R * k, 0, 0, TAU); g.stroke();
      g.beginPath(); g.ellipse(cx, top + T, R, R * k, 0, 0, Math.PI); g.stroke();
      g.beginPath(); g.moveTo(cx - R, top); g.lineTo(cx - R, top + T); g.moveTo(cx + R, top); g.lineTo(cx + R, top + T); g.stroke();
    }
    const R = Math.min(W * .3, H * .27);
    token(W * .56, H * .3, R * .66, "hatch");           // the robot's, behind
    token(W * .42, H * .62, R, "dots");                 // mine, in front
    g.font = "13px " + P.mono; g.fillStyle = P.ink; g.textBaseline = "alphabetic"; g.lineWidth = 1; g.strokeStyle = P.ink;
    const lab = (txt, x, y, x2, y2) => { const w = g.measureText(txt).width; x = Math.min(x, W - w - 6); g.beginPath(); g.moveTo(x2, y2); g.lineTo(x + w / 2, y + 5); g.stroke(); g.fillText(txt, x, y); };
    lab("[purple: the robot's]", W * .56 + R * .66 + 16, H * .14, W * .56 + R * .42, H * .24);
    lab("[green: mine]", W * .42 + R * 1.02, H * .52, W * .42 + R * .8, H * .6);
  }
  watch($("rb-puck") || document.body, puck);

  // ====================================================================================== sheet 3: photo to grid, with the thresholds of vision_training/utils.py
  const GREEN = { lo: [35, 60, 50], hi: [90, 255, 230] }, PURPLE = { lo: [125, 100, 40], hi: [165, 255, 255] };   // OpenCV HSV, utils.py lines 45 and 50
  const AREA = [1500, 8000], BW = 700, BH = 600, ROWS = 6, COLS = 7, GRAY = 140;
  const QUAD = [[236, 172], [1046, 138], [1104, 858], [148, 806]];   // where the painted board stands in the 1280 x 960 frame: TL, TR, BR, BL
  const solve8 = (src, dst) => {   // homography src -> dst from four pairs (8 equations)
    const A = [], b = [];
    for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
    const h = solve(A, b); return [...h, 1];
  };
  const proj = (h, x, y) => { const w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  const hsv = (r, g, b) => {   // OpenCV scale: H 0..179, S and V 0..255
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
    if (d) h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    if (h < 0) h += 360; return [h / 2, mx ? d / mx * 255 : 0, mx];
  };
  const inR = (c, R) => c[0] >= R.lo[0] && c[0] <= R.hi[0] && c[1] >= R.lo[1] && c[1] <= R.hi[1] && c[2] >= R.lo[2] && c[2] <= R.hi[2];
  const cellName = (c, r) => String.fromCharCode(65 + c) + (r + 1);

  const vis = { seed: 3, glare: false, rule: true, m: null, glareAt: null, res: null };
  function position(seed) {   // a legal, unfinished position: 9 to 15 tokens, nobody has four in a row
    const rnd = prng(seed * 7919 + 13), win = (m, p) => { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { let ok = true; for (let i = 0; i < 4 && ok; i++) { const y = r + i * dr, x = c + i * dc; ok = y >= 0 && y < ROWS && x >= 0 && x < COLS && m[y][x] === p; } if (ok) return true; } return false; };
    for (;;) {
      const m = Array.from({ length: ROWS }, () => new Array(COLS).fill(0)), n = 9 + Math.floor(rnd() * 7); let p = 1, ok = true;
      for (let i = 0; i < n && ok; i++) { const cols = [...Array(COLS).keys()].filter(c => m[0][c] === 0); let tries = 0, done = false; while (!done && tries++ < 20) { const c = cols[Math.floor(rnd() * cols.length)]; let r = ROWS - 1; while (m[r][c]) r--; m[r][c] = p; if (win(m, p)) m[r][c] = 0; else done = true; } ok = done; p = 3 - p; }
      if (ok && Math.max(...m.map((row, r) => row.every(v => !v) ? 0 : ROWS - r)) <= 5) return m;
    }
  }
  function glareCell(m, rnd) {   // a cell with exactly one empty cell under it, in a column that is not full
    const opts = []; for (let c = 0; c < COLS; c++) { let r = ROWS - 1; while (r >= 0 && m[r][c]) r--; if (r - 1 >= 0) opts.push([r - 1, c]); }
    return opts[Math.floor(rnd() * opts.length)];
  }
  function paintPhoto() {   // the stand-in: every pixel of the 1280 x 960 frame is looked up in board coordinates, so the board is truly in perspective
    const w = 1280, h = 960, img = new ImageData(w, h), d = img.data, hi = solve8(QUAD, [[0, 0], [BW, 0], [BW, BH], [0, BH]]), m = vis.m, gl = vis.glare ? vis.glareAt : null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = hi[6] * x + hi[7] * y + hi[8], X = (hi[0] * x + hi[1] * y + hi[2]) / q, Y = (hi[3] * x + hi[4] * y + hi[5]) / q, o = (y * w + x) * 4, nz = ((x * 73856093) ^ (y * 19349663)) & 15;
      let r = 20, g = 22, b = 26;                                              // the dark room
      if (X >= 0 && X < BW && Y >= 0 && Y < BH) {
        const c = Math.floor(X / 100), rr = Math.floor(Y / 100), dx = X - 100 * c - 50, dy = Y - 100 * rr - 50, dd = Math.hypot(dx, dy), shade = 1 - .16 * ((x - 640) ** 2 + (y - 480) ** 2) / (640 * 640 + 480 * 480) * 2;
        const lit = 215 - 26 * X / BW; r = g = lit; b = lit + 8;                  // the lit board
        if (dd < 41) { const t = m[rr][c];
          if (!t) { r = g = b = 52 + (dd > 36 ? 20 : 0); }
          else { const k = dd > 35 ? .66 : .8 + .2 * (1 - (dx + dy + 76) / 152); [r, g, b] = t === 1 ? [40 * k, 172 * k, 72 * k] : [142 * k, 56 * k, 178 * k]; } }
        if (gl) { const gx = X - (100 * gl[1] + 50), gy = Y - (100 * gl[0] + 50), a = Math.max(0, 1 - Math.hypot(gx, gy) / 62); if (a > 0) { const t = Math.min(1, a * 1.7); r = r * (1 - t) + 108 * t; g = g * (1 - t) + 226 * t; b = b * (1 - t) + 128 * t; } }
        r *= shade; g *= shade; b *= shade;
      }
      d[o] = r + nz - 8; d[o + 1] = g + nz - 8; d[o + 2] = b + nz - 8; d[o + 3] = 255;
    }
    return img;
  }
  function analyse(img) {
    const w = img.width, h = img.height, d = img.data;
    let a = [0, 0, 1e9], c = [0, 0, -1e9], b = [0, 0, 1e9], e = [0, 0, -1e9], bright = 0;   // x+y smallest and largest, y-x smallest and largest
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; if (.299 * d[o] + .587 * d[o + 1] + .114 * d[o + 2] <= GRAY) continue; bright++;
      const s = x + y, df = y - x; if (s < a[2]) a = [x, y, s]; if (s > c[2]) c = [x, y, s]; if (df < b[2]) b = [x, y, df]; if (df > e[2]) e = [x, y, df]; }
    if (bright < w * h * .1) return null;                                                     // the real code wants more than 10% of the frame
    const corners = [a, b, c, e].map(p => [p[0], p[1]]);                                     // TL, TR, BR, BL as in get_board_corners
    const hi = solve8([[0, 0], [BW, 0], [BW, BH], [0, BH]], corners), warp = new ImageData(BW, BH), wd = warp.data, mg = new Uint8Array(BW * BH), mp = new Uint8Array(BW * BH);
    for (let Y = 0; Y < BH; Y++) for (let X = 0; X < BW; X++) {
      const [u, v] = proj(hi, X + .5, Y + .5), sx = clamp(Math.round(u), 0, w - 1), sy = clamp(Math.round(v), 0, h - 1), so = (sy * w + sx) * 4, o = (Y * BW + X) * 4;
      wd[o] = d[so]; wd[o + 1] = d[so + 1]; wd[o + 2] = d[so + 2]; wd[o + 3] = 255;
      const hv = hsv(d[so], d[so + 1], d[so + 2]); if (inR(hv, GREEN)) mg[Y * BW + X] = 1; else if (inR(hv, PURPLE)) mp[Y * BW + X] = 1;
    }
    const blobs = [], seen = new Uint8Array(BW * BH), stack = [];
    for (const [mask, col] of [[mg, 1], [mp, 2]]) { seen.fill(0);
      for (let i = 0; i < mask.length; i++) { if (!mask[i] || seen[i]) continue; let n = 0, sx = 0, sy = 0; stack.length = 0; stack.push(i); seen[i] = 1;
        while (stack.length) { const p = stack.pop(), px = p % BW, py = (p / BW) | 0; n++; sx += px; sy += py;
          if (px > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); } if (px < BW - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
          if (py > 0 && mask[p - BW] && !seen[p - BW]) { seen[p - BW] = 1; stack.push(p - BW); } if (py < BH - 1 && mask[p + BW] && !seen[p + BW]) { seen[p + BW] = 1; stack.push(p + BW); } }
        if (n > AREA[0] && n < AREA[1]) blobs.push({ x: sx / n, y: sy / n, col, area: n }); } }
    const raw = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    for (const t of blobs) { const cc = Math.floor(t.x / (BW / COLS)), rr = Math.floor(t.y / (BH / ROWS)); if (cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS) { raw[rr][cc] = t.col; t.c = cc; t.r = rr; } }
    return { corners, warp, blobs, raw };
  }
  function gravity(m) {   // apply_gravity_sanity, utils.py lines 4-16
    const out = m.map(r => r.slice()), removed = [];
    for (let c = 0; c < COLS; c++) { let empty = false; for (let r = ROWS - 1; r >= 0; r--) { if (out[r][c] === 0) empty = true; else if (empty) { removed.push([r, c, out[r][c]]); out[r][c] = 0; } } }
    return { out, removed };
  }
  function visCompute() {
    vis.m = position(vis.seed);
    if (vis.glare) vis.glareAt = glareCell(vis.m, prng(vis.seed * 31 + 5));
    const img = paintPhoto(), res = analyse(img); vis.img = img; vis.res = res;
    if (res) { const g = gravity(res.raw); res.final = g.out; res.removed = g.removed; }
    visPaint(); visSay();
  }
  function visPaint() {
    const res = vis.res, ph = $("rb-photo"), wp = $("rb-warp"), gr = $("rb-grid"); if (!ph || !vis.img) return;
    const P = pal(ph);
    let g = ph.getContext("2d"); g.putImageData(vis.img, 0, 0);
    if (res) { g.strokeStyle = P.spot; g.lineWidth = 6; g.beginPath(); res.corners.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke(); g.lineWidth = 3; g.fillStyle = P.spot; for (const p of res.corners) { g.fillRect(p[0] - 14, p[1] - 14, 28, 28); } }
    g = wp.getContext("2d");
    if (res) { g.putImageData(res.warp, 0, 0); g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.5; for (let i = 1; i < COLS; i++) { g.beginPath(); g.moveTo(i * 100, 0); g.lineTo(i * 100, BH); g.stroke(); } for (let i = 1; i < ROWS; i++) { g.beginPath(); g.moveTo(0, i * 100); g.lineTo(BW, i * 100); g.stroke(); }
      g.strokeStyle = P.spot; g.lineWidth = 6; for (const t of res.blobs) { g.beginPath(); g.arc(t.x, t.y, 46, 0, TAU); g.stroke(); } } else { g.fillStyle = "#222"; g.fillRect(0, 0, BW, BH); }
    // the grid the network gets
    const { g: q, W, H } = fit(gr), mx = 26, my = 22, cw = (W - mx) / COLS, ch = (H - my) / ROWS, rad = Math.min(cw, ch) * .38;
    q.font = "13px " + P.mono; q.fillStyle = P.ink; q.strokeStyle = P.ink; q.textAlign = "center";
    for (let c = 0; c < COLS; c++) q.fillText(String.fromCharCode(65 + c), mx + cw * (c + .5), 14);
    q.textAlign = "right"; for (let r = 0; r < ROWS; r++) q.fillText(String(r + 1), mx - 8, my + ch * (r + .5) + 5);
    q.lineWidth = 1; q.globalAlpha = .5; for (let c = 0; c <= COLS; c++) { q.beginPath(); q.moveTo(mx + c * cw, my); q.lineTo(mx + c * cw, H); q.stroke(); } for (let r = 0; r <= ROWS; r++) { q.beginPath(); q.moveTo(mx, my + r * ch); q.lineTo(W, my + r * ch); q.stroke(); } q.globalAlpha = 1;
    if (!res) return;
    const mat = vis.rule ? res.final : res.raw;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const v = mat[r][c], x = mx + cw * (c + .5), y = my + ch * (r + .5); if (!v) continue;
      q.beginPath(); q.arc(x, y, rad, 0, TAU);
      if (v === 1) { q.fillStyle = P.spot; q.fill(); } else { q.fillStyle = P.ink; q.fill(); }
      q.lineWidth = 2; q.strokeStyle = P.ink; q.stroke(); }
    if (vis.rule) for (const [r, c] of res.removed) { const x = mx + cw * (c + .5), y = my + ch * (r + .5); q.setLineDash([4, 4]); q.lineWidth = 2; q.strokeStyle = P.ink; q.beginPath(); q.arc(x, y, rad, 0, TAU); q.stroke(); q.setLineDash([]); q.beginPath(); q.moveTo(x - 7, y - 7); q.lineTo(x + 7, y + 7); q.moveTo(x + 7, y - 7); q.lineTo(x - 7, y + 7); q.stroke(); }
  }
  function visSay() {
    const res = vis.res, el = $("rb-say"); if (!el) return; if (!res) { el.textContent = "The board was not found in the picture."; return; }
    const n1 = res.raw.flat().filter(v => v === 1).length, n2 = res.raw.flat().filter(v => v === 2).length, real = vis.m.flat().filter(Boolean).length, fl = res.removed.map(([r, c]) => cellName(c, r));
    let s = `The code sees ${n1 + n2} tokens, ${n1} green and ${n2} purple; the board holds ${real}.`;
    if (vis.glare) s += res.raw.flat().filter(Boolean).length > real ? ` The glare passed for a token at ${cellName(vis.glareAt[1], vis.glareAt[0])}.` : " The glare was not read as a token.";
    if (vis.glare && vis.rule && fl.length) s += ` The rule deleted ${fl.join(" and ")}.`;
    if (vis.glare && !vis.rule) s += " With the rule off it goes to the network as a token with nothing under it.";
    el.textContent = s; const cap = $("rb-grid-cap"); if (cap) cap.textContent = vis.rule ? "The grid the code hands to the network" : "The grid, with the rule switched off";
  }
  function visInit() {
    if (!$("rb-photo")) return;
    const press = (el, v) => { el.setAttribute("aria-pressed", v ? "true" : "false"); };
    $("rb-new").addEventListener("click", () => { vis.seed++; visCompute(); });
    $("rb-glare").addEventListener("click", e => { vis.glare = !vis.glare; press(e.currentTarget, vis.glare); visCompute(); });
    $("rb-rule").addEventListener("click", e => { vis.rule = !vis.rule; press(e.currentTarget, vis.rule); visPaint(); visSay(); });
    watch($("rb-grid"), visPaint); visCompute();
  }

  // ====================================================================================== sheet 3: a column of the board, a rule, a missed token
  const flo = { missed: false, t: 1, raf: 0 };
  function disc(g, rnd, cx, cy, R, mode, a) {   // a token seen from the front: stippled (mine) or hatched (the robot's)
    g.save(); g.globalAlpha *= a; const sp = Math.max(3, R / 30);
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.save(); g.clip();
    if (mode === "dots") {
      for (let y = cy - R; y < cy + R; y += sp * .8) for (let x = cx - R; x < cx + R; x += sp * .8) {
        const u = (x - cx) / R, v = (y - cy) / R, d = u * u + v * v; if (d > 1) continue;
        const p = .1 + .3 * Math.max(0, (u * .6 + v * .6 + 1) / 2) ** 1.4 + (d > .8 ? .35 : 0) + (d > .5 && d < .66 ? .25 : 0);
        if (rnd() < p) { g.beginPath(); g.arc(x + (rnd() - .5) * sp, y + (rnd() - .5) * sp, sp * .26, 0, TAU); g.fill(); }
      }
    } else { g.lineWidth = 1.3; for (let s = -R * 2; s < R * 2; s += sp * 1.25) { g.beginPath(); g.moveTo(cx + s - R, cy + R); g.lineTo(cx + s + R, cy - R); g.stroke(); } }
    g.restore();
    g.lineWidth = 2.4; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke(); g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, R * .74, 0, TAU); g.stroke();
    g.restore();
  }
  function loose(g, rnd, cx, cy, R, a) {   // a token that is only dots
    g.save(); g.globalAlpha *= a;
    for (let i = 0; i < 150; i++) { const t = rnd() * TAU, d = Math.sqrt(rnd()) * R * (1 + (rnd() < .12 ? .4 : 0)); g.beginPath(); g.arc(cx + Math.cos(t) * d, cy + Math.sin(t) * d, 1.2 + rnd() * 2.2, 0, TAU); g.fill(); }
    g.restore();
  }
  function floatDraw() {
    const cv = $("rb-col"); if (!cv) return;
    const { g, W, H } = fit(cv), P = pal(cv), L = W * .1, Rt = W * .9, c = Rt - L, bot = H + c * .04, mid = r => bot - (6 - r) * c - c / 2, top = r => mid(r) - c / 2;
    g.fillStyle = P.ink; g.strokeStyle = P.ink; g.font = "13px " + P.mono; g.textBaseline = "alphabetic";
    g.lineWidth = 1; g.globalAlpha = .55; for (let r = 1; r <= 6; r++) { const y = top(r); g.beginPath(); g.moveTo(L, y); g.lineTo(Rt, y); g.stroke(); } g.globalAlpha = 1;
    const t = flo.t, rA = prng(5), rB = prng(9), rG = prng(21), rA2 = prng(31), R = c * .4;
    // row 6 (mine) and row 5 (the robot's); a missed row 6 fades to a dashed ring, and the rule takes row 5 with it
    disc(g, rA, W / 2, mid(6), R, "dots", flo.missed ? 1 - t : 1);
    if (flo.missed) { g.save(); g.globalAlpha = t; g.setLineDash([8, 8]); g.lineWidth = 2; g.beginPath(); g.arc(W / 2, mid(6), R, 0, TAU); g.stroke(); g.restore(); }
    disc(g, rB, W / 2, mid(5), R, "hatch", flo.missed ? 1 - t : 1);
    if (flo.missed) loose(g, rA2, W / 2, mid(5), R, t * .8);
    // the glare in row 3: dots, with one thick bar across it that runs behind the column walls
    loose(g, rG, W / 2, mid(3), R, 1);
    g.save(); g.lineCap = "butt"; g.lineWidth = Math.max(10, c * .05); g.beginPath(); g.moveTo(-8, mid(3) + c * .3); g.lineTo(W + 8, mid(3) - c * .3); g.stroke(); g.restore();
    g.lineWidth = Math.max(5, c * .022); g.beginPath(); g.moveTo(L, -4); g.lineTo(L, H + 4); g.moveTo(Rt, -4); g.lineTo(Rt, H + 4); g.stroke();
    g.fillStyle = P.ink; g.textAlign = "left";
    for (const [r, txt] of [[6, "row 6"], [5, "row 5"], [4, "row 4: empty"], [3, "row 3"]]) g.fillText(txt, L + 12, top(r) + 22);
    g.textAlign = "right"; g.fillText("glare", Rt - 12, top(3) + 22);
  }
  function floatSay() {
    const el = $("rb-col-say"); if (!el) return;
    el.textContent = flo.missed
      ? "The camera missed the token in row 6. Now the code sees an empty cell at the bottom, and it deletes everything above it, the real token in row 5 as well."
      : "The glare in row 3 passes for a token. The cell under it is empty, so the code deletes it.";
  }
  function floatInit() {
    const cv = $("rb-col"), b = $("rb-drop"); if (!cv || !b) return;
    b.addEventListener("click", () => {
      flo.missed = !flo.missed; b.setAttribute("aria-pressed", flo.missed ? "true" : "false"); b.textContent = flo.missed ? "Put the bottom token back" : "Take away the bottom token"; floatSay();
      cancelAnimationFrame(flo.raf); if (reduce.matches) { flo.t = 1; floatDraw(); return; }
      flo.t = 0; const t0 = performance.now(), step = now => { flo.t = Math.min(1, (now - t0) / 450); floatDraw(); if (flo.t < 1) flo.raf = requestAnimationFrame(step); }; flo.raf = requestAnimationFrame(step);
    });
    floatSay(); watch(cv, floatDraw);
  }

  // ====================================================================================== sheet 5: pixels and millimetres (camera_calibration.yaml, mat_spec.yaml)
  const HOM = [[0.291124047001601, 0.0317862789484628, -28.250315216151943], [-0.005521321050698861, -0.27800889724813604, 245.4234222175303], [-6.0989803149055146e-06, 0.00025578760233014377, 1.0]];
  const inv3 = m => { const [a, b, c, d, e, f, g, h, i] = m.flat(), A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
    return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]]; };
  const HINV = inv3(HOM), ap = (m, x, y) => { const w = m[2][0] * x + m[2][1] * y + m[2][2]; return [(m[0][0] * x + m[0][1] * y + m[0][2]) / w, (m[1][0] * x + m[1][1] * y + m[1][2]) / w]; };
  const toMM = (x, y) => ap(HOM, x, y), toPx = (u, v) => ap(HINV, u, v);
  const SC = 0.975, MAT = { w: 297 * SC, h: 210 * SC };
  const TARGETS = [];   // T1..T15 in table mm (u 45..245, v 50/105/160 on the page, scaled by the print scale)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) TARGETS.push({ n: "T" + (r * 5 + c + 1), u: (45 + 50 * c) * SC, v: (50 + 55 * r) * SC });
  const ART = (document.currentScript && document.currentScript.dataset.art) || "";
  const rgbOf = col => { const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = col; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const darkPaper = el => { const [r, g, b] = rgbOf(pal(el).bg); return (r * .299 + g * .587 + b * .114) < 128; };
  const mat = { img: null, a: null, w: 0, h: 0, waiting: [] };   // the printed mat as an alpha plane: black ink on nothing
  function matReady(fn) {
    if (mat.a) return fn(); mat.waiting.push(fn); if (mat.img) return;
    const im = mat.img = new Image(); im.onload = () => { const c = document.createElement("canvas"); c.width = mat.w = im.naturalWidth; c.height = mat.h = im.naturalHeight; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, mat.w, mat.h).data, a = new Uint8Array(mat.w * mat.h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; mat.a = a; mat.waiting.splice(0).forEach(f => f()); };
    im.src = ART + "mat.webp";
  }
  const matAt = (u, v) => {   // alpha of the printed mat at table point (u, v) mm, bilinear
    const x = u / MAT.w * (mat.w - 1), y = (1 - v / MAT.h) * (mat.h - 1); if (x < 0 || y < 0 || x >= mat.w - 1 || y >= mat.h - 1) return 0;
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * mat.w + x0, a = mat.a;
    return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + mat.w] * (1 - fx) + a[i + mat.w + 1] * fx) * fy;
  };
  const mm = { u: 154.9, v: 96.9, px: 640, py: 480, layer: null, key: "" };
  function matLayer(W, H, dpr, ink) {   // the camera's picture of the mat: every pixel of the frame is looked up on the printed sheet
    const w = Math.round(W * dpr), h = Math.round(H * dpr), c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"), img = g.createImageData(w, h), d = img.data, [r, gg, b] = rgbOf(ink);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [u, v] = toMM((x + .5) / w * 1280, (y + .5) / h * 960), a = matAt(u, v); if (a < 1) continue; const o = (y * w + x) * 4; d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = a * .9; }
    g.putImageData(img, 0, 0); return c;
  }
  function matDraw() {
    const cv = $("rb-mat"); if (!cv || !mat.a) return;
    const r = cv.getBoundingClientRect(), W = Math.max(1, r.width), H = Math.max(1, r.height), dpr = Math.min(1.5, devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d"), P = pal(cv), key = [W, H, dpr, P.ink, P.bg].join();
    if (mm.key !== key) { mm.layer = matLayer(W, H, dpr, P.ink); mm.key = key; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const sx = W / 1280, sy = H / 960, X = p => p[0] * sx, Y = p => p[1] * sy;
    // the sheet itself: a faint tone and a hairline edge, then the print
    const q = [[0, 0], [MAT.w, 0], [MAT.w, MAT.h], [0, MAT.h]].map(p => toPx(p[0], p[1]));
    g.beginPath(); q.forEach((p, i) => i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))); g.closePath(); g.fillStyle = P.ink; g.globalAlpha = .06; g.fill(); g.globalAlpha = .7; g.lineWidth = 1; g.strokeStyle = P.ink; g.stroke(); g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(mm.layer, 0, 0, Math.round(W * dpr), Math.round(H * dpr)); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // millimetre lines across the whole picture, dotted
    g.font = "13px " + P.mono; g.save(); g.setLineDash([2, 6]); g.lineWidth = 1; g.strokeStyle = P.ink; g.globalAlpha = .55; g.font = "13px " + P.mono; g.fillStyle = P.ink; g.textBaseline = "alphabetic";
    const lab = (txt, x, y, al) => { g.save(); g.globalAlpha = 1; g.setLineDash([]); g.lineWidth = 4; g.strokeStyle = P.bg; g.lineJoin = "round"; g.textAlign = al; g.strokeText(txt, x, y); g.fillText(txt, x, y); g.restore(); };
    for (const u of [0, 100, 200, 300]) { const a = toPx(u, -200), b = toPx(u, 400); g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke(); const t = (H / sy - a[1]) / (b[1] - a[1]), x = a[0] + (b[0] - a[0]) * t; if (t > 0 && t < 1) lab(u + (u === 300 ? " mm" : ""), Math.min(x * sx, W - 52), H - 22, "center"); }
    for (const v of [0, 100, 200]) { const a = toPx(-200, v), b = toPx(500, v); g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke(); const t = (0 - a[0]) / (b[0] - a[0]), y = a[1] + (b[1] - a[1]) * t; lab(String(v), 20, Math.min(y * sy - 6, H - 40), "left"); }
    g.restore();
    // the bar that should measure 100 mm
    const ba = [236 / 1000 * MAT.w, (1 - 62 / 707) * MAT.h], bb = [572 / 1000 * MAT.w, ba[1]], pa = toPx(ba[0], ba[1]), pb = toPx(bb[0], bb[1]), pm = toPx((ba[0] + bb[0]) / 2, ba[1] + 26), ptop = toPx((ba[0] + bb[0]) / 2, ba[1] + 7);
    g.strokeStyle = P.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(ptop), Y(ptop)); g.lineTo(X(pm), Y(pm)); g.stroke(); lab("printed 100 mm, measures 97.5 mm", X(pm), Y(pm) - 8, "center");
    // the camera's frame
    g.strokeStyle = P.spot; g.lineWidth = Math.max(8, W * .012); g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
    // the probe
    const px = mm.px * sx, py = mm.py * sy, a = 14;
    g.strokeStyle = P.spot; g.lineWidth = 3; g.beginPath(); g.moveTo(px - a, py); g.lineTo(px + a, py); g.moveTo(px, py - a); g.lineTo(px, py + a); g.stroke(); g.beginPath(); g.arc(px, py, a * .55, 0, TAU); g.stroke();
    const l1 = `pixel ${Math.round(mm.px)}, ${Math.round(mm.py)}`, l2 = `${f1(mm.u)}, ${f1(mm.v)} mm`, w = Math.max(g.measureText(l1).width, g.measureText(l2).width), left = px + 24 + w > W - 12;
    lab(l1, left ? px - 22 : px + 22, py - 4, left ? "right" : "left"); lab(l2, left ? px - 22 : px + 22, py + 14, left ? "right" : "left");
  }
  function mmSay() { const el = $("rb-mm-say"); if (el) el.textContent = `Pixel (${Math.round(mm.px)}, ${Math.round(mm.py)}) is the point (${f1(mm.u)}, ${f1(mm.v)}) mm on the table.`; }
  function mmInit() {
    const cv = $("rb-mat"); if (!cv) return;
    const setPx = (x, y) => { mm.px = clamp(x, 0, 1280); mm.py = clamp(y, 0, 960); [mm.u, mm.v] = toMM(mm.px, mm.py); matDraw(); };
    const at = e => { const r = cv.getBoundingClientRect(); setPx((e.clientX - r.left) / r.width * 1280, (e.clientY - r.top) / r.height * 960); };
    cv.addEventListener("pointermove", e => { if (e.pointerType === "touch" && !e.buttons) return; at(e); });
    cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); at(e); });
    cv.addEventListener("pointerup", mmSay); cv.addEventListener("pointerleave", mmSay);
    cv.addEventListener("keydown", e => { const s = e.shiftKey ? 4 : 20; let dx = 0, dy = 0; if (e.key === "ArrowLeft") dx = -1; else if (e.key === "ArrowRight") dx = 1; else if (e.key === "ArrowUp") dy = -1; else if (e.key === "ArrowDown") dy = 1; else return; e.preventDefault(); setPx(mm.px + dx * s, mm.py + dy * s); mmSay(); });
    mm.u = 154.9; mm.v = 96.9; watch(cv, () => matReady(matDraw)); matReady(matDraw);
  }

  // ====================================================================================== sheet 6: the arm, solving (kinematics above)
  // Tilt, from SO101Arm.reach on a 20 mm grid of the table at z = 0: '0' gripper vertical ... '5' leaning 50 degrees, '.' no solution. Rows y = -20 ... 340, columns x = -60 ... 340.
  const REACH = ["000000000000000000000", "000000000000000000000", "000000000000000000000", "000000000000000000000", "000000000000000000000", "000000000000000000000", "000000000000000000000", "000000000000000000001", "110000000000000000011", "211100000000000001112", "222111000000000111222", "332221111111111122233", "433322222222222223344", "544433332222233334455", "..55444333333344455..", ".....55544444555.....", ".....................", ".....................", "....................."];
  const BASE = CAL.base, IK = { x: 141.4, y: 102.4, z: 0, sol: null, drag: null, vis: true };
  const rad = () => { const dx = IK.x - BASE[0], dy = IK.y - BASE[1], n = Math.hypot(dx, dy); return [dx / n, dy / n, n]; };
  const p2 = (p, r) => [(p[0] - BASE[0]) * r[0] + (p[1] - BASE[1]) * r[1], p[2]];   // table point to (distance from the base axis, height)
  function solveIK(fresh) {
    const tgt = [IK.x, IK.y, IK.z], seed = !fresh && IK.sol && IK.sol.ok ? IK.sol.joints : null;
    let s = reach(tgt, seed); if (!s.ok && seed) { const u = reach(tgt, null); if (u.ok || u.err < s.err) s = u; }
    IK.sol = s;
  }
  function skeleton(joints, r) { return fk(joints).pts.map(p => { const q = p2(p, r); return [q[0], -q[1]]; }); }   // svg y runs down

  // The arm is cut from the poster (media/stories/robot/arm-*.webp, cut from media/art/robot.webp) and hung on the joints fk() computes.
  // Coordinates are in the poster's 900 wide space. Each piece has an outline (polygon and circles) that fills with paper under the picture, because the poster is printed in translucent ink.
  const PIECE = {
    base: { box: [111.21, 441.64, 330.43, 367.71], poly: "114,806 114,735 122,730 122,655 140,640 176,640 176,612 200,606 236,512 262,472 290,452 330,466 350,478 372,444 400,446 424,490 418,540 398,606 408,620 408,728 436,735 440,806", circ: [[290, 513, 62]] },
    upper: { box: [180, 90.64, 203.79, 489.21], poly: "186,200 197,255 204,300 216,318 228,332 233,380 244,430 252,452 236,490 262,525 300,525 345,492 362,468 386,432 378,400 370,350 358,300 355,250 342,200 345,180 300,150 262,112 246,106 236,125 190,170", circ: [[290, 513, 64], [222, 163, 70]] },
    fore: { box: [210.21, 25.07, 451.93, 383.79], poly: "212,117 246,40 262,26 300,28 376,78 378,96 404,110 392,130 486,212 545,212 610,268 640,330 634,370 600,388 566,378 455,284 462,262 345,188 328,190 300,170 250,130", circ: [[279, 105, 52], [599, 346, 60]] },
    hand: { box: [543.86, 291.21, 263.57, 357.43], poly: "562,350 574,318 600,308 640,322 672,300 684,330 676,366 700,392 706,426 736,430 760,470 800,510 806,598 780,612 752,566 762,548 722,520 700,530 734,634 708,648 640,590 652,552 640,540 612,490 636,462 594,420 600,392", circ: [[599, 346, 52]] },
  };
  const A_S = [290, 513], A_U = [222, 163], A_E = [279, 105], A_W = [599, 346], A_T = [742, 640], A_GROUND = 806, K_LINK = 116 / Math.hypot(A_S[0] - A_U[0], A_S[1] - A_U[1]);
  const simil = (a, b, p, q, across) => {   // art points a, b land on p, q; `across` stretches at right angles to the axis
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), M = Math.hypot(q[0] - p[0], q[1] - p[1]), t0 = Math.atan2(b[1] - a[1], b[0] - a[0]) * R2D, t1 = Math.atan2(q[1] - p[1], q[0] - p[0]) * R2D, s = M / L;
    return `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)}) rotate(${t1.toFixed(3)}) scale(${s.toFixed(4)} ${(across ? s * across : s).toFixed(4)}) rotate(${(-t0).toFixed(3)}) translate(${-a[0]} ${-a[1]})`;
  };
  const underlay = n => `<polygon points="${PIECE[n].poly}"/>` + PIECE[n].circ.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
  function ikBuild(svg, dark, narrow) {
    const img = n => { const b = PIECE[n].box; return `<g class="rb-under" style="fill:var(--bg)">${underlay(n)}</g><image href="${ART}arm-${n}${dark ? "-dark" : ""}.webp" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}"/>`; };
    svg.innerHTML = `<defs><pattern id="rb-h3" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink)" stroke-width="1"/></pattern></defs>`
      + `<rect id="a-ground" fill="url(#rb-h3)"/><line id="a-gline" class="ln"/>`
      + `<g id="a-base"><rect x="70" y="340" width="390" height="14" style="fill:var(--spot)"/><rect x="70" y="340" width="14" height="360" style="fill:var(--spot)"/><rect x="446" y="340" width="14" height="360" style="fill:var(--spot)"/>${img("base")}<rect x="70" y="686" width="390" height="14" style="fill:var(--spot)"/></g>`
      + `<g id="a-upper">${img("upper")}</g><g id="a-fore">${img("fore")}</g><g id="a-hand">${img("hand")}</g><g id="a-dyn"></g>`;
    svg.dataset.mode = (dark ? "d" : "l") + (narrow ? "n" : "w");
  }
  function ikSide(frame) {
    const svg = $("rb-side"); if (!svg || !IK.sol) return;
    const cw = svg.clientWidth || 520, narrow = cw < 600, r = rad(), sol = IK.sol, tr = sol.trace || [], last = frame === undefined ? tr.length - 1 : frame;
    const fin = frame === undefined ? sol.joints : tr[frame], T = p2([IK.x, IK.y, IK.z], r), tg = [T[0], -T[1]];
    let vb; if (narrow) { if (!IK.drag || IK.x0 === undefined) IK.x0 = clamp(T[0] - 300, -62, 78); vb = [IK.x0, -320, 380, 370]; } else vb = [-65, -300, 520, 340];
    const k = vb[2] / cw, fs = 13 * k, dark = darkPaper(svg);
    if (svg.dataset.mode !== (dark ? "d" : "l") + (narrow ? "n" : "w")) ikBuild(svg, dark, narrow);
    svg.setAttribute("viewBox", vb.join(" ")); svg.style.aspectRatio = vb[2] + " / " + vb[3];
    const pts = skeleton(fin, r), [b0, b1, sh, el, wr, ro, tip] = pts, set = (id, a, v) => { const e = svg.querySelector("#" + id); if (e) e.setAttribute(a, v); };
    set("a-ground", "x", vb[0]); set("a-ground", "y", 0); set("a-ground", "width", vb[2]); set("a-ground", "height", 14);
    set("a-gline", "x1", vb[0]); set("a-gline", "x2", vb[0] + vb[2]); set("a-gline", "y1", 0); set("a-gline", "y2", 0);
    set("a-base", "transform", `translate(${sh[0].toFixed(2)} 0) scale(${K_LINK.toFixed(4)} ${(-sh[1] / (A_GROUND - A_S[1])).toFixed(4)}) translate(${-A_S[0]} ${-A_GROUND})`);
    set("a-upper", "transform", simil(A_S, A_U, sh, el)); set("a-fore", "transform", simil(A_E, A_W, el, wr)); set("a-hand", "transform", simil(A_W, A_T, wr, tip, .78));
    const txt = (x, y, t, a = "start") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" style="font-size:${fs}px" text-anchor="${a}">${t}</text>`;
    let s = "";
    for (let i = 0; i < last; i++) s += `<polyline class="rb-ghost" points="${skeleton(tr[i], r).map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ")}"/>`;
    // labels sit on paper beside the joints, on a leader
    const J = fin, cen = [(sh[0] + el[0] + wr[0] + tip[0]) / 4, (sh[1] + el[1] + wr[1] + tip[1]) / 4];
    const lab = (p, t) => { let dx = p[0] - cen[0], dy = p[1] - cen[1], n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n; const w = t.length * .62 * fs + 8 * k; let x = p[0] + dx * 78 * k; if (dx < 0 && x - w < vb[0]) { dx = 1; x = p[0] + 78 * k; } else if (dx >= 0 && x + w > vb[0] + vb[2]) { dx = -1; x = p[0] - 78 * k; } const y = Math.min(p[1] + dy * 78 * k, -8); return `<path class="rb-lead" d="M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}"/>` + txt(x + (dx < 0 ? -4 : 4) * k, y + 4 * k, t, dx < 0 ? "end" : "start"); };
    if (!narrow) s += lab(sh, "lift " + f1(J.shoulder_lift)) + lab(el, "elbow " + f1(J.elbow_flex)) + lab(wr, "wrist " + f1(J.wrist_flex));
    s += txt(sh[0], 14 + 17 * k, "pan " + f1(J.shoulder_pan), "middle");
    if (!sol.ok) s += `<line class="ln dash" style="stroke:var(--spot);stroke-width:3px" x1="${tip[0]}" y1="${tip[1]}" x2="${tg[0]}" y2="${tg[1]}"/>`;
    if (IK.z > 0) s += `<line class="ln th dash" x1="${tg[0]}" y1="${tg[1]}" x2="${tg[0]}" y2="0"/>`;
    s += `<line class="ln th" x1="${tg[0]}" y1="16" x2="${tg[0]}" y2="${(30 + 4 * k).toFixed(1)}"/>` + txt(tg[0], 30 + 18 * k, f1(T[0]) + " mm from the base", tg[0] - vb[0] > vb[2] * .68 ? "end" : "middle");
    s += `<g class="sp" id="rb-tg"><circle cx="${tg[0].toFixed(1)}" cy="${tg[1].toFixed(1)}" r="7" style="stroke-width:3.5px"/></g><g class="ln th"><line x1="${tg[0] - 14}" y1="${tg[1]}" x2="${tg[0] + 14}" y2="${tg[1]}"/><line x1="${tg[0]}" y1="${tg[1] - 14}" x2="${tg[0]}" y2="${tg[1] + 14}"/></g>`;
    set("a-dyn", "data-k", k); const dyn = svg.querySelector("#a-dyn"); if (dyn) dyn.innerHTML = s; svg.dataset.k = k;
    const grab = $("rb-grab"); if (grab) { const sr = svg.getBoundingClientRect(), fr = grab.parentElement.getBoundingClientRect(); grab.style.left = (sr.left - fr.left + (tg[0] - vb[0]) / vb[2] * sr.width) + "px"; grab.style.top = (sr.top - fr.top + (tg[1] - vb[1]) / vb[3] * sr.height) + "px"; }
  }
  function ikTop() {
    const svg = $("rb-top"); if (!svg) return;
    const cw = svg.clientWidth || 340, k0 = 480 / cw, fs0 = 13 * k0, x0 = -(64 + 1.9 * fs0 + 6), vb = [x0, -16, 384 - x0, 410], k = vb[2] / cw, fs = 13 * k, Y = y => 340 - y, txt = (x, y, t, a = "middle") => `<text x="${x}" y="${y}" style="font-size:${fs}px" text-anchor="${a}">${t}</text>`;
    let s = `<rect class="ln th" x="-60" y="${Y(340)}" width="400" height="360"/>`;
    REACH.forEach((row, ri) => [...row].forEach((ch, ci) => { const x = -60 + ci * 20, y = Y(-20 + ri * 20); if (ch === ".") s += `<g class="ln th"><line x1="${x - 2}" y1="${y - 2}" x2="${x + 2}" y2="${y + 2}"/><line x1="${x + 2}" y1="${y - 2}" x2="${x - 2}" y2="${y + 2}"/></g>`; else if (ch === "0") s += `<circle class="fi" cx="${x}" cy="${y}" r="1.7"/>`; else s += `<circle class="ln th" cx="${x}" cy="${y}" r="${2.6 + .5 * +ch}"/>`; }));
    s += `<rect class="ln" x="0" y="${Y(MAT.h)}" width="${MAT.w}" height="${MAT.h}"/>`;
    for (const t of TARGETS) s += `<g class="ln th"><line x1="${t.u - 4}" y1="${Y(t.v)}" x2="${t.u + 4}" y2="${Y(t.v)}"/><line x1="${t.u}" y1="${Y(t.v) - 4}" x2="${t.u}" y2="${Y(t.v) + 4}"/></g>`;
    s += `<line class="ln th dash" x1="${IK.x}" y1="${Y(IK.y)}" x2="${BASE[0]}" y2="${Y(BASE[1])}"/>`;
    for (const u of [0, 100, 200, 300]) s += txt(u, Y(-20) + 16 * k, u + (u === 300 ? " mm" : ""));
    for (const v of [0, 100, 200, 300]) s += txt(-64, Y(v) + 4 * k, v, "end");
    s += `<circle class="sp" cx="${IK.x.toFixed(1)}" cy="${Y(IK.y).toFixed(1)}" r="8" style="stroke-width:4px"/>`;
    svg.setAttribute("viewBox", vb.join(" ")); svg.style.aspectRatio = vb[2] + " / " + vb[3]; svg.innerHTML = s;
  }
  function ikRead(commit) {
    const el = $("rb-read"), s = IK.sol; if (!el || !s) return; const j = s.joints;
    const head = `Target ${f1(IK.x)}, ${f1(IK.y)}, ${f1(IK.z)} mm. `;
    el.textContent = s.ok ? head + `Pan ${f1(j.shoulder_pan)}, lift ${f1(j.shoulder_lift)}, elbow ${f1(j.elbow_flex)}, wrist flex ${f1(j.wrist_flex)} degrees. Gripper ${s.tilt ? "leaning " + s.tilt + " degrees" : "vertical"}. Within ${s.err.toFixed(2)} mm.`
      : head + `Out of reach: no tilt up to 50 degrees gets within 1 mm, so the code raises "Can't reach". The nearest try, leaning 50 degrees, stops ${f1(s.err)} mm short.`;
  }
  let ikAnim = 0;
  function ikReplay(fresh) {
    const tr = IK.sol && IK.sol.trace; if (!tr) return; const run = ++ikAnim;
    if (reduce.matches || !IK.vis) { ikSide(); return; }
    let i = 0; const step = () => { if (run !== ikAnim) return; ikSide(i); if (i < tr.length - 1) { i++; setTimeout(step, 190); } else ikSide(); }; step();
  }
  function ikSet(x, y, z, fresh, animate) {
    IK.x = clamp(x, -60, 340); IK.y = clamp(y, -20, 340); IK.z = clamp(z, 0, 100); ikAnim++;
    solveIK(fresh); ikSide(); ikTop(); ikRead(); if (animate) ikReplay();
  }
  function ikInit() {
    const side = $("rb-side"), top = $("rb-top"), grab = $("rb-grab"); if (!side || !top) return;
    const pt = (svg, e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
    const live = $("rb-read"); let pending = null, raf = 0;
    const flush = () => { raf = 0; if (pending) { pending(); pending = null; } };
    const drag = (hot, svg, fn, noTouch) => {
      hot.addEventListener("pointerdown", e => { if (noTouch && e.pointerType === "touch") return; try { hot.setPointerCapture(e.pointerId); } catch (_) {} IK.drag = hot; live.setAttribute("aria-live", "off"); const p = pt(svg, e); pending = () => fn(p); if (!raf) raf = requestAnimationFrame(flush); svg.focus({ preventScroll: true }); });
      hot.addEventListener("pointermove", e => { if (IK.drag !== hot) return; const p = pt(svg, e); pending = () => fn(p); if (!raf) raf = requestAnimationFrame(flush); });
      const end = () => { if (IK.drag === hot) { IK.drag = null; ikSide(); live.setAttribute("aria-live", "polite"); const t = live.textContent; live.textContent = ""; setTimeout(() => (live.textContent = t), 30); } };
      hot.addEventListener("pointerup", end); hot.addEventListener("pointercancel", end);
    };
    const sideFn = p => { const r = rad(), d = clamp(p.x, 40, 440); ikSet(BASE[0] + r[0] * d, BASE[1] + r[1] * d, -p.y, false); };
    drag(side, side, sideFn, true); if (grab) drag(grab, side, sideFn, false); drag(top, top, p => ikSet(p.x, 340 - p.y, IK.z, false), true);
    const keys = (svg, isSide) => svg.addEventListener("keydown", e => { const k = e.key, st = e.shiftKey ? 1 : 5; let a = 0, b = 0;
      if (k === "ArrowLeft") a = -1; else if (k === "ArrowRight") a = 1; else if (k === "ArrowUp") b = 1; else if (k === "ArrowDown") b = -1; else return; e.preventDefault();
      if (isSide) { const r = rad(); ikSet(IK.x + r[0] * a * st, IK.y + r[1] * a * st, IK.z + b * st, false); } else ikSet(IK.x + a * st, IK.y + b * st, IK.z, false); });
    keys(side, true); keys(top, false);
    $("rb-replay").addEventListener("click", () => { solveIK(true); ikSide(); ikTop(); ikRead(); ikReplay(); });
    $("rb-t8").addEventListener("click", () => ikSet(TARGETS[7].u, TARGETS[7].v, 0, true, true));
    $("rb-far").addEventListener("click", () => ikSet(141.4, 282, 0, true, true));
    new IntersectionObserver(es => { IK.vis = es[0].isIntersecting; }, { threshold: 0.1 }).observe(side);
    watch(side, () => { ikSide(); }); watch(top, ikTop); ikSet(TARGETS[7].u, TARGETS[7].v, 0, true);
  }

  // ====================================================================================== sheet 7: the fit, target by target (calibrate_fk.fit on the 15 vertical touches)
  // name, u, v, miss after the fit, miss with that touch left out (mm)
  const FIT = [["T1", 43.9, 48.8, 1.91, 2.42], ["T2", 92.6, 48.8, 1.8, 2.25], ["T3", 141.4, 48.8, 2.3, 2.78], ["T4", 190.1, 48.8, 1.54, 1.95], ["T5", 238.9, 48.8, 2.96, 3.97], ["T6", 43.9, 102.4, 2.38, 2.87], ["T7", 92.6, 102.4, 1.3, 1.43], ["T8", 141.4, 102.4, 1.0, 1.09], ["T9", 190.1, 102.4, 1.21, 1.35], ["T10", 238.9, 102.4, 2.39, 2.88], ["T11", 43.9, 156.0, 0.82, 1.05], ["T12", 92.6, 156.0, 2.53, 3.11], ["T13", 141.4, 156.0, 0.84, 1.02], ["T14", 190.1, 156.0, 1.24, 1.57], ["T15", 238.9, 156.0, 0.96, 1.39]];
  const FITX = 5;   // the circles are drawn this many times larger than the misses
  function fitDraw() {
    const cv = $("rb-fitmat"); if (!cv || !mat.a) return;
    const r = cv.getBoundingClientRect(), W = Math.max(1, r.width), H = Math.max(1, r.height), dpr = Math.min(2, devicePixelRatio || 1);
    const v0 = 28, v1 = 190, u0 = -2, u1 = 292, s = W / (u1 - u0), P = pal(cv);   // the crop: mat from v 18 to 190 mm
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const px = u => (u - u0) * s, py = v => (v1 - v) * s;
    // the printed mat, drawn flat, in grey
    const iw = mat.w, ih = mat.h, tint = document.createElement("canvas"); tint.width = iw; tint.height = ih; const tg = tint.getContext("2d"); tg.drawImage(mat.img, 0, 0); tg.globalCompositeOperation = "source-in"; tg.fillStyle = P.ink; tg.fillRect(0, 0, iw, ih);
    g.globalAlpha = .5; g.drawImage(tint, 0, 0, iw, ih, px(0), py(MAT.h), MAT.w * s, MAT.h * s); g.globalAlpha = 1;
    for (const [, u, v] of FIT) g.clearRect(px(u + 2.4), py(v - 1.6), 21 * s, 5 * s);
    g.font = "13px " + P.mono; g.textBaseline = "alphabetic";
    for (const [n, u, v, a, b] of FIT) {
      const x = px(u), y = py(v), ra = a * FITX * s, rb = b * FITX * s;
      g.fillStyle = P.ink; g.globalAlpha = .18; g.beginPath(); g.arc(x, y, ra, 0, TAU); g.fill(); g.globalAlpha = 1; g.strokeStyle = P.ink; g.lineWidth = 2; g.beginPath(); g.arc(x, y, ra, 0, TAU); g.stroke();
      g.strokeStyle = P.spot; g.lineWidth = Math.max(3, s * .9); g.beginPath(); g.arc(x, y, rb, 0, TAU); g.stroke();
      g.fillStyle = P.ink; g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill();
      if (W >= 600 && n !== "T5") { g.textAlign = "center"; g.fillText(n, x, y + rb + 18); g.textAlign = "left"; }
      if (n === "T5") { const t = "T5, " + b.toFixed(2) + " mm", w = g.measureText(t).width; g.save(); g.lineWidth = 4; g.strokeStyle = P.bg; g.lineJoin = "round"; let tx = x + rb + 10, ty = y - 8; if (tx + w > W - 4) { tx = W - 4 - w; ty = y - rb - 8; } g.strokeText(t, tx, ty); g.fillStyle = P.ink; g.fillText(t, tx, ty); g.restore(); }
    }
  }
  function fitInit() { const cv = $("rb-fitmat"); if (!cv) return; watch(cv, () => matReady(fitDraw)); matReady(fitDraw); }

  // ====================================================================================== sheet 4: the cells taught by hand (config.yaml, calibration.ik_calibration_points)
  // name: [pixel x, pixel y, pan, lift, elbow, wrist flex] of the first entry with that name; the code takes the first (play_token.find_point)
  const CELL = { G1: [641, 61, 6.1, 56.0, -37.3, 35.9], F1: [539, 56, 2.1, 51.0, -37.3, 41.9], E1: [449, 51, -0.9, 54.0, -37.3, 43.9], D1: [352, 48, -3.9, 54.0, -37.3, 41.9], C1: [253, 49, -7.9, 54.0, -37.3, 41.9], B1: [156, 58, -10.9, 54.0, -37.3, 41.9], A1: [70, 59, -14.9, 54.0, -37.3, 41.9], A2: [56, 150, -15.9, 49.0, -37.3, 53.9], B2: [155, 146, -11.9, 47.0, -37.3, 55.9], D2: [350, 141, -3.9, 50.0, -37.3, 59.9], E2: [451, 144, -0.9, 51.0, -37.3, 55.9], G2: [634, 157, 7.1, 50.0, -37.3, 50.9], F3: [549, 244, 4.1, 45.0, -37.3, 67.9], D3: [352, 241, -3.9, 48.0, -37.3, 70.9], B3: [147, 245, -12.9, 47.0, -37.3, 67.9], A3: [53, 246, -15.9, 49.0, -37.3, 64.9], C3: [255, 240, -8.9, 49.0, -37.3, 69.9], G3: [642, 244, 8.1, 43.0, -33.3, 62.9], A6: [55, 537, -19.9, 5.0, 39.7, 34.9], C6: [242, 545, -8.9, 4.0, 39.7, 39.9], D6: [348, 540, -2.9, 4.0, 39.7, 39.9], E6: [449, 547, 2.1, 5.0, 39.7, 37.9], G6: [634, 541, 13.1, 6.0, 39.7, 31.9], F5: [543, 441, 6.1, 9.0, 39.7, 21.9], D5: [341, 435, -3.9, 5.0, 39.7, 25.9], A5: [47, 434, -18.9, 9.0, 39.7, 22.9], B5: [147, 436, -13.9, 8.0, 39.7, 24.9], B4: [154, 336, -12.9, 17.0, 30.7, 19.9], A4: [57, 342, -17.9, 14.0, 30.7, 18.9], G4: [641, 343, 9.1, 29.0, 0.7, 44.9], E4: [444, 339, 0.1, 27.0, 0.7, 50.9], D4: [343, 338, -3.9, 27.0, 0.7, 50.9], E3: [447, 238, 0.1, 28.0, 0.7, 39.9] };
  let cellSel = null;
  const HV = [-34, -200, 940, 834], HAND_LEN = 230, HAND_S = HAND_LEN / Math.hypot(A_T[0] - A_W[0], A_T[1] - A_W[1]);
  function handPos(n) { if (!n) return [570, -30]; const c = n.charCodeAt(0) - 65, r = +n[1] - 1; return [c * 100 + 50, r * 100 + 50]; }
  function cells() {
    const svg = $("rb-cells"); if (!svg) return;
    const V = (svg.clientWidth || 999) < 420 ? [-12, -170, 790, 790] : HV, k = V[2] / (svg.clientWidth || V[2]), fs = 13 * k, narrow = (svg.clientWidth || 999) < 600, dark = darkPaper(svg);
    let s = hatchDef("rb-h4", 7, 1.3), taught = 0;
    s += `<g class="ln th">` + [...Array(COLS + 1).keys()].map(i => `<line x1="${i * 100}" y1="0" x2="${i * 100}" y2="600"/>`).join("") + [...Array(ROWS + 1).keys()].map(i => `<line x1="0" y1="${i * 100}" x2="700" y2="${i * 100}"/>`).join("") + `</g><rect class="ln" x="0" y="0" width="700" height="600"/>`;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const n = cellName(c, r), d = CELL[n], x = c * 100, y = r * 100, sel = cellSel === n;
      s += `<g class="rb-cell${d ? " on" : ""}${sel ? " sel" : ""}" data-n="${n}" role="button" tabindex="${n === (cellSel || "A1") ? 0 : -1}" aria-label="${n}, ${d ? "pose taught" : "no pose"}"><rect class="hit" x="${x}" y="${y}" width="100" height="100"/>`;
      if (d) { taught++; s += `<circle cx="${x + 50}" cy="${y + 50}" r="36" class="ln" style="fill:${sel ? "var(--spot)" : "url(#rb-h4)"};stroke-width:2px"/><circle cx="${x + 50}" cy="${y + 50}" r="26" class="ln th" style="fill:none"/>`; }
      else s += `<circle cx="${x + 50}" cy="${y + 50}" r="34" class="ln th dash" style="fill:none"/>`;
      if (!(narrow && d)) s += `<text x="${x + 6}" y="${y + 6 + fs}" style="font-size:${fs}px">${n}</text>`;
      s += `</g>`;
    }
    const hp = handPos(cellSel), b = PIECE.hand.box, mode = dark ? "d" : "l";
    if (!svg.querySelector("#c-cells") || svg.dataset.mode !== mode) { svg.dataset.mode = mode; svg.innerHTML = `<g id="c-cells"></g><g class="rb-hand" id="c-hand"><g transform="rotate(30) scale(${-HAND_S} ${HAND_S}) translate(${-A_T[0]} ${-A_T[1]})"><g style="fill:var(--bg)">${underlay("hand")}</g><image href="${ART}arm-hand${dark ? "-dark" : ""}.webp" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}"/></g></g>`; }
    svg.querySelector("#c-cells").innerHTML = s; svg.querySelector("#c-hand").style.transform = `translate(${hp[0]}px,${hp[1]}px)`;
    svg.setAttribute("viewBox", V.join(" ")); svg.style.setProperty("--ar", V[2] + " / " + V[3]);
  }
  function cellSay(n) {
    const el = $("rb-cell-say"); if (!el) return; const d = CELL[n];
    el.textContent = d ? `${n}: pan ${f1(d[2])}, lift ${f1(d[3])}, elbow ${f1(d[4])}, wrist flex ${f1(d[5])}, in the units of the older scripts, minus 100 to 100. Stored pixel ${d[0]}, ${d[1]}.` : `${n}: no pose. A token that comes to rest here cannot be placed by the arm, and the code asks me to drop it myself.`;
  }
  function cellsInit() {
    const svg = $("rb-cells"); if (!svg) return;
    const pick = n => { cellSel = n; cells(); const g = svg.querySelector(`[data-n="${n}"]`); if (g) g.focus({ preventScroll: true }); cellSay(n); };
    svg.addEventListener("click", e => { const g = e.target.closest("[data-n]"); if (g) pick(g.dataset.n); });
    svg.addEventListener("keydown", e => { const g = e.target.closest("[data-n]"); if (!g) return; const n = g.dataset.n; let c = n.charCodeAt(0) - 65, r = +n[1] - 1;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(n); return; }
      if (e.key === "ArrowLeft") c--; else if (e.key === "ArrowRight") c++; else if (e.key === "ArrowUp") r--; else if (e.key === "ArrowDown") r++; else return; e.preventDefault();
      c = clamp(c, 0, COLS - 1); r = clamp(r, 0, ROWS - 1); pick(cellName(c, r)); });
    watch(svg, cells);
  }

  // ====================================================================================== the last token follows the paper
  function lastToken() { const im = document.querySelector(".rb-token"); if (!im) return; const light = im.getAttribute("src"); im.dataset.light = im.dataset.light || light; const set = () => { im.src = darkPaper(im) ? im.dataset.dark : im.dataset.light; }; redraws.push(set); set(); }

  // ====================================================================================== the film: plays while it is on screen, pauses when it is not, and stands still under reduced motion
  function clipInit() {
    const v = $("rb-clip"), b = $("rb-clip-btn"); if (!v || !b) return;
    let held = reduce.matches, vis = false;   // held: the reader paused it, or reduced motion asked for a still
    const label = () => { b.textContent = v.paused ? "Play" : "Pause"; };
    const go = () => { if (vis && !held) v.play().catch(() => {}); else v.pause(); label(); };
    new IntersectionObserver(es => { vis = es[0].isIntersecting; go(); }, { threshold: .35 }).observe(v);
    b.addEventListener("click", () => { held = !v.paused; if (held) v.pause(); else v.play().catch(() => {}); label(); });
    v.addEventListener("play", label); v.addEventListener("pause", label);
    reduce.addEventListener && reduce.addEventListener("change", e => { held = e.matches; go(); });
    label();
  }

  // ====================================================================================== go
  function start() { puck(); visInit(); floatInit(); cellsInit(); mmInit(); ikInit(); fitInit(); lastToken(); clipInit(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
