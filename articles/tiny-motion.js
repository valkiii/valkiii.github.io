/* Eulerian magnification story. Every drawing here comes from data/media/stories/eulerian/:
   data.json  = numbers computed by my Python project (evm/, tools/eulerian_data.py) from MIT's face clip (the average green of a face
                over 10 s, the colour the live code adds to blocks of a shaky copy of it, no frame kept) and a few numbers read off
                the project's own test clip. The slices are one row of pixels of that test clip, never a picture of anyone.
   bowl-hd.jpg = the poster's bowl, cleaned of the frame, labels and dots (1300 px, grey).
   The bowl is a drawing: the page adds a tiny ripple to it and runs its own small JavaScript version of MIT's linear method on it.
   The teaching sheets (waves, band, edge, limits, recipe) compute everything here, in the page: a plain discrete Fourier transform of
   the face trace, and a one dimensional edge magnified by brightness and by phase.
   Colours come from the CSS variables of the element a drawing sits in, so Paper and X-ray both work, and the flipped and
   flooded sheets too. */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TAU = Math.PI * 2, MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace', MINUS = "\u2212";
  const num = (v, d = 1) => (v < 0 ? MINUS : "") + Math.abs(v).toFixed(d);

  /* ---------- plumbing: colours, canvas size, redraw on resize and theme, run only on screen ---------- */
  const px = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgbOf = s => { px.fillStyle = "#000"; px.fillStyle = s; px.fillRect(0, 0, 1, 1); const d = px.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const pal = el => { const cs = getComputedStyle(el), g = n => cs.getPropertyValue(n).trim(); return { ink: g("--ink"), bg: g("--bg"), spot: g("--spot") || g("--ink"), ink2: g("--ink-2") || g("--ink"), line: g("--line-2") || g("--ink"), disp: g("--display") }; };
  const fit = c => {
    const r = c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w, h };
  };
  const mods = [];
  const register = (c, m) => {
    m.c = c;
    const re = () => { m.P = pal(c); Object.assign(m, fit(c)); m.draw(); };
    m.relayout = re; mods.push(m);
    let t; new ResizeObserver(() => { cancelAnimationFrame(t); t = requestAnimationFrame(re); }).observe(c);
    re();
  };
  document.addEventListener("themechange", () => mods.forEach(m => { m.P = pal(m.c); m.draw(); }));
  const onScreen = (el, on, off) => new IntersectionObserver(es => es.forEach(e => (e.isIntersecting ? on : off)()), { rootMargin: "80px" }).observe(el);
  const loop = (el, step) => {
    let run = false, raf = 0;
    const tick = t => { if (!run) return; step(t); raf = requestAnimationFrame(tick); };
    onScreen(el, () => { if (!run) { run = true; raf = requestAnimationFrame(tick); } }, () => { run = false; cancelAnimationFrame(raf); });
  };
  const text = (g, s, x, y, o = {}) => { g.font = `400 ${o.size || 13}px ${MONO}`; g.textAlign = o.align || "left"; g.textBaseline = o.base || "alphabetic"; g.fillStyle = o.col; g.fillText(s, x, y); };
  const niceStep = (span, n) => { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; };
  const nf = (v, d) => v.toFixed(d);

  /* ---------- the linear method in a page: pyramid helpers copied from the old dsp.js (5-tap binomial Laplacian pyramid) ---------- */
  const K5 = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16], refl = (i, n) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i);
  const blurDown = (src, w, h) => {
    const w2 = w >> 1, h2 = h >> 1, tmp = new Float32Array(w2 * h), out = new Float32Array(w2 * h2);
    for (let y = 0; y < h; y++) for (let x2 = 0; x2 < w2; x2++) { const x = x2 * 2, o = y * w; tmp[y * w2 + x2] = K5[0] * src[o + refl(x - 2, w)] + K5[1] * src[o + refl(x - 1, w)] + K5[2] * src[o + x] + K5[3] * src[o + refl(x + 1, w)] + K5[4] * src[o + refl(x + 2, w)]; }
    for (let y2 = 0; y2 < h2; y2++) { const y = y2 * 2, r0 = refl(y - 2, h) * w2, r1 = refl(y - 1, h) * w2, r2 = y * w2, r3 = refl(y + 1, h) * w2, r4 = refl(y + 2, h) * w2; for (let x2 = 0; x2 < w2; x2++) out[y2 * w2 + x2] = K5[0] * tmp[r0 + x2] + K5[1] * tmp[r1 + x2] + K5[2] * tmp[r2 + x2] + K5[3] * tmp[r3 + x2] + K5[4] * tmp[r4 + x2]; }
    return out;
  };
  const upsample = (src, w, h) => {
    const W2 = w * 2, H2 = h * 2, tmp = new Float32Array(W2 * h), out = new Float32Array(W2 * H2);
    for (let y = 0; y < h; y++) { const o = y * w; for (let X = 0; X < W2; X++) { const j = X >> 1; tmp[y * W2 + X] = (X & 1) ? .5 * (src[o + j] + src[o + Math.min(j + 1, w - 1)]) : .125 * src[o + (j > 0 ? j - 1 : 1)] + .75 * src[o + j] + .125 * src[o + (j < w - 1 ? j + 1 : w - 2)]; } }
    for (let Y = 0; Y < H2; Y++) { const j = Y >> 1; if (Y & 1) { const a = j * W2, b = Math.min(j + 1, h - 1) * W2; for (let X = 0; X < W2; X++) out[Y * W2 + X] = .5 * (tmp[a + X] + tmp[b + X]); } else { const a = (j > 0 ? j - 1 : 1) * W2, b = j * W2, c = (j < h - 1 ? j + 1 : h - 2) * W2; for (let X = 0; X < W2; X++) out[Y * W2 + X] = .125 * tmp[a + X] + .75 * tmp[b + X] + .125 * tmp[c + X]; } }
    return out;
  };
  const lapBuild = (img, w, h, levels) => {
    const bands = [], sizes = []; let g = img, cw = w, ch = h;
    for (let l = 0; l < levels - 1; l++) { const d = blurDown(g, cw, ch), u = upsample(d, cw >> 1, ch >> 1), b = new Float32Array(cw * ch); for (let i = 0; i < b.length; i++) b[i] = g[i] - u[i]; bands.push(b); sizes.push([cw, ch]); g = d; cw >>= 1; ch >>= 1; }
    bands.push(g); sizes.push([cw, ch]); return { bands, sizes };
  };
  const expandLevel = (pyr, l) => { let acc = pyr.bands[l]; for (let j = l - 1; j >= 0; j--) acc = upsample(acc, pyr.sizes[j + 1][0], pyr.sizes[j + 1][1]); return acc; };

  /* ============================================================ the bowl */
  /* The sharp print stays still. What the method adds, the part of every pixel's brightness that repeats once a second, is
     computed on a 320 pixel grid from a clip made here, enlarged smoothly and added to the print, signed, pixel by pixel.
     The method is therefore run on the 320 pixel copy, not on the sharp print. A small WebGL shader does the adding; without WebGL2 the same sum is done at 320 and enlarged by the canvas. */
  const BAR_UV = .570;   // the blue bar sits on this fraction of the print's height (the strip under it was redrawn from the mirrored half)
  const geo = (w, h) => { const R = w * .395, cx = w / 2, cy = h / 2, D = 2 * R * 650 / 648, top = cy - D / 2, bt = Math.max(16, w * .034), barC = top + BAR_UV * D; return { R, cx, cy, D, top, bt, barC, barY: barC - bt / 2 }; };
  function bowl(img) {
    const c = $("#ev-bowl"), pc = $("#ev-probe"), sl = $("#ev-alpha"), so = $("#ev-alpha-out"), says = $("#ev-bowl-says");
    const S = 320, P = S * S, N = 90, FS = 30, K = 3, D0 = 0.12, LEVELS = 5, LAMBDA_C = 16, NOISE = 1.5, LAMP = 2, TOPGAIN = 60;   // K = 3 cycles in 3 s: 1 Hz
    const off = document.createElement("canvas"); off.width = off.height = S;
    const og = off.getContext("2d", { willReadFrequently: true }); og.drawImage(img, 0, 0, S, S);
    const idata = og.getImageData(0, 0, S, S), base = new Float32Array(P);
    for (let i = 0; i < P; i++) base[i] = idata.data[i * 4];
    let frames = null, Er = null, Ei = null, Er0 = null, Ei0 = null, cr = null, ci = null, probe = null, ready = false;
    const RG = new Float32Array(2 * P);   // what the method adds, cosine and sine part, at the current gain, in grey levels
    let alpha = 0, frame = 0, lampNow = 0;

    /* --- the clip: 90 frames of the print with a tiny ripple, a lamp and a camera's noise, built a few frames at a time --- */
    const build = async () => {
      const tick = () => new Promise(r => setTimeout(r));
      frames = new Uint8Array(N * P); cr = new Float32Array(P); ci = new Float32Array(P);
      let a = 20121 >>> 0; const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const M = 1 << 17, nz = new Float32Array(M);
      for (let i = 0; i < M; i += 2) { const u = Math.max(rnd(), 1e-9), m_ = Math.sqrt(-2 * Math.log(u)), v = TAU * rnd(); nz[i] = m_ * Math.cos(v); nz[i + 1] = m_ * Math.sin(v); }
      await tick();
      const cx = S / 2 - .5, cy = S / 2 - .5, kr = TAU / 22;   // rings 22 px apart
      const ux = new Float32Array(P), uy = new Float32Array(P), ev = new Float32Array(P), sa = new Float32Array(P), ca = new Float32Array(P);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) + 1e-6; ux[i] = dx / r; uy[i] = dy / r; ev[i] = D0 * Math.pow(clamp(1 - r / 150, 0, 1), .5); sa[i] = Math.sin(kr * r); ca[i] = Math.cos(kr * r); }
      await tick();
      for (let t0 = 0; t0 < N; t0 += 2) {
        for (let t = t0; t < t0 + 2; t++) {
          const ph = TAU * K * t / N, cph = Math.cos(ph), sph = Math.sin(ph), lamp = LAMP * Math.sin(TAU * t / N), off0 = Math.floor(rnd() * M), co = cph, si = sph, o = t * P;
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const i = y * S + x, dr = ev[i] * (sa[i] * cph - ca[i] * sph);   // sin(kr r - ph): a ring running outwards
            const sx = clamp(x - dr * ux[i], 0, S - 1.001), sy = clamp(y - dr * uy[i], 0, S - 1.001), x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i0 = y0 * S + x0;
            const v = base[i0] * (1 - fx) * (1 - fy) + base[i0 + 1] * fx * (1 - fy) + base[i0 + S] * (1 - fx) * fy + base[i0 + S + 1] * fx * fy;
            const q = clamp(Math.round(v + lamp + NOISE * nz[(off0 + i) & (M - 1)]), 0, 255); frames[o + i] = q;
            cr[i] += q * co; ci[i] -= q * si;   // the 1 Hz bin of every pixel's brightness (the ideal band-pass of the paper, for a clip that loops)
          }
        }
        await tick();
      }
      const A = Er0 = new Float32Array(P), B = Ei0 = new Float32Array(P);
      for (let p = 0; p < P; p++) { A[p] = cr[p] * 2 / N; B[p] = -ci[p] * 2 / N; }
      const pa = lapBuild(A, S, S, LEVELS); await tick(); const pb = lapBuild(B, S, S, LEVELS); await tick();
      Er = []; Ei = [];   // every stage is linear, so each level is expanded once
      for (let l = 0; l < LEVELS; l++) { Er.push(expandLevel(pa, l)); Ei.push(expandLevel(pb, l)); if (l % 2) await tick(); }
      // the probe starts above the bar on a point that responds more than most, not the strongest
      const cand = []; for (let y = 40; y < S * BAR_UV - 16; y++) for (let x = 40; x < S - 40; x++) { const p = y * S + x, r = Math.hypot(x - S / 2, y - S / 2); if (r > 130 || r < 20) continue; cand.push([Math.hypot(cr[p], ci[p]), p]); }
      cand.sort((p, q) => p[0] - q[0]); const bi = cand[Math.floor(cand.length * .93)][1];
      probe = { x: bi % S, y: (bi / S) | 0 }; ready = true; mix();
    };

    /* the filmed ripple (once), and above the bar what the method adds at this gain: level l is multiplied by the gain, and by less where its detail is finer than LAMBDA_C pixels */
    const mix = () => {
      if (!ready) return;
      const w = Array.from({ length: LEVELS }, (_, l) => { const lam = 4 * 2 ** l; return lam >= LAMBDA_C ? alpha : alpha * lam / LAMBDA_C; });
      const [e0, e1, e2, e3, e4] = Er, [f0, f1, f2, f3, f4] = Ei;
      const rows = Math.round(S * BAR_UV) * S;
      for (let p = 0; p < P; p++) { if (p === rows) w.fill(0); RG[2 * p] = Er0[p] + w[0] * e0[p] + w[1] * e1[p] + w[2] * e2[p] + w[3] * e3[p] + w[4] * e4[p]; RG[2 * p + 1] = Ei0[p] + w[0] * f0[p] + w[1] * f1[p] + w[2] * f2[p] + w[3] * f3[p] + w[4] * f4[p]; }
      sigDirty = true;
    };
    let sigDirty = false;

    /* --- WebGL2: the still print, plus the signal enlarged with a cubic spline --- */
    const glc = document.createElement("canvas"); let gl = null, prog = null, U = {}, texBase = null, texSig = null, glSize = 0;
    const VS = `#version 300 es
out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
    const FSH = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uBase, uSig; uniform vec2 uPh, uSz; uniform float uLamp, uSeed; uniform vec3 uInk, uBg;
vec2 sig(vec2 uv){ vec2 t = uv * uSz - 0.5, i = floor(t), f = t - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = (1.0 + 3.0 * f + 3.0 * f * f - 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 1.0 + w1 / g0 + 0.5) / uSz, h1 = (i + 1.0 + w3 / g1 + 0.5) / uSz;
  return g0.y * (g0.x * texture(uSig, h0).rg + g1.x * texture(uSig, vec2(h1.x, h0.y)).rg) + g1.y * (g0.x * texture(uSig, vec2(h0.x, h1.y)).rg + g1.x * texture(uSig, h1).rg); }
void main(){ float g = texture(uBase, vUv).r * 255.0, s = 0.0;
  vec2 q = sig(vUv); s = uPh.x * q.x + uPh.y * q.y;
  vec2 fc = gl_FragCoord.xy; float n = fract(sin(dot(fc + uSeed, vec2(12.9898, 78.233))) * 43758.5453) + fract(sin(dot(fc.yx * 1.3 - uSeed * 0.7, vec2(39.3468, 11.135))) * 24634.6345) - 1.0;
  g = clamp(g + s + uLamp + n * 3.0, 0.0, 255.0); o = vec4(mix(uInk, uBg, g / 255.0), 1.0); }`;
    const initGL = () => {
      try {
        gl = glc.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false });
        if (!gl) return;
        const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
        prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FSH)); gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
        gl.useProgram(prog); ["uBase", "uSig", "uPh", "uSz", "uLamp", "uSeed", "uInk", "uBg"].forEach(n => (U[n] = gl.getUniformLocation(prog, n)));
        const tex = (unit, linear) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); return t; };
        texBase = tex(0, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
        texSig = tex(1, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, S, S, 0, gl.RG, gl.FLOAT, new Float32Array(2 * P));
        gl.uniform1i(U.uBase, 0); gl.uniform1i(U.uSig, 1); gl.uniform2f(U.uSz, S, S);
        if (gl.getError() !== gl.NO_ERROR) throw new Error("gl error");
        glc.addEventListener("webglcontextlost", e => { e.preventDefault(); gl = null; });
      } catch (e) { console.warn("eulerian: WebGL2 not available, drawing the bowl at 320", e); gl = null; }
    };

    /* --- the fallback: the same sum on the 320 grid, enlarged by the canvas --- */
    const out32 = new Uint32Array(P), buf32 = new ImageData(new Uint8ClampedArray(out32.buffer), S, S);
    let lut = null, lutKey = "", colKey = "", inkC = null, bgC = null;
    const mkLut = Q => { const k = Q.ink + Q.bg; if (k === lutKey) return; lutKey = k; const a = rgbOf(Q.ink), b = rgbOf(Q.bg); lut = new Uint32Array(256); for (let v = 0; v < 256; v++) { const f = v / 255; lut[v] = 0xff000000 | (Math.round(a[2] + (b[2] - a[2]) * f) << 16) | (Math.round(a[1] + (b[1] - a[1]) * f) << 8) | Math.round(a[0] + (b[0] - a[0]) * f); } };
    const plain320 = (Q, cs, sn) => {
      mkLut(Q);
      for (let p = 0; p < P; p++) { let v = base[p] + lampNow; if (ready) v += cs * RG[2 * p] + sn * RG[2 * p + 1]; out32[p] = lut[v < 0 ? 0 : v > 255 ? 255 : v | 0]; }
      og.putImageData(buf32, 0, 0);
    };

    const bowlImage = (g, G, Q) => {
      const th = TAU * K * frame / N, cs = Math.cos(th), sn = Math.sin(th); lampNow = LAMP * Math.sin(TAU * frame / N);
      if (gl) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2), px_ = clamp(Math.round(G.D * dpr), 256, 1300);
        if (glSize !== px_) { glc.width = glc.height = px_; glSize = px_; }
        gl.viewport(0, 0, px_, px_);
        if (sigDirty) { gl.activeTexture(gl.TEXTURE1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RG, gl.FLOAT, RG); sigDirty = false; }
        const k = Q.ink + Q.bg; if (k !== colKey) { colKey = k; inkC = rgbOf(Q.ink); bgC = rgbOf(Q.bg); }
        const ink = inkC, bg = bgC;
        gl.uniform2f(U.uPh, cs, sn); gl.uniform1f(U.uLamp, lampNow); gl.uniform1f(U.uSeed, frame * 7.31); gl.uniform3f(U.uInk, ink[0] / 255, ink[1] / 255, ink[2] / 255); gl.uniform3f(U.uBg, bg[0] / 255, bg[1] / 255, bg[2] / 255);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        g.drawImage(glc, G.cx - G.D / 2, G.top, G.D, G.D);
      } else { plain320(Q, cs, sn); g.imageSmoothingQuality = "high"; g.drawImage(off, G.cx - G.D / 2, G.top, G.D, G.D); }
    };

    const m = {
      draw() {
        const { g, w, h, P: Q } = this; if (!g) return;
        const G = geo(w, h); g.clearRect(0, 0, w, h);
        g.fillStyle = Q.spot; g.fillRect(w * .02, G.barY - w * .17, G.bt * .85, w * .17 + G.bt);   // the frame's left leg
        g.save(); g.beginPath(); g.arc(G.cx, G.cy, G.R, 0, TAU); g.clip(); bowlImage(g, G, Q); g.restore();
        g.fillStyle = Q.spot; g.fillRect(w * .02, G.barY, w - w * .02, G.bt);   // the bar, in front
        const lx = G.cx - G.R + Math.max(18, w * .035), tag = (s, y) => { g.font = `400 ${w < 500 ? 12 : 13}px ${MONO}`; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.lineJoin = "round"; g.lineWidth = 4; g.strokeStyle = Q.ink; g.strokeText(s, lx, y); g.fillStyle = Q.bg; g.fillText(s, lx, y); };
        tag(`[times ${alpha}]`, G.barY - 12); tag("[as filmed]", G.barY + G.bt + 20);
        if (probe) { const sc = G.D / S, qx = G.cx - G.D / 2 + (probe.x + .5) * sc, qy = G.top + (probe.y + .5) * sc, r = Math.max(9, w * .013); g.lineWidth = 4; g.strokeStyle = Q.bg; g.strokeRect(qx - r, qy - r, 2 * r, 2 * r); g.lineWidth = 1.5; g.strokeStyle = Q.ink; g.strokeRect(qx - r, qy - r, 2 * r, 2 * r); }
        drawProbe();
      },
    };

    const pm = {};   // the probe panel: the point as filmed and as drawn, on the scale from 0 to 255
    const drawProbe = () => {
      if (!pm.g || !probe || !ready) return;
      const { g, w, h, P: Q } = pm; g.clearRect(0, 0, w, h);
      const idx = probe.y * S + probe.x, above = probe.y < S * BAR_UV, orig = [], shown = [];
      for (let t = 0; t < N; t++) { const v = frames[t * P + idx], th = TAU * K * t / N; orig.push(v); shown.push(clamp(above ? v + Math.cos(th) * (RG[2 * idx] - Er0[idx]) + Math.sin(th) * (RG[2 * idx + 1] - Ei0[idx]) : v, 0, 255)); }
      const padL = 4, padT = 40, padB = 22, W = w - padL - 4, Y = v => padT + (1 - v / 255) * (h - padT - padB), X = t => padL + t / (N - 1) * W;
      g.lineWidth = 1; g.strokeStyle = Q.line; g.setLineDash([2, 4]); [0, 255].forEach(v => { g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(w - 4, Y(v)); g.stroke(); }); g.setLineDash([]);
      const line = (arr, col, lw) => { g.beginPath(); arr.forEach((v, t) => (t ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v)))); g.lineWidth = lw; g.lineJoin = "round"; g.strokeStyle = col; g.stroke(); };
      line(orig, Q.ink, 1.6); line(shown, Q.spot, 3.2);
      text(g, `as filmed: ${Math.min(...orig)} to ${Math.max(...orig)}`, padL, 12, { col: Q.ink });
      text(g, above ? (alpha ? `as drawn, times ${alpha}: ${Math.round(Math.min(...shown))} to ${Math.round(Math.max(...shown))}` : "as drawn, times 0: the same") : "below the bar nothing is added: the same", padL, 30, { col: Q.ink });
      g.fillStyle = Q.ink; g.fillRect(padL, h - 14, 1, 6); g.fillRect(padL + W, h - 14, 1, 6); text(g, "0 s", padL, h - 1, { col: Q.ink2 }); text(g, "3 s", padL + W, h - 1, { col: Q.ink2, align: "right" });
      text(g, "255", w - 6, Y(255) + 14, { col: Q.ink2, align: "right" }); text(g, "0", w - 6, Y(0) - 5, { col: Q.ink2, align: "right" });
    };
    register(pc, Object.assign(pm, { draw() { drawProbe(); } }));

    const says_ = () => { says.textContent = alpha === 0 ? "Times 0. The picture as filmed." : `Times ${alpha}. Wide, soft rings move further. Fine detail only changes brightness, because this method breaks there.`; };
    const setAlpha = (v, say) => {
      alpha = clamp(Math.round(v), 0, 100); sl.value = alpha; so.textContent = alpha; sl.setAttribute("aria-valuetext", alpha ? `times ${alpha}` : "off");
      mix(); if (say) says_(); if (reduce || !running) m.draw();
    };
    let running = false, touched = false, ramped = false;
    sl.addEventListener("input", () => { touched = true; setAlpha(+sl.value, true); });
    const move = (dx, dy) => { probe.x = clamp(probe.x + dx, 0, S - 1); probe.y = clamp(probe.y + dy, 0, S - 1); m.draw(); };
    const pick = e => { const r = c.getBoundingClientRect(), G = geo(r.width, r.height); probe.x = clamp(Math.floor((e.clientX - r.left - (G.cx - G.D / 2)) / G.D * S), 0, S - 1); probe.y = clamp(Math.floor((e.clientY - r.top - G.top) / G.D * S), 0, S - 1); m.draw(); };
    c.style.touchAction = "pan-y";
    c.addEventListener("pointerdown", e => { if (!ready) return; pick(e); c.setPointerCapture(e.pointerId); c.dataset.drag = 1; });
    c.addEventListener("pointermove", e => { if (c.dataset.drag) pick(e); });
    ["pointerup", "pointercancel"].forEach(n => c.addEventListener(n, () => { delete c.dataset.drag; }));
    c.addEventListener("keydown", e => { const k = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]; if (k && ready) { e.preventDefault(); move(...k); } });

    // the page stays cheap until the bowl is near the screen; the rise starts when most of the bowl is in view
    let seen = 0, t0 = 0;
    const start = async () => {
      await build();
      if (reduce) { frame = 18; setAlpha(TOPGAIN, true); return; }
      loop(c, now => {
        running = true; const t = now / 1000;
        if (ready && seen && !t0) { t0 = t; if (!touched) says.textContent = ""; }
        if (t0 && !ramped && !touched) { const k = clamp((t - t0) / 4, 0, 1); setAlpha(TOPGAIN * (k * k * (3 - 2 * k)), k >= 1); if (k >= 1) ramped = true; }
        const f = Math.floor(now * FS / 1000) % N; if (f !== frame) { frame = f; m.draw(); }   // the clip is 30 frames a second, the screen 60 or more
      });
    };
    const vis = new IntersectionObserver(es => { if (es.some(e => e.intersectionRatio >= .7 || e.intersectionRect.height >= innerHeight * .75)) { vis.disconnect(); seen = performance.now(); } }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) }); vis.observe(c);   // on a low, wide window 70% of the bowl never fits
    says_(); setTimeout(() => { initGL(); register(c, m); io.observe(c); });
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: "300px" });
  }

  /* ============================================================ the green trace of a face */
  function green(face) {
    const c = $("#ev-green"), sl = $("#ev-zoom"), so = $("#ev-zoom-out"), G = face.green, n = G.length, FS = face.fps;
    const mean = G.reduce((a, b) => a + b, 0) / n, ctr1 = mean, H1 = 1.8, c0 = 127.5, h0 = 127.5;
    let z = reduce ? 1 : 0, touched = false;
    const range = () => { const h = h0 * Math.pow(H1 / h0, z), cc = c0 + (ctr1 - c0) * z; return [cc - h, cc + h]; };
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h);
        const nar = w < 600, padL = nar ? 56 : 66, padR = nar ? 20 : 100, padT = 20, padB = 40, [lo, hi] = range(), Y = v => padT + (1 - (v - lo) / (hi - lo)) * (h - padT - padB), X = i => padL + i / (n - 1) * (w - padL - padR);
        const st = niceStep(hi - lo, 5);
        g.lineWidth = 1; g.strokeStyle = Q.line; g.setLineDash([2, 4]);
        for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) { const y = Y(v); g.beginPath(); g.moveTo(padL, y); g.lineTo(w - padR, y); g.stroke(); text(g, nf(v, st < 1 ? (st < .1 ? 2 : 1) : 0), padL - 10, y + 4, { col: Q.ink2, align: "right" }); }
        g.setLineDash([]);
        for (let s = 0; s <= 10; s += 2) { const x = padL + s / 10 * (w - padL - padR); g.fillStyle = Q.ink2; g.fillRect(x, h - padB + 8, 1, 6); text(g, s + " s", x, h - 8, { col: Q.ink2, align: "center" }); }
        if (!nar) text(g, "[average green of forehead and cheeks, 301 frames]", w - padR, 12, { col: Q.ink, align: "right" });
        // the area under the line, printed as dots: the tide grows as the scale closes in
        { const pitch = nar ? 8 : 10, yb = h - padB, dots = new Path2D(); for (let x = padL + pitch / 2, ix = 0; x < w - padR; x += pitch, ix++) { const f = (x - padL) / (w - padL - padR) * (n - 1), i0 = Math.min(n - 2, Math.floor(f)), yl = Y(G[i0] + (G[i0 + 1] - G[i0]) * (f - i0)); for (let y = Math.max(padT, yl) + pitch * .75, iy = 0; y < yb; y += pitch, iy++) { const d = (y - yl) / (yb - yl + 1), r = 1.1 + 2.1 * (1 - d), xx = x + (iy % 2 ? pitch / 2 : 0); if (xx > w - padR) continue; dots.moveTo(xx + r, y); dots.arc(xx, y, r, 0, TAU); } } g.fillStyle = Q.ink; g.globalAlpha = .55; g.fill(dots); g.globalAlpha = 1; }
        g.beginPath(); G.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.lineJoin = "round"; g.lineWidth = 3; g.strokeStyle = Q.ink; g.stroke();
        // a 1 grey level ruler, when it is big enough to read
        const ruler = Y(mean - .5) - Y(mean + .5);
        if (ruler > 34 && !nar) { const x = w - padR + 30; g.strokeStyle = Q.spot; g.lineWidth = 4; g.beginPath(); g.moveTo(x, Y(mean + .5)); g.lineTo(x, Y(mean - .5)); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = Q.ink; g.beginPath(); g.moveTo(x - 6, Y(mean + .5)); g.lineTo(x + 6, Y(mean + .5)); g.moveTo(x - 6, Y(mean - .5)); g.lineTo(x + 6, Y(mean - .5)); g.stroke(); text(g, "1 grey", x + 10, Y(mean) - 2, { col: Q.ink, size: 13 }); text(g, "level", x + 10, Y(mean) + 14, { col: Q.ink }); }
        const [a, b] = range(), lab = z < .02 ? "0 to 255" : `${nf(a, a < 10 ? 1 : 0)} to ${nf(b, 1)}`; so.textContent = lab; sl.setAttribute("aria-valuetext", lab === "0 to 255" ? "0 to 255, the whole scale" : lab + " grey levels");
      },
    };
    register(c, m);
    const set = v => { z = clamp(v, 0, 1); sl.value = Math.round(z * 100); m.draw(); };
    sl.addEventListener("input", () => { touched = true; set(+sl.value / 100); });
    if (!reduce) { let t0 = 0; const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); t0 = performance.now(); const go = now => { if (touched) return; const k = clamp((now - t0 - 700) / 3600, 0, 1); set(k * k * (3 - 2 * k)); if (k < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); } }, { threshold: .55 }); io.observe(c); } else sl.value = 100;
  }

  /* ============================================================ head movement: two printed bands, and the pulse regression that ignores it */
  function blobs(sh) {
    const c = $("#ev-blobs"), LIM = sh.limit, TS = 10, nF = sh.plain.edge_col.length, nE = sh.plain.edge_col[0].length, nHs = sh.plain.fore_col[0].length, nH = 15;   // 7 blocks down the forehead, drawn on 15 rows of dots
    let mode = "plain", tcur = reduce ? TS : 0, playing = !reduce, cache = null, key = "";
    // the stretch of seconds, after the nod, in which the coherent version had its gate shut
    const shut = (() => { const g = sh.gate_gain, r = []; let a = -1; g.forEach((v, i) => { if (i / 30 > 3 && v < .5) { if (a < 0) a = i; } else if (a >= 0) { r.push([a / 30, i / 30]); a = -1; } }); if (a >= 0) r.push([a / 30, TS]); return r[0]; })();
    const layout = (w, h) => { const nar = w < 600, padL = nar ? 18 : 44, padR = nar ? 20 : 28, top = nar ? 36 : 46, hh = h - top - 70, pitch = hh / (nE + nH + 3.6), E = { y: top, h: pitch * nE }, F = { y: top + pitch * (nE + 2.6), h: pitch * nH }; return { nar, padL, padR, W: w - padL - padR, pitch, E, F }; };
    const layer = (w, h, Q) => {   // all the dots of the current mode, drawn once
      const L = layout(w, h), cv = document.createElement("canvas"), dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.floor(L.W / L.pitch), src = sh[mode];
      const band = (B, data, rows, col) => {
        g.fillStyle = col; g.beginPath();
        for (let j = 0; j < cols; j++) {
          const a = Math.floor(j * nF / cols), b = Math.max(a + 1, Math.floor((j + 1) * nF / cols));
          for (let r = 0; r < rows; r++) { let v = 0; for (let k = a; k < b; k++) { const row = data[k], q = rows > row.length ? r * (row.length - 1) / (rows - 1) : r, q0 = Math.floor(q), vv = rows > row.length ? row[q0] + (row[Math.min(q0 + 1, row.length - 1)] - row[q0]) * (q - q0) : row[r]; if (Math.abs(vv) > Math.abs(v)) v = vv; } const rad = Math.min(1, Math.abs(v) / LIM) * L.pitch * .5; if (rad < .35) continue; const x = L.padL + (j + .5) * L.pitch, y = B.y + (r + .5) * L.pitch; g.moveTo(x + rad, y); g.arc(x, y, rad, 0, TAU); }
        }
        g.fill();
      };
      band(L.E, src.edge_col, nE, Q.spot); band(L.F, src.fore_col, nH, Q.ink);
      return { cv, L, cols };
    };
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h);
        const k = mode + w + "x" + h + Q.ink + Q.spot + Q.bg; if (k !== key) { cache = layer(w, h, Q); key = k; }
        const { cv, L } = cache, X = s => L.padL + s / TS * L.W, xc = X(Math.min(tcur, TS));
        g.globalAlpha = .13; g.drawImage(cv, 0, 0, w, h); g.globalAlpha = 1;
        g.save(); g.beginPath(); g.rect(0, 0, xc, h); g.clip(); g.drawImage(cv, 0, 0, w, h); g.restore();
        // the nod: one ink line through both bands
        g.fillStyle = Q.ink; g.fillRect(X(7) - 1, L.E.y - 14, 2, L.F.y + L.F.h - L.E.y + 22);
        { const nx = L.nar ? X(7) - 8 : X(7) + 8, ny = L.nar ? L.F.y + L.F.h - 8 : L.E.y - 4; if (L.nar) { g.fillStyle = Q.bg; g.fillRect(nx - 86, ny - 13, 90, 18); } text(g, "[nod, 7 s]", nx, ny, { col: Q.ink, align: L.nar ? "right" : "left" }); }
        text(g, "[edge of the face]", w - L.padR, L.nar ? L.E.y + L.E.h + 16 : L.E.y - 4, { col: Q.ink, align: "right" });
        text(g, "[forehead]", L.padL, L.F.y - 8, { col: Q.ink });
        if (mode === "coh" && shut && tcur >= shut[0] + .3) text(g, "[gate shut]", X(shut[0]) + 10, L.F.y + L.F.h / 2 + 5, { col: Q.ink });
        if (!reduce && tcur < TS) { g.fillStyle = Q.ink; g.fillRect(xc - .75, L.E.y - 6, 1.5, L.F.y + L.F.h - L.E.y + 14); }
        const ay = L.F.y + L.F.h + 24; g.fillStyle = Q.ink2; for (let s = 0; s <= 10; s += 2) { g.fillRect(X(s), ay - 14, 1, 6); text(g, s + " s", X(s), ay + 6, { col: Q.ink2, align: "center" }); }
      },
    };
    register(c, m);
    const btns = [...document.querySelectorAll("#ev-mode [data-m]")], play = $("#ev-bplay");
    btns.forEach(b => b.addEventListener("click", () => { mode = b.dataset.m; btns.forEach(o => o.setAttribute("aria-pressed", o === b)); if (!reduce && tcur >= TS) tcur = 0; m.draw(); }));
    if (reduce) play.hidden = true;
    play.addEventListener("click", () => { playing = !playing; play.textContent = playing ? "Pause" : "Play"; play.setAttribute("aria-pressed", !playing); });
    if (!reduce) { let last = 0; loop(c, now => { if (playing) { tcur += Math.min(.05, (now - (last || now)) / 1000) * 1.2; if (tcur > TS + 1.4) tcur = 0; m.draw(); } last = now; }); }
  }

  /* ============================================================ the workbench: one real trace, taken apart and put together */
  // The average green of the face (301 frames) and its discrete Fourier transform, computed here with plain sums.
  function workbench(face) {
    const G = face.green, N = G.length, FS = face.fps, mean = G.reduce((a, b) => a + b, 0) / N, X0 = G.map(v => v - mean), K = (N - 1) >> 1, DB = 60 * FS / N;   // one wave every 6 beats a minute
    const CT = new Float32Array(N), ST = new Float32Array(N); for (let j = 0; j < N; j++) { CT[j] = Math.cos(TAU * j / N); ST[j] = Math.sin(TAU * j / N); }
    const Re = new Float32Array(K + 1), Im = new Float32Array(K + 1), A = new Float32Array(K + 1);
    for (let k = 1; k <= K; k++) { let r = 0, q = 0; for (let i = 0; i < N; i++) { const j = (k * i) % N; r += X0[i] * CT[j]; q -= X0[i] * ST[j]; } Re[k] = r; Im[k] = q; A[k] = 2 * Math.hypot(r, q) / N; }
    const order = Array.from({ length: K }, (_, i) => i + 1).sort((a, b) => A[b] - A[a]), rank = new Int16Array(K + 1); order.forEach((k, i) => { rank[k] = i; });
    const add = (out, k, gain = 1) => { const f = 2 * gain / N; for (let i = 0; i < N; i++) { const j = (k * i) % N; out[i] += f * (Re[k] * CT[j] - Im[k] * ST[j]); } };
    return { G, N, FS, mean, X0, K, DB, A, order, rank, add, T0: N / FS };
  }
  const fmtB = v => (Math.round(v * 10) / 10).toString();

  /* ============================================================ one rhythm at a time: the trace times a wave, and what the products add up to */
  function matchSheet(Wb) {
    const c = $("#ev-match"), sl = $("#ev-try"), so = $("#ev-try-out"), out = $("#ev-match-out"), { N, X0, K, DB, A, add } = Wb;
    let q = reduce ? 9 : 14, touched = false; const wv = new Float32Array(N), pr = new Float32Array(N);
    const calc = () => { wv.fill(0); add(wv, q); let up = 0, dn = 0; for (let i = 0; i < N; i++) { wv[i] /= A[q]; pr[i] = X0[i] * wv[i]; pr[i] > 0 ? up += pr[i] : dn -= pr[i]; } return { up: up * 2 / N, dn: dn * 2 / N }; };   // up - dn is A[q], the height of the bar on the next sheet
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h); const s = calc();
        const nar = w < 600, padL = nar ? 18 : 58, padR = nar ? 14 : 58, W = w - padL - padR, top = nar ? 30 : (w < 1200 ? 230 : 180), a1 = top + (h - top) * .3, room = h - a1 - (nar ? 96 : 76), zero = a1 + 34 + room * .57, X = i => padL + i / (N - 1) * W;
        const mid = (top + a1) / 2, amp = (a1 - top) / 2, line = (f, wd, col, dash) => { g.beginPath(); for (let i = 0; i < N; i++) { const x = X(i), y = f(i); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = wd; g.lineJoin = "round"; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
        line(i => mid - X0[i] / 1.4 * amp, 1.8, Q.ink); line(i => mid - wv[i] * amp * .72, 3, Q.spot, [10, 6]);
        const sc = room * .57 / 1.36, area = sign => { g.beginPath(); g.moveTo(X(0), zero); for (let i = 0; i < N; i++) g.lineTo(X(i), zero - Math.max(0, sign * pr[i]) * sign * sc); g.lineTo(X(N - 1), zero); g.closePath(); };
        area(1); g.fillStyle = Q.spot; g.fill();
        g.save(); area(-1); g.clip(); g.strokeStyle = Q.ink; g.lineWidth = 1.6; for (let x = padL - h; x < w; x += 7) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } g.restore(); area(-1); g.lineWidth = 1.4; g.strokeStyle = Q.ink; g.stroke();
        g.fillStyle = Q.ink; g.fillRect(padL, zero, W, 1.5);
        text(g, nar ? "[thin: the trace, dashed: the wave]" : "[thin: the trace. dashed: a wave of the rhythm tried]", padL, a1 + 22, { col: Q.ink });
        text(g, nar ? "[solid: products above zero]" : "[their product: solid above zero, hatched below]", padL, h - (nar ? 32 : 12), { col: Q.ink }); if (nar) text(g, "[hatched: below zero]", padL, h - 12, { col: Q.ink });
        if (!nar) text(g, `[above ${nf(s.up, 2)}, below ${nf(s.dn, 2)}: strength ${nf(A[q], 2)}]`, w - padR, h - 12, { col: Q.ink, align: "right" });
      },
    };
    register(c, m);
    const say = () => { const s = calc(), b = q * 6; so.textContent = b; sl.value = q; sl.setAttribute("aria-valuetext", `${b} beats a minute, strength ${nf(A[q], 2)}`); return `Above zero ${nf(s.up, 2)}, below ${nf(s.dn, 2)}. Strength ${nf(A[q], 2)} grey levels${q === 9 ? ": the heartbeat" : ""}.`; };
    const set = (v, user) => { q = clamp(Math.round(v), 1, 40); if (user) touched = true; m.draw(); out.textContent = say(); };
    sl.addEventListener("input", () => set(+sl.value, true));
    c.addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); set(q + d, true); } });
    out.textContent = say();
    if (!reduce) { const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); const go = () => { if (touched || q <= 9) return; set(q - 1); setTimeout(go, 900); }; setTimeout(go, 1400); }, { threshold: .6 }); io.observe(c); }
  }

  function buildSheet(Wb) {
    const c = $("#ev-build"), sl = $("#ev-k"), so = $("#ev-k-out"), out = $("#ev-build-out"), { N, mean, X0, K, DB, A, order, rank } = Wb;
    let k = reduce ? 6 : 0, touched = false, recK = -1, miss = 0; const rec = new Float32Array(N), one = new Float32Array(N);
    const rebuild = () => { if (recK === k) return; rec.fill(0); for (let i = 0; i < k; i++) Wb.add(rec, order[i]); recK = k; miss = 0; for (let i = 0; i < N; i++) miss = Math.max(miss, Math.abs(X0[i] - rec[i])); };
    const say = () => {
      rebuild(); const t = k === 0 ? `No waves yet: the line is flat at the average, ${nf(mean, 1)}.` : k === 1 ? `One wave, ${fmtB(order[0] * DB)} beats a minute: the heartbeat, ${nf(A[order[0]], 2)} grey levels high. Largest miss ${nf(miss, 2)} grey levels.` : `${k} waves. Largest miss ${nf(miss, 2)} grey levels.`;
      so.textContent = k; sl.value = k; sl.setAttribute("aria-valuetext", `${k} waves, largest miss ${nf(miss, 2)} grey levels`); return t;
    };
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h); rebuild();
        const nar = w < 600, padL = nar ? 50 : 70, padR = nar ? 14 : 30, W = w - padL - padR, top = nar ? 36 : (w < 1200 ? 250 : 190), ty1 = top + (h - top) * (nar ? .4 : w < 1200 ? .44 : .55), by0 = ty1 + (nar ? 122 : 92), by1 = h - 44;
        const Y = v => ty1 - (v - 104.4) / 3.2 * (ty1 - top), TX = i => padL + i / (N - 1) * W;
        g.lineWidth = 1; g.strokeStyle = Q.line; g.setLineDash([2, 4]); [105, 106, 107].forEach(v => { g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(w - padR, Y(v)); g.stroke(); text(g, String(v), padL - 10, Y(v) + 4, { col: Q.ink2, align: "right" }); }); g.setLineDash([]);
        for (let s = 0; s <= 10; s += 2) { const x = padL + s / 10 * W; g.fillStyle = Q.ink2; g.fillRect(x, ty1 + 6, 1, 5); text(g, s + " s", x, ty1 + 26, { col: Q.ink2, align: s === 0 ? "left" : s === 10 ? "right" : "center" }); }
        g.lineJoin = "round"; g.beginPath(); X0.forEach((v, i) => { const x = TX(i), y = Y(mean + v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = 1.6; g.strokeStyle = Q.ink; g.stroke();
        for (let j = 0; j < Math.min(k, 12); j++) { one.fill(0); Wb.add(one, order[j]); g.beginPath(); one.forEach((v, i) => { const x = TX(i), y = Y(mean + v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.globalAlpha = j === k - 1 ? .9 : .4; g.lineWidth = 1.2; g.strokeStyle = Q.spot; g.stroke(); } g.globalAlpha = 1;   // the waves that went in, one by one
        g.beginPath(); rec.forEach((v, i) => { const x = TX(i), y = Y(mean + v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = 6; g.strokeStyle = Q.spot; g.stroke();
        text(g, "[thin: as filmed]", padL, ty1 + 52, { col: Q.ink });
        text(g, `[thick: rebuilt from ${k} ${k === 1 ? "wave" : "waves"}]`, nar ? padL : padL + 190, ty1 + (nar ? 70 : 52), { col: Q.ink });
        text(g, `[largest miss ${nf(miss, 2)} grey levels]`, nar ? padL : w - padR, ty1 + (nar ? 88 : 52), { col: Q.ink, align: nar ? "left" : "right" });
        // the waves, as bars
        const bx = q => padL + q * DB / 900 * W, bw = Math.max(2, W / K - 2.5), hgt = q => A[q] / .5 * (by1 - by0);
        g.fillStyle = Q.ink; g.fillRect(padL, by1, W, 1);
        for (let q = 1; q <= K; q++) { const hh = hgt(q), x = bx(q) - bw / 2;
          if (rank[q] < k) { g.fillStyle = rank[q] === k - 1 ? Q.spot : Q.ink; g.fillRect(x, by1 - hh, bw, hh); }
          else { g.globalAlpha = .55; g.strokeStyle = Q.ink2; g.lineWidth = 1; g.strokeRect(x + .5, by1 - hh + .5, bw - 1, Math.max(1, hh - 1)); g.globalAlpha = 1; } }
        for (let v = 0; v <= 900; v += 150) text(g, String(v), padL + v / 900 * W, by1 + 20, { col: Q.ink2, align: v === 0 ? "left" : v === 900 ? "right" : "center" });
        text(g, "[beats a minute]", w - padR, by1 + 38, { col: Q.ink2, align: "right" });
        text(g, nar ? "[strength: top of bars 0.5]" : "[strength of each wave, grey levels: top of the bars is 0.5]", padL, by0 - 12, { col: Q.ink2 });
        const q0 = order[0], x0 = bx(q0) + 16; text(g, `[${fmtB(q0 * DB)}: the heart]`, x0, by0 + 16, { col: Q.ink });
        g.strokeStyle = Q.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 - 3, by0 + 11); g.lineTo(bx(q0) + 4, by0 + 11); g.stroke();
        text(g, nar ? "[noise: a little everywhere]" : "[noise: a little of every rhythm]", nar ? w - padR : padL + W * .3, by1 - (nar ? 60 : 30), { col: Q.ink, align: nar ? "right" : "left" });
      },
    };
    register(c, m);
    const set = (v, user) => { k = clamp(Math.round(v), 0, K); if (user) touched = true; m.draw(); out.textContent = say(); };
    sl.addEventListener("input", () => set(+sl.value, true));
    c.addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (d) { e.preventDefault(); set(k + d, true); } });
    sl.setAttribute("aria-valuetext", `${k} waves`); out.textContent = ""; say();
    if (!reduce) { const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); let t = 0; const go = () => { if (touched || k >= 12) { if (!touched) out.textContent = say(); return; } set(k + 1); setTimeout(go, 420); }; setTimeout(go, 500); }, { threshold: .6 }); io.observe(c); }
    else { m.draw(); out.textContent = say(); }
  }

  function bandSheet(Wb) {
    const c = $("#ev-band"), sf = $("#ev-from"), st = $("#ev-to"), sg = $("#ev-gain"), of = $("#ev-from-out"), ot = $("#ev-to-out"), og = $("#ev-gain-out"), out = $("#ev-band-out"), { N, mean, X0, K, DB, A } = Wb;
    let lo = 42, hi = 66, gain = 40, res = new Float32Array(N), bnd = new Float32Array(N), dirty = true, lastP2p = 0, kept = 0;
    const calc = () => { if (!dirty) return; bnd.fill(0); kept = 0; for (let q = 1; q <= K; q++) if (q * 6 >= lo && q * 6 <= hi) { Wb.add(bnd, q); kept++; } let a = 1e9, b = -1e9; for (let i = 0; i < N; i++) { res[i] = X0[i] + gain * bnd[i]; a = Math.min(a, res[i]); b = Math.max(b, res[i]); } lastP2p = b - a; lastLo = mean + a; lastHi = mean + b; dirty = false; };
    let lastLo = 0, lastHi = 0;
    const geomB = (w, h) => { const nar = w < 600, padL = nar ? 50 : 70, padR = nar ? 14 : 30, W = w - padL - padR, top = nar ? 36 : (w < 1200 ? 250 : 190), ty1 = top + (h - top) * (nar ? .4 : .42), by0 = ty1 + (nar ? 112 : 84), by1 = h - 44; return { nar, padL, padR, W, top, ty1, by0, by1, xb: b => padL + (b + 3) / 246 * W }; };
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h); calc();
        const { nar, padL, padR, W, top, ty1, by0, by1, xb } = geomB(w, h), Y = v => ty1 - (v - 80) / 52 * (ty1 - top), TX = i => padL + i / (N - 1) * W;
        g.lineWidth = 1; g.strokeStyle = Q.line; g.setLineDash([2, 4]); [80, 100, 120].forEach(v => { g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(w - padR, Y(v)); g.stroke(); text(g, String(v), padL - 10, Y(v) + 4, { col: Q.ink2, align: "right" }); }); g.setLineDash([]);
        for (let s = 0; s <= 10; s += 2) { const x = padL + s / 10 * W; g.fillStyle = Q.ink2; g.fillRect(x, ty1 + 6, 1, 5); text(g, s + " s", x, ty1 + 26, { col: Q.ink2, align: s === 0 ? "left" : s === 10 ? "right" : "center" }); }
        g.lineJoin = "round"; g.beginPath(); X0.forEach((v, i) => { const x = TX(i), y = Y(mean + v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = 1.6; g.strokeStyle = Q.ink; g.stroke();
        g.beginPath(); res.forEach((v, i) => { const x = TX(i), y = Y(mean + v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = 4; g.strokeStyle = Q.spot; g.stroke();
        text(g, "[thin: as filmed]", padL, ty1 + 52, { col: Q.ink });
        text(g, `[thick: kept waves times ${gain}, added back]`, nar ? padL : padL + 190, ty1 + (nar ? 70 : 52), { col: Q.ink });
        const bw = Math.max(3, W / 40 - 4), hgt = q => Math.min(1, A[q] / .5) * (by1 - by0);
        g.fillStyle = Q.ink; g.fillRect(padL, by1, W, 1);
        for (let q = 1; q <= 40; q++) { const hh = hgt(q), x = xb(q * 6) - bw / 2, on = q * 6 >= lo && q * 6 <= hi;
          if (on) { g.fillStyle = Q.spot; g.fillRect(x, by1 - hh, bw, hh); } else { g.globalAlpha = .55; g.strokeStyle = Q.ink2; g.lineWidth = 1; g.strokeRect(x + .5, by1 - hh + .5, bw - 1, Math.max(1, hh - 1)); g.globalAlpha = 1; } }
        g.setLineDash([5, 4]); g.strokeStyle = Q.ink; g.lineWidth = 1.5; [xb(lo - 3), xb(hi + 3)].forEach(x => { g.beginPath(); g.moveTo(x, by0 - 6); g.lineTo(x, by1 + 4); g.stroke(); }); g.setLineDash([]);
        text(g, `[from ${lo}]`, xb(lo - 3) - 6, by0 - 12, { col: Q.ink, align: "right" }); text(g, `[to ${hi}]`, xb(hi + 3) + 6, by0 - 12, { col: Q.ink });
        for (let v = 0; v <= 240; v += 60) text(g, String(v), xb(v - 3), by1 + 20, { col: Q.ink2, align: v === 0 ? "left" : v === 240 ? "right" : "center" });
        text(g, nar ? "[beats a minute]" : "[beats a minute: waves above 240 are dropped too]", w - padR, by1 + 38, { col: Q.ink2, align: "right" });
      },
    };
    register(c, m);
    const say = () => { calc(); of.textContent = lo; ot.textContent = hi; og.textContent = gain; sf.value = lo; st.value = hi; sg.value = gain; sf.setAttribute("aria-valuetext", `${lo} beats a minute`); st.setAttribute("aria-valuetext", `${hi} beats a minute`); sg.setAttribute("aria-valuetext", `times ${gain}`);
      return `${kept} ${kept === 1 ? "wave" : "waves"} kept, ${lo} to ${hi} beats a minute, times ${gain}: the line swings ${nf(lastP2p, 1)} grey levels from top to bottom, between ${nf(lastLo, 0)} and ${nf(lastHi, 0)}.`; };
    const upd = (say_) => { dirty = true; m.draw(); if (say_) out.textContent = say(); else say(); };
    sf.addEventListener("input", () => { lo = +sf.value; if (hi < lo) hi = lo; upd(true); });
    st.addEventListener("input", () => { hi = +st.value; if (lo > hi) lo = hi; upd(true); });
    sg.addEventListener("input", () => { gain = +sg.value; upd(true); });
    let drag = null, tx0 = null;   // a finger must first move 10 px sideways
    const edgeAt = e => { const r = c.getBoundingClientRect(), { xb } = geomB(r.width, r.height), px = e.clientX - r.left, bpm = Math.round(((px - geomB(r.width, r.height).padL) / geomB(r.width, r.height).W * 246 - 3) / 6) * 6; return { px, bpm, xb }; };
    c.addEventListener("pointerdown", e => { const { px, xb } = edgeAt(e); drag = Math.abs(px - xb(lo - 3)) <= Math.abs(px - xb(hi + 3)) ? "lo" : "hi"; if (e.pointerType !== "touch") { c.setPointerCapture(e.pointerId); mv(e); } else tx0 = e.clientX; });
    const mv = e => { if (!drag) return; if (e.pointerType === "touch" && tx0 !== null) { if (Math.abs(e.clientX - tx0) < 10) return; tx0 = null; } const { bpm } = edgeAt(e); if (drag === "lo") lo = clamp(bpm + 3 - 3 + 0, 0, 234), hi = Math.max(hi, lo); else hi = clamp(bpm - 3 + 3 + 0, 6, 240), lo = Math.min(lo, hi); upd(false); };
    c.addEventListener("pointermove", mv); const end = () => { if (drag) { drag = null; out.textContent = say(); } }; c.addEventListener("pointerup", end); c.addEventListener("pointercancel", () => { drag = null; });
    c.addEventListener("keydown", e => { const d = { ArrowRight: 6, ArrowLeft: -6 }[e.key]; if (d) { e.preventDefault(); if (e.shiftKey) { hi = clamp(hi + d, Math.max(6, lo), 240); } else { lo = clamp(lo + d, 0, hi); } upd(true); } });
    out.textContent = say();
  }

  function limitsSheet(Wb) {
    const c = $("#ev-limits"), out = $("#ev-limits-out"), { N, FS, mean, X0, DB } = Wb, pulseHz = 9 * DB / 60, AMP2 = .19;
    let T = 10, F = 30, two = false, curve = null, key = "", peaks = 0, strong = 0;
    const series = () => { const step = Math.round(FS / F), n = Math.min(N, Math.floor(T * FS)), idx = []; for (let i = 0; i < n; i += step) idx.push(i); return idx.map(i => ({ t: i / FS, v: X0[i] + (two ? AMP2 * Math.sin(TAU * (pulseHz + 9 / 60) * i / FS) : 0) })); };
    const spec = () => { const s = series(), n = s.length, mu = s.reduce((a, p) => a + p.v, 0) / n, cur = []; for (let b = 0; b <= 120; b += .5) { let r = 0, q = 0; const f = b / 60; for (let i = 0; i < n; i++) { const a = TAU * f * s[i].t; r += (s[i].v - mu) * Math.cos(a); q -= (s[i].v - mu) * Math.sin(a); } cur.push(2 * Math.hypot(r, q) / n); }
      const nyq = F / 2 * 60; let best = -1, bi = 0; cur.forEach((v, i) => { const b = i / 2; if (b >= 24 && b <= Math.min(nyq, 120) && v > best) { best = v; bi = i; } });
      // two rhythms count as two peaks when a second peak stands clear of the strongest one and the curve dips between them
      peaks = 1; { let p1 = 80; for (let i = 80; i <= 170; i++) if (cur[i] > cur[p1]) p1 = i;
        for (let i = p1 + 10; i <= p1 + 30 && i < cur.length - 1; i++) if (cur[i] > cur[i - 1] && cur[i] >= cur[i + 1] && cur[i] > .14) { const lo = Math.min(...cur.slice(p1, i + 1)); if (lo < .85 * cur[i]) peaks = 2; } }
      strong = bi / 2; return { s, cur, nyq }; };
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h); const sp = spec();
        const nar = w < 600, padL = nar ? 50 : 70, padR = nar ? 14 : 30, W = w - padL - padR, top = nar ? 36 : (w < 1200 ? 300 : 272), ty1 = top + (h - top) * (nar ? .36 : .4), by0 = ty1 + (nar ? 112 : 84), by1 = h - 44;
        const Y = v => ty1 - (v - 104.2) / 3.6 * (ty1 - top), TX = t => padL + t / 10 * W;
        g.lineWidth = 1; g.strokeStyle = Q.line; g.setLineDash([2, 4]); [105, 106, 107].forEach(v => { g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(w - padR, Y(v)); g.stroke(); text(g, String(v), padL - 10, Y(v) + 4, { col: Q.ink2, align: "right" }); }); g.setLineDash([]);
        // the seconds that were not filmed
        if (T < 10) { const x0 = TX(T); g.save(); g.beginPath(); g.rect(x0, top - 6, w - padR - x0, ty1 - top + 12); g.clip(); g.strokeStyle = Q.line; g.lineWidth = 1; for (let x = x0 - 60; x < w; x += 9) { g.beginPath(); g.moveTo(x, ty1 + 6); g.lineTo(x + 60, top - 6); g.stroke(); } g.restore(); }
        for (let s = 0; s <= 10; s += 2) { const x = TX(s); g.fillStyle = Q.ink2; g.fillRect(x, ty1 + 6, 1, 5); text(g, s + " s", x, ty1 + 26, { col: Q.ink2, align: s === 0 ? "left" : s === 10 ? "right" : "center" }); }
        const yv = p => Y(mean + p.v - (0)); g.lineJoin = "round"; g.beginPath(); sp.s.forEach((p, i) => { const x = TX(p.t), y = yv(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = 1.4; g.strokeStyle = Q.ink; g.stroke();
        g.fillStyle = Q.spot; sp.s.forEach(p => { if (F < 30 || sp.s.length < 60) { g.beginPath(); g.arc(TX(p.t), yv(p), 4, 0, TAU); g.fill(); } });
        text(g, nar ? `[${T} s, ${F} a second: ${sp.s.length} numbers${two ? ", +rhythm" : ""}]` : `[${T} seconds at ${F} frames a second: ${sp.s.length} numbers${two ? ", second rhythm added" : ""}]`, padL, ty1 + 52, { col: Q.ink });
        // the spectrum
        const bx = b => padL + b / 120 * W, ys = v => by1 - Math.min(1, v / .6) * (by1 - by0);
        if (sp.nyq < 120) { const x0 = bx(sp.nyq); g.save(); g.beginPath(); g.rect(x0, by0 - 6, w - padR - x0, by1 - by0 + 6); g.clip(); g.strokeStyle = Q.line; g.lineWidth = 1; for (let x = x0 - 200; x < w; x += 8) { g.beginPath(); g.moveTo(x, by1); g.lineTo(x + 200, by0 - 6); g.stroke(); } g.restore();
          g.strokeStyle = Q.ink; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x0, by0 - 6); g.lineTo(x0, by1 + 4); g.stroke(); g.setLineDash([]);
          text(g, nar ? "[mirror]" : "[a mirror of the left: not told apart]", w - padR - 6, by0 + 4, { col: Q.ink, align: "right" }); }
        g.strokeStyle = Q.spot; g.lineWidth = 1.5; for (let i = 0; i < sp.cur.length; i += 2) { const b = i / 2, x = bx(b); g.beginPath(); g.moveTo(x, by1); g.lineTo(x, ys(sp.cur[i])); g.stroke(); }
        g.beginPath(); sp.cur.forEach((v, i) => { const x = bx(i / 2), y = ys(v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = 3; g.strokeStyle = Q.ink; g.stroke();
        g.fillStyle = Q.ink; g.fillRect(padL, by1, W, 1);
        for (let b = 0; b <= 120; b += 20) text(g, String(b), bx(b), by1 + 20, { col: Q.ink2, align: b === 0 ? "left" : b === 120 ? "right" : "center" });
        text(g, "[beats a minute]", w - padR, by1 + 38, { col: Q.ink2, align: "right" });
        text(g, nar ? "[strength, grey levels]" : "[strength of each rhythm, grey levels]", padL, by0 - 12, { col: Q.ink2 });
        const px = bx(strong), py = ys(sp.cur[Math.round(strong * 2)]); g.fillStyle = Q.spot; g.beginPath(); g.arc(px, py, 6, 0, TAU); g.fill(); g.strokeStyle = Q.ink; g.lineWidth = 1.5; g.stroke();
        { const lf = px + 12 > w - 160 || sp.nyq < 120; text(g, `[strongest: ${fmtB(strong)}]`, lf ? px - 12 : px + 12, py + (lf ? -6 : 4), { col: Q.ink, align: lf ? "right" : "left" }); }
      },
    };
    register(c, m);
    const say = () => { m.draw(); const gap = 60 / T, nyq = F * 30; const heartAlias = (() => { const b = 52.7, p = F * 60, r = Math.abs(b - p * Math.round(b / p)); return r; })();
      return `${T} seconds: the waves are ${nf(gap, gap < 10 ? 0 : 0)} beats a minute apart. ${F} frames a second: rhythms are told apart up to ${fmtB(nyq)} beats a minute. ` + (two ? (peaks >= 2 ? "The two rhythms show as two peaks." : "The two rhythms run together as one peak.") : "") + (nyq < 53 ? ` The heart at 53 reads as ${Math.round(heartAlias)}.` : ""); };
    const group = (id, cb) => { const bs = $$(`#${id} button`); bs.forEach(b => b.addEventListener("click", () => { bs.forEach(o => o.setAttribute("aria-pressed", String(o === b))); cb(+b.dataset.v); out.textContent = say(); })); };
    group("ev-secs", v => { T = v; }); group("ev-fps", v => { F = v; });
    const tw = $("#ev-two"); tw.addEventListener("click", () => { two = !two; tw.setAttribute("aria-pressed", String(two)); tw.textContent = two ? "Second rhythm added" : "Add a second rhythm"; out.textContent = say(); });
  }

  /* ============================================================ one edge, moved a little, magnified two ways (one dimension, computed here) */
  function edgeSheet() {
    const c = $("#ev-edge"), sm = $("#ev-move"), sgn = $("#ev-egain"), om = $("#ev-move-out"), og = $("#ev-egain-out"), out = $("#ev-edge-out"), N = 256, X = 128, SIG = 2.2, LO = 108, HI = 158;
    const erf = x => { const s = Math.sign(x), t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return s * y; };
    const stepAt = x0 => Float64Array.from({ length: N }, (_, x) => .5 * (1 + erf((x - x0) / (SIG * Math.SQRT2))));
    const fft = (re, im, inv) => { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
      for (let len = 2; len <= n; len <<= 1) { const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const u = i + j, v = u + len / 2, tr = re[v] * cr - im[v] * ci, ti = re[v] * ci + im[v] * cr; re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } } if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; } };
    // five bands of small waves (log-Gabor) and a smooth rest, normalised so that they add up to one
    const CEN = [.2, .1, .05, .025, .0125], NB = CEN.length, Hn = [], Ln = new Float64Array(N / 2 + 1);
    for (let j = 0; j <= N / 2; j++) { const f = j / N, hb = CEN.map(fc => (f > 0 ? Math.exp(-Math.pow(Math.log(f / fc), 2) / (2 * Math.pow(Math.log(1.7), 2))) : 0)), lp = 1 / (1 + Math.pow(f / .006, 4)), P = lp + hb.reduce((a, b) => a + b, 0); hb.forEach((v, b) => { (Hn[b] = Hn[b] || new Float64Array(N / 2 + 1))[j] = v / P; }); Ln[j] = lp / P; }
    const analytic = (I, b) => { const re = Float64Array.from(I), im = new Float64Array(N); fft(re, im, false); for (let j = 0; j < N; j++) { const u = j > 0 && j < N / 2 ? 2 * Hn[b][j] : 0; re[j] *= u; im[j] *= u; } fft(re, im, true); return [re, im]; };
    const lowpass = I => { const re = Float64Array.from(I), im = new Float64Array(N); fft(re, im, false); for (let j = 0; j < N; j++) { const jj = j <= N / 2 ? j : N - j; re[j] *= Ln[jj]; im[j] *= Ln[jj]; } fft(re, im, true); return re; };
    const I0 = stepAt(X), R0 = CEN.map((_, b) => analytic(I0, b)), L0 = lowpass(I0);
    let d = .25, alpha = reduce ? 20 : 1, touched = false, I1, Rm, res = {}, dirty = true;
    const compute = () => { if (!dirty) return; I1 = stepAt(X + d); Rm = CEN.map((_, b) => analytic(I1, b)); dirty = false; };
    const phase = a => { const o = Float64Array.from(L0); for (let b = 0; b < NB; b++) { const [rr, ri] = R0[b], [mr, mi] = Rm[b]; for (let x = 0; x < N; x++) { const qr = mr[x] * rr[x] + mi[x] * ri[x], qi = mi[x] * rr[x] - mr[x] * ri[x]; let mg = a * Math.atan2(qi, qr); const keep = clamp(2 - Math.abs(mg) / Math.PI, 0, 1); mg = clamp(mg, -Math.PI, Math.PI); o[x] += keep * (rr[x] * Math.cos(mg) - ri[x] * Math.sin(mg)); } } return o; };
    const solve = () => { compute(); const tgt = stepAt(X + (1 + alpha) * d), lin = Float64Array.from(I0, (v, x) => v + alpha * (I1[x] - v)), ph = phase(alpha); res = { tgt, lin, ph }; };
    const cross = a => { for (let x = LO; x < HI; x++) if (a[x] < .5 && a[x + 1] >= .5) return x + (.5 - a[x]) / (a[x + 1] - a[x]); return NaN; };
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h); solve();
        const nar = w < 600, padL = nar ? 56 : 70, padR = nar ? 14 : 30, W = w - padL - padR, top = nar ? 20 : (w < 1200 ? 250 : 216), bot = h - (nar ? 150 : 56), Y = v => bot - (v + 1.4) / 2.55 * (bot - top), Xp = x => padL + (x - LO) / (HI - LO) * W;
        g.lineWidth = 1; g.strokeStyle = Q.line; g.setLineDash([2, 4]); [0, 1].forEach(v => { g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(w - padR, Y(v)); g.stroke(); text(g, v ? "white" : "black", padL - 8, Y(v) + 4, { col: Q.ink2, align: "right" }); }); g.setLineDash([]);
        { const x0 = padL, bar = 10 / (HI - LO) * W, yb = bot + 26; g.fillStyle = Q.spot === Q.bg ? Q.ink : Q.ink; g.fillRect(x0, yb, bar, 4); g.fillRect(x0, yb - 4, 1.5, 12); g.fillRect(x0 + bar - 1.5, yb - 4, 1.5, 12); text(g, "[10 pixels of the row]", x0 + bar + 12, yb + 5, { col: Q.ink }); }
        const line = (a, wd, col, dash) => { g.beginPath(); for (let x = LO; x <= HI; x++) { const px = Xp(x), py = clamp(Y(a[x]), top - 14, bot + 14); x > LO ? g.lineTo(px, py) : g.moveTo(px, py); } g.lineWidth = wd; g.strokeStyle = col; g.setLineDash(dash || []); g.lineJoin = "round"; g.stroke(); g.setLineDash([]); };
        g.save(); g.beginPath(); g.moveTo(Xp(LO), Y(0)); for (let x = LO; x <= HI; x++) g.lineTo(Xp(x), clamp(Y(Math.min(0, res.lin[x])), top, bot + 14)); g.lineTo(Xp(HI), Y(0)); g.closePath(); g.clip(); g.strokeStyle = Q.ink; g.lineWidth = 1.2; for (let x = padL - h; x < w; x += 8) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } g.restore();   // below black: the trench
        line(res.tgt, 2, Q.ink2, [2, 5]); line(I0, 1.6, Q.ink); line(res.lin, 2.4, Q.ink, [9, 5]); line(res.ph, 9, Q.ink);
        const leg = [["as filmed", 1.6, null], [nar ? "target" : "where it should be", 2, [2, 5]], ["linear", 2.4, [9, 5]], ["phase", 9, null]];
        const lx = nar ? padL : w - padR - 250, ly = nar ? bot + 54 : bot - 96;
        leg.forEach(([t, wd, da], i) => { const x = nar ? padL + (i % 2) * (W / 2) : lx, y = nar ? ly + Math.floor(i / 2) * 26 : ly + i * 26; g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 40, y - 4); g.lineWidth = wd; g.strokeStyle = i === 1 ? Q.ink2 : Q.ink; g.setLineDash(da || []); g.stroke(); g.setLineDash([]); text(g, `[${t}]`, x + 52, y, { col: Q.ink }); });
      },
    };
    register(c, m);
    const say = () => { solve(); const want = (1 + alpha) * d, got = cross(res.ph) - X, minL = Math.min(...res.lin.slice(LO, HI));
      om.textContent = nf(d, 2) + " px"; og.textContent = alpha; sm.value = Math.round(d / .05); sgn.value = alpha; sm.setAttribute("aria-valuetext", `${nf(d, 2)} pixels`); sgn.setAttribute("aria-valuetext", `times ${alpha}`);
      return `The edge really moves ${nf(d, 2)} pixels. Times ${alpha}, it should look as if it moved ${nf(want, 1)}. Phase moved it ${isNaN(got) ? "off the picture" : nf(got, 1)}. ` + (minL < -.05 ? `Linear dug a trench ${nf(-minL, 2)} below black.` : "Linear is still close."); };
    const upd = () => { dirty = true; m.draw(); out.textContent = say(); };
    sm.addEventListener("input", () => { touched = true; d = +sm.value * .05; upd(); }); sgn.addEventListener("input", () => { touched = true; alpha = +sgn.value; m.draw(); out.textContent = say(); });
    c.addEventListener("keydown", e => { const k = e.key; if (k === "ArrowRight" || k === "ArrowLeft") { alpha = clamp(alpha + (k === "ArrowRight" ? 1 : -1), 1, 60); } else if (k === "ArrowUp" || k === "ArrowDown") { d = clamp(d + (k === "ArrowUp" ? .05 : -.05), .05, 1); dirty = true; } else return; e.preventDefault(); touched = true; m.draw(); out.textContent = say(); });
    om.textContent = nf(d, 2) + " px"; out.textContent = ""; og.textContent = alpha; sgn.value = alpha;
    if (!reduce) { const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); const t0 = performance.now(), go = now => { if (touched) return; const k = clamp((now - t0) / 7000, 0, 1); alpha = Math.round(1 + 39 * k); m.draw(); say(); if (k < 1) requestAnimationFrame(go); else out.textContent = say(); }; requestAnimationFrame(go); }, { threshold: .6 }); io.observe(c); }
    else { m.draw(); out.textContent = say(); }
  }

  /* ============================================================ the recipe: the same trace, step by step */
  function recipeSheet(Wb) {
    const c = $("#ev-recipe"), { N, mean, X0, K, DB, A } = Wb, bnd = new Float32Array(N); for (let q = 1; q <= K; q++) if (q * 6 >= 42 && q * 6 <= 66) Wb.add(bnd, q);
    const m = {
      draw() {
        const { g, w, h, P: Q } = this; g.clearRect(0, 0, w, h);
        const nar = w < 600, padL = nar ? 64 : 84, padR = nar ? 14 : 28, W = w - padL - padR, top = 44, gap = 46, ph = (h - top - 36 - gap * 4) / 5, rows = Array.from({ length: 5 }, (_, i) => top + i * (ph + gap));
        const TX = i => padL + i / (N - 1) * W, line = (arr, y0, lo, hi, wd, col) => { g.beginPath(); arr.forEach((v, i) => { const x = TX(i), y = y0 + ph - (v - lo) / (hi - lo) * ph; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = wd; g.strokeStyle = col; g.lineJoin = "round"; g.stroke(); };
        const lab = (i, n, t) => { text(g, n, padL - 14, rows[i] + 24, { col: Q.ink, align: "right", size: 22 }); text(g, t, padL, rows[i] - 8, { col: Q.ink }); g.fillStyle = Q.ink; g.fillRect(padL, rows[i] + ph, W, 1); };
        const orig = X0.map(v => v + mean);
        lab(0, "1-2", "[one pixel over time: 301 numbers]"); line(orig, rows[0], 104.4, 107.6, 2, Q.ink);
        lab(1, "3", nar ? "[its waves, 6 to 240 a minute]" : "[its waves: strength of each, 6 to 240 beats a minute]"); const bw = Math.max(3, W / 40 - 3); for (let q = 1; q <= 40; q++) { const hh = Math.min(1, A[q] / .5) * ph; g.fillStyle = Q.ink; g.fillRect(padL + (q * 6 + 3) / 246 * W - bw / 2, rows[1] + ph - hh, bw, hh); }
        lab(2, "4", nar ? "[only 42 to 66, put back]" : "[only the waves from 42 to 66, put back together]"); g.fillStyle = Q.line; g.fillRect(padL, rows[2] + ph / 2, W, 1); line(Array.from(bnd, v => v), rows[2], -1, 1, 3, Q.spot);
        lab(3, "5", "[times 40]"); line(Array.from(bnd, v => v * 40), rows[3], -30, 30, 3, Q.spot);
        lab(4, "6", "[added back to the original]"); line(orig, rows[4], 80, 132, 1.5, Q.ink); line(Array.from(bnd, (v, i) => orig[i] + v * 40), rows[4], 80, 132, 4, Q.spot);
        for (let s = 0; s <= 10; s += 2) text(g, s + " s", padL + s / 10 * W, h - 8, { col: Q.ink2, align: s === 0 ? "left" : s === 10 ? "right" : "center" });
      },
    };
    register(c, m);
  }


  /* ---------- go ---------- */
  const cover = $(".cv");
  const img = new Image(); img.src = cover.dataset.bowl; img.decode().then(() => bowl(img)).catch(e => console.error("eulerian bowl", e));
  fetch(cover.dataset.data).then(r => r.json()).then(async D => { const next = () => new Promise(r => setTimeout(r)); const Wb = workbench(D.face); for (const f of [() => green(D.face), () => matchSheet(Wb), () => buildSheet(Wb), () => bandSheet(Wb), edgeSheet, () => limitsSheet(Wb), () => recipeSheet(Wb), () => blobs(D.shaky)]) { f(); await next(); } }).catch(e => console.error("eulerian data", e));
})();
