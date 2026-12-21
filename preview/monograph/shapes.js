// Topic shapes for the monograph dot engine. Each shape is sampled once into N target points in a unit space
// (x, y in about -1..1, y down, z for depth) with a luminance per point, plus a few named anchors for the crimson
// telemetry. To add a topic: add an entry with either paint(ctx, S) (white on black, sampled by brightness and
// edges) or points(N, rng) (direct 3D generator), its anchors, and how it turns (yaw/roll speed, tilt).
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  const rngOf = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gauss = r => { let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) * 0.866; };
  const S = 360, C = S / 2;
  const toUnit = (x, y) => [(x - C) / C, (y - C) / C, 0];

  // brightness + edge sampler over an offscreen canvas
  function sampleCanvas(paint, N, r, photo) {
    const cv = document.createElement("canvas"); cv.width = cv.height = S;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, S, S); ctx.fillStyle = ctx.strokeStyle = "#fff";
    paint(ctx, r);
    const d = ctx.getImageData(0, 0, S, S).data, L = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) L[i] = d[4 * i] / 255;
    const W = new Float32Array(S * S), E = new Float32Array(S * S); let tot = 0;
    // W is the running total over every pixel (border pixels add nothing), so it stays sorted for the search below
    for (let i = 0; i < S * S; i++) {
      const x = i % S, y = i / S | 0;
      if (x > 0 && y > 0 && x < S - 1 && y < S - 1) {
        const e = Math.min(1, (Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + S] - L[i - S])) * 1.5), w = photo ? Math.pow(L[i], 1.25) * .8 + e * .7 : Math.pow(L[i], 1.6) * .55 + e * 1.2;
        E[i] = e; if (w > .02) tot += w;
      }
      W[i] = tot;
    }
    const pts = new Float32Array(N * 3), lum = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const q = r() * tot; let lo = 0, hi = S * S - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (W[m] < q) lo = m + 1; else hi = m; }
      const x = lo % S + r(), y = (lo / S | 0) + r(), l = Math.max(L[lo], E[lo]);
      pts[3 * k] = (x - C) / C; pts[3 * k + 1] = (y - C) / C; pts[3 * k + 2] = (L[lo] - .5) * .22 + (r() - .5) * .08;
      lum[k] = Math.min(1, .2 + .8 * l);
    }
    return { pts, lum };
  }

  // a real photo (subject cut out on black, see tools/topic_images.py) → a tonal stipple: density follows brightness
  // with a gentle gamma, detail (edges) adds more, so faces and folds read like an etching
  function sampleImage(img, N, r) {
    return sampleCanvas(c => {
      const k = Math.min(S / img.naturalWidth, S / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      c.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
    }, N, r, true);
  }
  // anchors for the crimson nodes: k-means centres of the brightest points, the densest one first
  function anchorsFrom(pts, lum, r) {
    const P = []; for (let i = 0; i < lum.length; i += 3) if (lum[i] > .6) P.push([pts[3 * i], pts[3 * i + 1]]);
    if (P.length < 20) return [[0, 0, 0]];
    let C = Array.from({ length: 5 }, () => P[r() * P.length | 0].slice()), cnt = [];
    for (let it = 0; it < 10; it++) {
      const sum = C.map(() => [0, 0]); cnt = C.map(() => 0);
      for (const p of P) { let b = 0, bd = 9; C.forEach((c, j) => { const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2; if (d < bd) { bd = d; b = j; } }); sum[b][0] += p[0]; sum[b][1] += p[1]; cnt[b]++; }
      C = C.map((c, j) => cnt[j] ? [sum[j][0] / cnt[j], sum[j][1] / cnt[j]] : c);
    }
    const f = cnt.indexOf(Math.max(...cnt)), focal = C[f], rest = C.filter((_, j) => j !== f);
    rest.sort((a, b) => Math.atan2(a[1] - focal[1], a[0] - focal[0]) - Math.atan2(b[1] - focal[1], b[0] - focal[0]));
    return [focal, ...rest].map(([x, y]) => [x, y, 0]);
  }

  const SHAPES = {
    // a stippled radiolarian: the old sphere, now a lattice shell with holes and spines
    hero: {
      label: "SPECIMEN", yaw: .07, tilt: .35,
      anchors: [[0, 0, 0], [.42, -.62, .1], [.7, -.25, .1], [.74, .12, .05], [.52, .55, .1]],
      points(N, r) {
        const holes = Array.from({ length: 44 }, () => { const v = unitVec(r); return [v, .16 + r() * .2]; });
        const spines = Array.from({ length: 34 }, () => [unitVec(r), .25 + r() * .2]);
        const pts = new Float32Array(N * 3), lum = new Float32Array(N); let k = 0;
        while (k < N) {
          const t = r();
          if (t < .1) { // spine
            const [v, len] = spines[r() * spines.length | 0], s = Math.pow(r(), 1.7), rad = .72 + s * len, j = (1 - s) * .02;
            set(k++, v[0] * rad + gauss(r) * j, v[1] * rad + gauss(r) * j, v[2] * rad + gauss(r) * j, .55 + .45 * (1 - s)); continue;
          }
          if (t < .16) { const v = unitVec(r), rad = Math.cbrt(r()) * .6; set(k++, v[0] * rad, v[1] * rad, v[2] * rad, .18); continue; }
          const v = unitVec(r); let near = 9;
          for (const [h, hr] of holes) near = Math.min(near, Math.acos(Math.max(-1, Math.min(1, v[0] * h[0] + v[1] * h[1] + v[2] * h[2]))) - hr);
          if (near < 0 && r() > .03) continue;
          const rim = near >= 0 && near < .035, rad = .72 + gauss(r) * (rim ? .006 : .014);
          if (!rim && r() > .5) continue;
          set(k++, v[0] * rad, v[1] * rad, v[2] * rad, rim ? 1 : .5);
        }
        return { pts, lum };
        function set(i, x, y, z, l) { pts[3 * i] = x; pts[3 * i + 1] = y; pts[3 * i + 2] = z; lum[i] = l; }
      },
    },
    // play: a tumbling die
    play: {
      label: "PLAY", yaw: .16, roll: .05, tilt: .55,
      anchors: [[0, 0, 0], [-.5, -.5, -.5], [.5, -.5, .5], [.5, .5, -.5], [-.5, .5, .5]],
      points(N, r) {
        const h = .5, pts = new Float32Array(N * 3), lum = new Float32Array(N);
        const pips = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
        const face = (f, u, v) => { // face f in 0..5 → 3D point with u, v in -h..h
          const ax = f >> 1, s = f & 1 ? 1 : -1, p = [0, 0, 0]; p[ax] = s * h; p[(ax + 1) % 3] = u; p[(ax + 2) % 3] = v; return p;
        };
        for (let k = 0; k < N; k++) {
          const t = r(); let p, l;
          if (t < .34) { const e = r() * 12 | 0, ax = e >> 2, a = e & 1 ? h : -h, b = e & 2 ? h : -h; p = [0, 0, 0]; p[ax] = (r() * 2 - 1) * h; p[(ax + 1) % 3] = a; p[(ax + 2) % 3] = b; l = 1; }
          else if (t < .72) { const f = r() * 6 | 0, list = pips[f + 1], [pu, pv] = list[r() * list.length | 0], a = r() * TAU, rr = Math.sqrt(r()) * .085; p = face(f, pu * .25 + Math.cos(a) * rr, pv * .25 + Math.sin(a) * rr); l = .95; }
          else { p = face(r() * 6 | 0, (r() * 2 - 1) * h, (r() * 2 - 1) * h); l = .22; }
          pts.set(p.map(x => x * 1.3), 3 * k); lum[k] = l;
        }
        return { pts, lum };
      },
    },
    // vision: an eye, iris fibres and all
    vision: {
      label: "VISION", sway: .2,
      anchors: [toUnit(180, 180), toUnit(22, 180), toUnit(102, 130), toUnit(180, 110), toUnit(258, 130), toUnit(338, 180)],
      paint(c) {
        c.lineWidth = 3; c.beginPath(); c.moveTo(20, 180); c.quadraticCurveTo(180, 40, 340, 180); c.quadraticCurveTo(180, 320, 20, 180); c.stroke();
        c.globalAlpha = .1; c.fill(); c.globalAlpha = 1;
        const g = c.createRadialGradient(180, 180, 30, 180, 180, 80); g.addColorStop(0, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(255,255,255,.25)");
        c.fillStyle = g; c.beginPath(); c.arc(180, 180, 78, 0, TAU); c.fill(); c.fillStyle = "#fff";
        c.lineWidth = 1; c.globalAlpha = .55;
        for (let i = 0; i < 150; i++) { const a = i / 150 * TAU; c.beginPath(); c.moveTo(180 + Math.cos(a) * 36, 180 + Math.sin(a) * 36); c.lineTo(180 + Math.cos(a + .05) * 78, 180 + Math.sin(a + .05) * 78); c.stroke(); }
        c.globalAlpha = 1; c.fillStyle = "#000"; c.beginPath(); c.arc(180, 180, 32, 0, TAU); c.fill();
        c.fillStyle = "#fff"; c.beginPath(); c.arc(203, 158, 9, 0, TAU); c.fill();
        c.lineWidth = 1.5; c.globalAlpha = .45; c.beginPath(); c.arc(180, 250, 190, -2.3, -.84); c.stroke(); c.globalAlpha = 1;
      },
    },
    // robots: the biped duck
    robots: {
      label: "ROBOTS", sway: .22,
      anchors: [toUnit(165, 170), toUnit(124, 282), toUnit(140, 222), toUnit(225, 135), toUnit(268, 62), toUnit(318, 66)],
      paint(c) {
        c.lineWidth = 2; c.globalAlpha = .4; c.beginPath(); c.ellipse(165, 170, 96, 60, -.12, 0, TAU); c.fill(); c.globalAlpha = 1; c.stroke();
        c.globalAlpha = .7; c.lineWidth = 1; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(95, 170 + i * 16); c.lineTo(235, 155 + i * 16); c.stroke(); }
        c.globalAlpha = .5; c.beginPath(); c.moveTo(72, 160); c.lineTo(40, 128); c.lineTo(84, 140); c.fill();
        c.globalAlpha = .55; c.lineWidth = 26; c.lineCap = "round"; c.beginPath(); c.moveTo(225, 135); c.lineTo(258, 80); c.stroke();
        c.globalAlpha = .6; c.beginPath(); c.arc(266, 62, 34, 0, TAU); c.fill(); c.globalAlpha = 1; c.lineWidth = 2; c.stroke();
        c.beginPath(); c.moveTo(294, 52); c.lineTo(342, 66); c.lineTo(294, 80); c.fill();
        c.fillStyle = "#000"; c.beginPath(); c.arc(276, 54, 6, 0, TAU); c.fill(); c.fillStyle = "#fff";
        c.lineWidth = 12; c.globalAlpha = .65;
        for (const [hx, kx, fx] of [[140, 124, 152], [200, 216, 240]]) { c.beginPath(); c.moveTo(hx, 222); c.lineTo(kx, 282); c.lineTo(fx, 330); c.stroke(); }
        c.globalAlpha = 1; c.lineWidth = 4;
        for (const [a, b] of [[128, 176], [214, 262]]) { c.beginPath(); c.moveTo(a, 334); c.lineTo(b, 334); c.stroke(); }
        for (const [x, y] of [[140, 222], [200, 222], [124, 282], [216, 282]]) { c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill(); }
      },
    },
    // data: a spiral cluster, like a galaxy of points
    data: {
      label: "DATA", roll: .05, tilt: .28,
      anchors: [[0, 0, 0], [.12, .21, 0], [-.21, .35, 0], [-.57, -.01, 0], [-.36, -.65, 0], [.2, -.78, 0]], // along one arm
      points(N, r) {
        const pts = new Float32Array(N * 3), lum = new Float32Array(N);
        for (let k = 0; k < N; k++) {
          const t = r(); let x, y, l;
          if (t < .16) { x = gauss(r) * .1; y = gauss(r) * .1; l = 1; }
          else if (t < .8) { const arm = r() < .5 ? 0 : Math.PI, s = Math.pow(r(), .8), a = arm + s * 2.7 * Math.PI * .62, rad = .08 + s * .82, sc = .03 + s * .06;
            x = Math.cos(a) * rad + gauss(r) * sc; y = Math.sin(a) * rad + gauss(r) * sc; l = .95 - s * .55; }
          else { const a = r() * TAU, rad = Math.abs(gauss(r)) * .6; x = Math.cos(a) * rad; y = Math.sin(a) * rad; l = .15; }
          pts[3 * k] = x; pts[3 * k + 1] = y; pts[3 * k + 2] = gauss(r) * .04; lum[k] = l;
        }
        return { pts, lum };
      },
    },
    // tools: two meshing gears
    tools: {
      label: "TOOLS", sway: .2,
      anchors: [toUnit(150, 195), toUnit(44, 250), toUnit(150, 77), toUnit(285, 92), toUnit(330, 120)],
      paint(c) {
        const gear = (x, y, R, n, dep) => {
          c.beginPath();
          for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * TAU, rr = (i % 4 < 2) ? R : R - dep; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
          c.closePath(); c.globalAlpha = .32; c.fill(); c.globalAlpha = 1; c.lineWidth = 2.5; c.stroke();
          c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R * .52, 0, TAU); c.stroke();
          c.beginPath(); c.arc(x, y, R * .2, 0, TAU); c.fill();
          c.fillStyle = "#000"; c.beginPath(); c.arc(x, y, R * .08, 0, TAU); c.fill(); c.fillStyle = "#fff";
          for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; c.beginPath(); c.moveTo(x + Math.cos(a) * R * .2, y + Math.sin(a) * R * .2); c.lineTo(x + Math.cos(a) * R * .52, y + Math.sin(a) * R * .52); c.stroke(); }
        };
        gear(150, 195, 118, 14, 18); gear(285, 92, 56, 9, 12);
      },
    },
    // teach: an open book with notation rising from it
    teach: {
      label: "TEACH", sway: .2,
      anchors: [toUnit(180, 250), toUnit(28, 175), toUnit(110, 128), toUnit(180, 70), toUnit(252, 122), toUnit(332, 175)],
      paint(c) {
        const page = s => { c.beginPath(); c.moveTo(180, 190); c.quadraticCurveTo(180 + s * 70, 160, 180 + s * 152, 175); c.lineTo(180 + s * 152, 310); c.quadraticCurveTo(180 + s * 70, 296, 180, 330); c.closePath(); };
        for (const s of [-1, 1]) { page(s); c.globalAlpha = .14; c.fill(); c.globalAlpha = 1; c.lineWidth = 2; c.stroke();
          c.lineWidth = 1.4; c.globalAlpha = .6; c.setLineDash([7, 4, 12, 4]);
          for (let i = 0; i < 9; i++) { const y = 200 + i * 12; c.beginPath(); c.moveTo(180 + s * 16, y + 4); c.quadraticCurveTo(180 + s * 70, y - 22 + i * .6, 180 + s * 138, y - 6 + i * .4); c.stroke(); }
          c.setLineDash([]); c.globalAlpha = 1; }
        c.lineWidth = 3; c.beginPath(); c.moveTo(180, 190); c.lineTo(180, 330); c.stroke();
        c.font = "300 46px Georgia, serif"; c.textAlign = "center"; c.globalAlpha = .9;
        c.fillText("Σ", 180, 92); c.globalAlpha = .6; c.font = "300 30px Georgia, serif"; c.fillText("∂", 110, 128); c.fillText("π", 252, 122); c.globalAlpha = .4; c.fillText("x²", 70, 70); c.fillText("∫", 300, 60);
      },
    },
    // outro: networks, grown like a river delta or lightning
    networks: {
      label: "NETWORKS", sway: .16,
      anchors: [toUnit(180, 180)],
      paint(c, r) {
        const nodes = [];
        const grow = (x, y, a, w, life) => {
          while (life-- > 0 && w > .35) {
            const nx = x + Math.cos(a) * 7, ny = y + Math.sin(a) * 7;
            c.lineWidth = w; c.globalAlpha = Math.min(1, .35 + w * .25); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
            x = nx; y = ny; a += (r() - .5) * .55; w *= .985;
            if (r() < .09) { nodes.push([x, y]); grow(x, y, a + (r() < .5 ? -1 : 1) * (.4 + r() * .5), w * .7, life * .7); }
            if (x < 6 || y < 6 || x > S - 6 || y > S - 6) break;
          }
          nodes.push([x, y]);
        };
        for (let i = 0; i < 6; i++) grow(180, 180, i / 6 * TAU + r() * .4, 4.2, 60);
        c.globalAlpha = .22; c.lineWidth = .8;
        nodes.forEach((p, i) => nodes.slice(i + 1).forEach(q => { if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 46 && r() < .5) { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); } }));
        c.globalAlpha = 1; nodes.forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill(); });
        const g = c.createRadialGradient(180, 180, 0, 180, 180, 30); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(140, 140, 80, 80);
        // anchors: the four branch ends furthest out
        const far = nodes.map(p => [Math.hypot(p[0] - 180, p[1] - 180), p]).sort((a, b) => b[0] - a[0]);
        const pick = []; for (const [, p] of far) { if (pick.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 120)) pick.push(p); if (pick.length === 4) break; }
        pick.sort((p, q) => Math.atan2(p[1] - 180, p[0] - 180) - Math.atan2(q[1] - 180, q[0] - 180)); // a ring round the delta, not an X through it
        SHAPES.networks.anchors = [toUnit(180, 180), ...pick.map(p => toUnit(p[0], p[1]))];
      },
    },
  };

  function unitVec(r) { const z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; }

  // sample every shape to N points (seeded, so the page looks the same on every visit)
  function build(N, keys, photos = {}) {
    const out = {};
    keys.forEach((key, i) => {
      const r = rngOf(1009 * (i + 1)), img = photos[key];
      let sh = SHAPES[key], pts, lum;
      if (img) {
        ({ pts, lum } = sampleImage(img, N, r));
        sh = { label: key.toUpperCase(), sway: .12, ...(SHAPES[key] && { label: SHAPES[key].label }), points: null, paint: null, yaw: 0, roll: 0, tilt: 0 };
        sh.anchors = anchorsFrom(pts, lum, r);
      } else ({ pts, lum } = sh.points ? sh.points(N, r) : sampleCanvas(sh.paint, N, r));
      // order the points by angle round the centre: particle i keeps a similar bearing from shape to shape,
      // so a change of topic reads as the form unwinding, not as a random swap
      const idx = Array.from({ length: N }, (_, k) => k), ang = idx.map(k => Math.atan2(pts[3 * k + 1], pts[3 * k]));
      idx.sort((a, b) => ang[a] - ang[b]);
      const P = new Float32Array(N * 3), Lm = new Float32Array(N);
      idx.forEach((k, j) => { P[3 * j] = pts[3 * k]; P[3 * j + 1] = pts[3 * k + 1]; P[3 * j + 2] = pts[3 * k + 2]; Lm[j] = lum[k]; });
      out[key] = { ...sh, key, P, L: Lm, anchors: sh.anchors };
    });
    return out;
  }
  root.MonographShapes = { build, list: SHAPES, rngOf };
})(window);
