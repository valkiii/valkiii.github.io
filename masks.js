// Topic masks for the home page dot engine. A mask is a monochrome PNG, subject light on black
// (assets/masks/<slot>.png, see tools/topic_images.py). Its brightness is sampled into N points: density and the
// per-point "lum" follow the tones, so shading comes from how many dots survive, not from outlines.
// A slot without a mask stays empty and is reported as pending; nothing is drawn from geometry.
(function (root) {
  "use strict";
  const rngOf = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const S = 512, C = S / 2;

  function load(slots, base) {
    return Promise.all(slots.map(s => new Promise(ok => {
      const im = new Image(); im.onload = () => ok([s, im]); im.onerror = () => ok([s, null]); im.src = base + s + ".png";
    }))).then(list => Object.fromEntries(list));
  }

  // → { P: Float32Array(N*4) x y z lum, focal: [x, y], box: [x0, y0, x1, y1] } in unit space (y down)
  // focalUV (optional): [u, v] in image fractions, to aim the crosshair somewhere other than the brightest region
  function sample(img, N, seed, focalUV) {
    const r = rngOf(seed);
    const cv = document.createElement("canvas"); cv.width = cv.height = S;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, S, S);
    const k = Math.min(S / img.naturalWidth, S / img.naturalHeight) * .96, w = img.naturalWidth * k, h = img.naturalHeight * k;
    ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
    const d = ctx.getImageData(0, 0, S, S).data, L = new Float32Array(S * S), W = new Float32Array(S * S);
    let tot = 0;
    for (let i = 0; i < S * S; i++) {
      const l = (d[4 * i] * .299 + d[4 * i + 1] * .587 + d[4 * i + 2] * .114) / 255;
      L[i] = l; if (l > .035) tot += Math.pow(l, .9); W[i] = tot;  // running total over every pixel keeps W sorted
    }
    const P = new Float32Array(N * 4);
    for (let n = 0; n < N; n++) {
      const q = r() * tot; let lo = 0, hi = S * S - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (W[m] < q) lo = m + 1; else hi = m; }
      const l = L[lo];
      P[4 * n] = (lo % S + r() - C) / C; P[4 * n + 1] = ((lo / S | 0) + r() - C) / C;
      const px = P[4 * n], py = P[4 * n + 1];   // relief from brightness on a shallow dome, so a turn reads as a solid, not a card
      P[4 * n + 2] = (l - .5) * .3 + .12 * Math.max(0, 1 - px * px - py * py) + (r() - .5) * .04; P[4 * n + 3] = l;
    }
    // focal core: the brightest region after a wide blur (box blur on a 64-grid)
    const G = 64, g = new Float32Array(G * G);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) g[(y * G / S | 0) * G + (x * G / S | 0)] += L[y * S + x] * L[y * S + x];
    let best = 0, bi = 0;
    for (let y = 3; y < G - 3; y++) for (let x = 3; x < G - 3; x++) {
      let s = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) s += g[(y + b) * G + x + a];
      if (s > best) { best = s; bi = y * G + x; }
    }
    const focal = [((bi % G) + .5) / G * 2 - 1, ((bi / G | 0) + .5) / G * 2 - 1];
    if (focalUV) { focal[0] = ((S - w) / 2 + focalUV[0] * w - C) / C; focal[1] = ((S - h) / 2 + focalUV[1] * h - C) / C; }
    // fit the inked part, not the whole square, to the plate: most masks are a subject on wide black margins
    const xs = [], ys = [];
    for (let n = 0; n < N; n += 7) { xs.push(P[4 * n]); ys.push(P[4 * n + 1]); }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (a, f) => a[a.length * f | 0], mx = (q(xs, .03) + q(xs, .97)) / 2, my = (q(ys, .03) + q(ys, .97)) / 2;
    const k2 = .82 / Math.max(.2, (q(xs, .97) - q(xs, .03)) / 2, (q(ys, .97) - q(ys, .03)) / 2);
    for (let n = 0; n < N; n++) { P[4 * n] = (P[4 * n] - mx) * k2; P[4 * n + 1] = (P[4 * n + 1] - my) * k2; }
    focal[0] = (focal[0] - mx) * k2; focal[1] = (focal[1] - my) * k2;
    return finish(P, N, focal);
  }

  // a slot whose mask has not been supplied: an empty frame (every point has lum 0, so the shader drops it)
  function empty(N) {
    const P = new Float32Array(N * 4), r = rngOf(5);
    for (let n = 0; n < N; n++) { P[4 * n] = (r() - .5) * .6; P[4 * n + 1] = (r() - .5) * .6; }
    return { P, focal: [0, 0], box: [-.3, -.3, .3, .3] };
  }

  // the index plate: not a picture but a surface. Three twisted bands wound round a seven-lobed ring, points
  // spread evenly over each band; where a band turns edge-on the dots stack into a crease (dark ink on paper,
  // a bright ridge on x-ray). Points sit on 26 lines across each band, as in a stippled engraving.
  function ribbon(N, seed) {
    const r = rngOf(seed), P = new Float32Array(N * 4), TAU = Math.PI * 2;
    // five bands that disagree: each has its own size, centre, tilt and rhythm, its lines fan out and fray in places, and
    // one line in six has come loose and wanders off on its own
    const bands = [
      { R: .56, a: .2, f: 7, ph: 0, tw: 5, w: .13, z: .22, ox: .02, oy: -.03, tx: .1, ty: .2 }, { R: .62, a: .15, f: 5, ph: 1.9, tw: -4, w: .11, z: .26, ox: -.05, oy: .02, tx: -.3, ty: .1 },
      { R: .47, a: .27, f: 8, ph: 3.8, tw: 6, w: .1, z: .18, ox: .04, oy: .05, tx: .25, ty: -.35 }, { R: .68, a: .13, f: 4, ph: 5.1, tw: -7, w: .07, z: .34, ox: .03, oy: .02, tx: -.15, ty: .5 },
      { R: .4, a: .34, f: 6, ph: 2.7, tw: 3, w: .075, z: .3, ox: -.04, oy: -.05, tx: .45, ty: .25 }];
    const share = [.36, .65, .86, .95, 1], LINES = 17;
    const loose = bands.map(() => Array.from({ length: LINES }, () => ({ on: r() < .17, a: .05 + .13 * r(), f: 2 + Math.floor(r() * 5), ph: r() * TAU, z: r() - .5 })));
    for (let n = 0; n < N; n++) {
      const pick = r(), q = share.findIndex(s => pick <= s), b = bands[q], u = r() * TAU, line = Math.floor(r() * LINES), L = loose[q][line];
      const v = ((line + .5) / LINES - .5) * 2 + (r() - .5) * .02;
      const R = b.R * (1 + b.a * Math.sin(b.f * u + b.ph) + .09 * Math.sin(3 * u + 2 * b.ph) + .035 * Math.sin(11 * u + 5 * b.ph) + .07 * Math.sin(2 * u + b.ph * 3));
      const th = b.tw * u / 2 + 1.2 * Math.sin(b.f * u + b.ph * 1.3) + .7 * Math.sin(3 * u + b.ph);  // the band twists as it goes round
      const fray = Math.pow(Math.max(0, Math.sin(2 * u + b.ph * 1.7)), 3);                             // here it opens like an old rope
      const w = b.w * (1 + .45 * Math.sin(b.f * u + b.ph + 1) + .9 * fray), wob = fray * .035 * Math.sin((9 + line % 5) * u + line * 2.4);
      const off = L.on ? L.a * Math.sin(L.f * u + L.ph) : 0, k = v * w * Math.cos(th) + wob + off, h = v * w * Math.sin(th) + (L.on ? L.z * .3 : 0);
      const x = R * Math.cos(u) + k * Math.cos(u) + b.ox, y = R * Math.sin(u) + k * Math.sin(u) + b.oy, z = b.z * Math.sin((b.f - 2) * u + b.ph) + h;
      const dust = r() < .025 ? .1 * Math.pow(r(), .5) : .003;                                          // a little of it has shaken off
      P[4 * n] = x + (r() - .5) * dust * 2; P[4 * n + 1] = y + (r() - .5) * dust * 2; P[4 * n + 2] = z + b.tx * x * .5 + b.ty * y * .5;
      P[4 * n + 3] = (L.on ? .6 : .68) + .3 * (1 - Math.pow(Math.abs(v), 6)) * (1 - .4 * fray) + .08 * r();
    }
    return finish(P, N, [0, 0]);
  }

  // box from the 2nd/98th percentiles (strays ignored); points sorted by bearing round the focal core, so a change
  // of topic carries each point to a similar bearing and reads as the form unwinding
  function finish(P, N, focal) {
    const xs = [], ys = [];
    for (let n = 0; n < N; n += 7) if (P[4 * n + 3] > .12) { xs.push(P[4 * n]); ys.push(P[4 * n + 1]); }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const pc = (a, f) => a.length ? a[Math.min(a.length - 1, a.length * f | 0)] : 0;
    const box = [pc(xs, .02), pc(ys, .02), pc(xs, .98), pc(ys, .98)];
    // counting sort on the quantised bearing: O(N), keeps a 120k-point mask well under 50 ms
    const BINS = 4096, bin = new Uint16Array(N), start = new Uint32Array(BINS + 1);
    for (let n = 0; n < N; n++) { const a = Math.atan2(P[4 * n + 1] - focal[1], P[4 * n] - focal[0]); bin[n] = Math.min(BINS - 1, (a + Math.PI) / (2 * Math.PI) * BINS | 0); start[bin[n] + 1]++; }
    for (let b = 0; b < BINS; b++) start[b + 1] += start[b];
    const out = new Float32Array(N * 4);
    for (let n = 0; n < N; n++) out.set(P.subarray(4 * n, 4 * n + 4), 4 * start[bin[n]]++);
    return { P: out, focal, box };
  }

  root.MonographMasks = { load, sample, empty, ribbon, rngOf };
})(window);
