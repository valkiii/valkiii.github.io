// xgoduck: the duck in dots (the model's triangles, shaded and printed one dot per cell), the Pi, the cut through the head,
// the calibration page's 2047, the recorded leg runs of 18 November, the 20 ms walkway and the ladder. Data under media/stories/xgoduck/.
(function () {
  "use strict";
  const art = document.querySelector(".art-xgoduck"), head = art && art.querySelector(".cv");
  if (!art || !head) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const css = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const colours = el => { const bg = css(el, "--bg"), m = /^#([0-9a-f]{6})$/i.exec(bg), v = m ? parseInt(m[1], 16) : 0xCBC1B1, lum = ((v >> 16) * .3 + ((v >> 8) & 255) * .59 + (v & 255) * .11) / 255;
    return { ink: css(el, "--ink"), ink2: css(el, "--ink-2"), ink3: css(el, "--ink-3"), bg, spot: css(el, "--spot"), line: css(el, "--line-2"), mono: css(el, "--mono") || "monospace", disp: css(el, "--display") || "sans-serif", dark: lum < .4, solid: css(el, "--spot") === bg }; };
  const rngOf = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const narrow = () => innerWidth < 700;

  // ---------------- real numbers ----------------
  const IDS = [10, 11, 12, 13, 14, 20, 21, 22, 23, 24, 30, 31, 32, 33, 34];
  const ZERO = [1782, 1977, 1801, 2247, 1776, 2689, 2200, 2358, 1508, 1482, 1417, 2008, 1028, 3219, 1500]; // taught by hand, 18 Nov
  const SIT = [1686, 1884, 1079, 1847, 2597, 2624, 2166, 3212, 2090, 930, 276, 1012, 1111, 3237, 1498];     // resting pose, torque off
  const zeroOf = id => ZERO[IDS.indexOf(id)];
  const rawToDeg = (id, raw) => -(raw - zeroOf(id)) * 360 / 4095;
  const degToRaw = (id, d) => ((Math.round(zeroOf(id) - d * 4095 / 360) % 4096) + 4096) % 4096;
  const JOINTS = [ // name in the model, label, servo id
    ["beak", "beak", 34], ["neck_pitch", "neck pitch", 30], ["head_pitch", "head pitch", 31], ["head_yaw", "head yaw", 32], ["head_roll", "head roll", 33],
    ["left_hip_yaw", "left hip yaw", 10], ["right_hip_yaw", "right hip yaw", 20], ["left_hip_roll", "left hip roll", 11], ["right_hip_roll", "right hip roll", 21],
    ["left_hip_pitch", "left hip pitch", 12], ["right_hip_pitch", "right hip pitch", 22], ["left_knee", "left knee", 13], ["right_knee", "right knee", 23],
    ["left_ankle", "left ankle", 14], ["right_ankle", "right ankle", 24]];
  const NAME_OF = {}; JOINTS.forEach(j => NAME_OF[j[2]] = j[0]);
  const BOX = { 10: [-12.5, 25.5], 11: [-22, 22], 12: [-90, 89.5], 13: [-90, 70], 14: [-83.5, 89.5], 20: [-25.5, 12.5], 21: [-22, 22], 22: [-90, 89.5], 23: [-70, 89.5], 24: [-90, 83.5], 30: [-135, 59.5], 31: [-39, 94], 32: [-170, 169.5], 33: [-13, 13], 34: [0, 30] };
  const HOME = { 10: 0, 11: -5, 12: -23, 13: 0, 14: 23, 20: 0, 21: 5, 22: 23, 23: 0, 24: -23, 30: 20, 31: 20, 32: 0, 33: 0 };
  const SQUAT = Object.assign({}, HOME, { 12: 0, 13: 52, 14: 66, 22: 0, 23: -52, 24: -66 });
  const ZEROPOSE = {}; Object.keys(HOME).forEach(k => ZEROPOSE[k] = 0);
  const byName = pose => { const o = {}; Object.keys(pose).forEach(id => o[NAME_OF[id]] = pose[id]); return o; };

  // ---------------- stages: one canvas each, drawn when it changes or moves ----------------
  const stages = []; let raf = 0, last = 0;
  function loop(now) {
    raf = 0; const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; let any = false;
    for (const s of stages) {
      if (!s.vis) continue;
      if (s.tick && s.go && !still.matches) { s.acc = (s.acc || 0) + dt; any = true; if (s.acc >= .03) { const d = s.acc; s.acc = 0; s.tick(d); s.dirty = true; } }
      if (s.dirty) { s.dirty = false; s.render(); }
    }
    if (any) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  function stage(cv, o) {
    const s = Object.assign({ cv, g: cv.getContext("2d"), w: 0, h: 0, vis: false, dpr: 1, dirty: true, go: false }, o);
    s.render = () => { if (!s.w || !s.draw) return; s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); s.g.clearRect(0, 0, s.w, s.h); s.draw(s.g, s.w, s.h, s.c); };
    s.invalidate = () => { s.dirty = true; kick(); };
    s.fit = () => { const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
      s.dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r.width * s.dpr); cv.height = Math.round(r.height * s.dpr); s.w = r.width; s.h = r.height; s.c = colours(cv); if (s.layout) s.layout(s.w, s.h); s.dirty = true; kick(); };
    new ResizeObserver(s.fit).observe(cv);
    new IntersectionObserver(e => { s.vis = e[0].isIntersecting; if (s.vis) { s.dirty = true; kick(); } }, { rootMargin: "120px" }).observe(cv);
    stages.push(s); return s;
  }
  document.addEventListener("themechange", () => stages.forEach(s => { if (s.w) { s.c = colours(s.cv); s.dirty = true; kick(); } }));
  const txt = (g, c, s, x, y, o) => { o = o || {}; g.font = "400 13px " + c.mono; g.textAlign = o.a || "left"; g.fillStyle = o.fill || c.ink; g.fillText(s, x, y); };
  const dotsFill = (g, pts, sz) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.rect(pts[i], pts[i + 1], sz, sz); g.fill(); };
  // an elbow leader from a label to its target: along, then straight to the point
  const lead = (g, c, x0, y0, x1, y1, dot) => { g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1); g.stroke(); if (dot) { g.fillStyle = c.ink; g.beginPath(); g.arc(x1, y1, 3, 0, 6.3); g.fill(); } };

  // ---------------- the duck in dots ----------------
  // the model's triangles go into a small depth buffer, one cell per dot; each visible cell prints one dot, sized by light
  function Duck(D) {
    const nodes = [], M = {}, norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
    const qmat = q => { const [w, x, y, z] = norm(q);
      return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; };
    const b64 = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
    (function walk(n, parent) { const i = nodes.length; nodes.push({ parent, pos: n.pos, R0: qmat(n.quat), joint: n.joint, meshes: n.meshes, R: new Float64Array(9), p: new Float64Array(3) }); n.children.forEach(c => walk(c, i)); })(D.root, -1);
    Object.keys(D.meshes).forEach(k => { const m = D.meshes[k], v = b64(m.v, Int16Array); M[k] = { v, f: b64(m.f, Uint16Array), n: b64(m.n, Int8Array), s: new Float32Array(v.length) }; });
    const mul = (A, B, o) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; };
    const tmp = new Float64Array(9), rj = new Float64Array(9);
    function fk(ang) {
      nodes.forEach(n => {
        if (n.parent < 0) { n.R.set(n.R0); n.p.set(n.pos); }
        else { const { R, p } = nodes[n.parent]; mul(R, n.R0, n.R); for (let i = 0; i < 3; i++) n.p[i] = p[i] + R[3 * i] * n.pos[0] + R[3 * i + 1] * n.pos[1] + R[3 * i + 2] * n.pos[2]; }
        if (n.joint) { const a = (ang[n.joint.name] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), C = 1 - c, [x, y, z] = norm(n.joint.axis);
          rj.set([c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C]); tmp.set(n.R); mul(tmp, rj, n.R); }
      });
    }
    const C0 = [29, 0, 131], L = norm([-.5, .72, .5]);
    const axes = o => { const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch); return { r: [-cy, -sy, 0], u: [sy * sp, -cy * sp, cp], t: [-sy * cp, cy * cp, sp] }; };
    let gw = 0, gh = 0, zb, sh, id; // depth, light (0 to 1) and body number of the nearest surface in each cell
    // o: yaw, pitch, ang {joint: degrees}, hi (joint name or RegExp), cutY (drop what is nearer than this y, mm), ghost, legsOnly, dimBody, keep, alpha, k (px per mm), cx, cy, hit (array to fill)
    function draw(g, w, h, c, o) {
      fk(o.ang);
      const { r, u, t } = axes(o), cell = w < 500 ? 2.4 : 3, k = o.k / cell, ox = o.cx / cell, oy = o.cy / cell;
      const W = Math.ceil(w / cell), H = Math.ceil(h / cell);
      if (W !== gw || H !== gh) { gw = W; gh = H; zb = new Float32Array(W * H); sh = new Float32Array(W * H); id = new Uint8Array(W * H); }
      zb.fill(-1e9); id.fill(255);
      const isHot = n => !!o.hi && !!n.joint && (o.hi instanceof RegExp ? o.hi.test(n.joint.name) : n.joint.name === o.hi);
      const isLeg = n => !!n.joint && (o.keep || /hip|knee|ankle/).test(n.joint.name);
      nodes.forEach((n, ni) => {
        if (o.legsOnly && !isLeg(n)) return;
        const R = n.R, ax = a => [R[0] * a[0] + R[3] * a[1] + R[6] * a[2], R[1] * a[0] + R[4] * a[1] + R[7] * a[2], R[2] * a[0] + R[5] * a[1] + R[8] * a[2]];
        const mr = ax(r), mu = ax(u), mt = ax(t), d = [n.p[0] - C0[0], n.p[1] - C0[1], n.p[2] - C0[2]], dot = a => d[0] * a[0] + d[1] * a[1] + d[2] * a[2], or = ox + k * dot(r), ou = oy - k * dot(u), ot = dot(t), q = 1 / 50;
        n.meshes.forEach(mn => { const m = M[mn], v = m.v, s = m.s, f = m.f, nn = m.n;
          for (let i = 0; i < v.length; i += 3) { const x = v[i] * q, y = v[i + 1] * q, z = v[i + 2] * q; s[i] = or + k * (mr[0] * x + mr[1] * y + mr[2] * z); s[i + 1] = ou - k * (mu[0] * x + mu[1] * y + mu[2] * z); s[i + 2] = ot + mt[0] * x + mt[1] * y + mt[2] * z; }
          for (let i = 0; i < f.length; i += 3) {
            const nx = nn[i] / 127, ny = nn[i + 1] / 127, nz = nn[i + 2] / 127, nt = mt[0] * nx + mt[1] * ny + mt[2] * nz; if (nt <= 0) continue;
            const a = f[i] * 3, b = f[i + 1] * 3, e = f[i + 2] * 3;
            if (o.cutY != null && (n.p[1] * 3 + (R[3] * (v[a] + v[b] + v[e]) + R[4] * (v[a + 1] + v[b + 1] + v[e + 1]) + R[5] * (v[a + 2] + v[b + 2] + v[e + 2])) * q) / 3 < o.cutY) continue; // a cut-away: drop what lies nearer than the plane
            const x0 = s[a], y0 = s[a + 1], x1 = s[b], y1 = s[b + 1], x2 = s[e], y2 = s[e + 1], A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!A) continue;
            const X0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - .5)), X1 = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2) - .5)), Y0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - .5)), Y1 = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2) - .5)); if (X0 > X1 || Y0 > Y1) continue;
            const lit = Math.max(0, (mr[0] * nx + mr[1] * ny + mr[2] * nz) * L[0] + (mu[0] * nx + mu[1] * ny + mu[2] * nz) * L[1] + nt * L[2]);
            for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { const px = X + .5, py = Y + .5, w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / A, w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / A; if (w1 < -1e-4 || w2 < -1e-4 || w1 + w2 > 1.0001) continue;
              const z = s[a + 2] + w1 * (s[b + 2] - s[a + 2]) + w2 * (s[e + 2] - s[a + 2]), j = Y * W + X; if (z > zb[j]) { zb[j] = z; sh[j] = lit; id[j] = ni; } }
          } });
      });
      const ink = new Path2D(), hot = new Path2D(), dim = new Path2D(), hit = o.hit; if (hit) hit.length = 0;
      const put = (p, x, y, s) => p.rect((x + .5) * cell - s / 2, (y + .5) * cell - s / 2, s, s);
      for (let Y = 1; Y < H - 1; Y++) for (let X = 1; X < W - 1; X++) { const j = Y * W + X; if (id[j] === 255) continue;
        const z = zb[j], n = nodes[id[j]], l = sh[j];
        const step = Math.max(zb[j - 1], zb[j + 1], zb[j - W], zb[j + W]) - z, drop = z - Math.min(zb[j - 1], zb[j + 1], zb[j - W], zb[j + W]), crease = Math.abs(sh[j + 1] - l) + Math.abs(sh[j + W] - l);
        // behind a nearer part: a gap; on an outline: a full dot; else the light decides
        let a = c.dark ? .1 + .85 * Math.pow(l, 1.25) : 1 - .88 * Math.pow(l, .8); if (step > 7) a = c.dark ? 0 : 1; else if (drop > 7) a = 1; else if (crease > .5) a = Math.min(1, a + .35);
        if (o.ghost) a = drop > 7 ? .8 : 0; const s = cell * Math.sqrt(a); if (s < .55) continue;
        put(isHot(n) ? hot : o.dimBody && !isLeg(n) ? dim : ink, X, Y, s); if (hit) hit.push((X + .5) * cell, (Y + .5) * cell, id[j]); }
      g.save(); g.globalAlpha = o.alpha == null ? 1 : o.alpha; g.fillStyle = c.ink; g.fill(ink); g.fillStyle = c.solid ? c.ink : c.spot; g.fill(hot); g.globalAlpha *= .42; g.fillStyle = c.ink; g.fill(dim); g.restore();
    }
    const pivot = (name, o) => { const n = nodes.find(n => n.joint && n.joint.name === name); if (!n) return null; fk(o.ang);
      const { r, u } = axes(o), d = [n.p[0] - C0[0], n.p[1] - C0[1], n.p[2] - C0[2]]; return { x: o.cx + o.k * (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]), y: o.cy - o.k * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) }; };
    const jointOfNode = i => nodes[i] && nodes[i].joint ? nodes[i].joint.name : null;
    return { draw, pivot, jointOfNode };
  }
  const fitDuck = (w, h) => ({ k: Math.min(h * .95 / 275, w * .94 / 170), cx: w / 2, cy: h / 2 });

  // ---------------- data: the model and the head cut load apart, so the page stands without either ----------------
  const get = u => fetch(u).then(r => r.json());
  // without the makers' model (model3d: false in projects.yaml) the page shows its still prints
  const none = Promise.resolve(null), duckP = head.dataset.duck ? get(head.dataset.duck).then(Duck).catch(() => null) : none, shellP = head.dataset.shell ? get(head.dataset.shell).catch(() => null) : none;
  const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const live = cv => cv.closest(".xd-fig").classList.add("xd-live"); // the still print gives way once the real drawing is up
  const erase = g => { g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000"; g.fill(); g.restore(); }; // a real hole, so the still print made from it has one too
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const hatch = (g, x, y, w, h, step) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.beginPath(); for (let q = -h; q < w; q += step) { g.moveTo(x + q, y + h); g.lineTo(x + q + h, y); } g.stroke(); g.restore(); };

  // ================= the lab =================
  const lab = $("xd-lab");
  let labS = null;
  const labState = { yaw: -.85, pitch: .1, swing: 0, cur: Object.assign(byName(HOME), { beak: 22 }), from: null, to: null, tw: 1, sel: "beak", touched: false, auto: !still.matches, hit: [], drag: null };
  function labPose(p, quick) { labState.from = Object.assign({}, labState.cur); labState.to = Object.assign({ beak: labState.cur.beak }, byName(p)); labState.tw = quick || still.matches ? 1 : 0; if (quick || still.matches) Object.assign(labState.cur, labState.to); labS.go = true; labS.invalidate(); syncSlider(); }
  const pick = name => { labState.sel = name; labState.touched = true; syncSlider(); labS.invalidate(); };
  function syncSlider() {
    const sl = $("xd-ang"), j = JOINTS.find(j => j[0] === labState.sel), b = BOX[j[2]], a = labState.cur[j[0]] || 0;
    sl.min = b[0]; sl.max = b[1]; sl.value = a; $("xd-ang-l").textContent = (j[0] === "beak" ? "Open the " : "Bend the ") + j[1];
    $("xd-read").textContent = cap(j[1]) + (Math.abs(a) < .5 ? ", straight." : j[0] === "beak" ? ", open " + Math.round(a) + " degrees." : ", bent " + Math.round(Math.abs(a)) + " degrees.");
    document.querySelectorAll("#xd-joints button").forEach(b2 => b2.setAttribute("aria-pressed", labState.touched && b2.dataset.j === labState.sel ? "true" : "false"));
  }
  function buildLab(duck) {
    const ul = $("xd-joints");
    JOINTS.forEach(j => { const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.dataset.j = j[0]; b.setAttribute("aria-pressed", "false"); b.textContent = j[1]; b.onclick = () => pick(j[0]); li.appendChild(b); ul.appendChild(li); });
    labS = stage(lab, {
      draw(g, w, h, c) {
        const f = fitDuck(w, h), o = Object.assign({ yaw: labState.yaw, pitch: labState.pitch, ang: labState.cur, hi: labState.touched ? labState.sel : /beak|ankle/, hit: labState.hit }, f);
        duck.draw(g, w, h, c, o); live(lab);
        if (!labState.touched) return;
        const pv = duck.pivot(labState.sel, o), j = JOINTS.find(j => j[0] === labState.sel);
        if (pv) { const left = pv.x < w / 2, x1 = left ? 10 : w - 10, ln = "[" + j[1] + "]", wd = ln.length * 7.9 + 8;
          g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(pv.x, pv.y); g.lineTo(left ? 10 + wd : w - 10 - wd, pv.y); g.stroke();
          g.fillStyle = c.solid ? c.ink : c.spot; g.beginPath(); g.arc(pv.x, pv.y, 5, 0, 6.3); g.fill(); g.strokeStyle = c.ink; g.beginPath(); g.arc(pv.x, pv.y, 5, 0, 6.3); g.stroke();
          txt(g, c, ln, x1, clamp(pv.y - 8, 16, h - 12), { a: left ? "left" : "right" }); }
      },
      tick(dt) {
        const s = labState; let moving = false;
        if (s.tw < 1) { s.tw = Math.min(1, s.tw + dt / .55); const e = ease(s.tw); Object.keys(s.to).forEach(k => s.cur[k] = s.from[k] + (s.to[k] - s.from[k]) * e); moving = true; syncSlider(); }
        if (s.auto && !still.matches) { s.swing += dt * .5; s.yaw = -.85 + .45 * Math.sin(s.swing); moving = true; }
        labS.go = moving;
      }
    });
    labS.go = !still.matches;
    syncSlider();
    const stop = () => { labState.auto = false; };
    lab.addEventListener("pointerdown", e => { lab.setPointerCapture(e.pointerId); labState.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false }; stop(); });
    lab.addEventListener("pointermove", e => { const d = labState.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 5) d.moved = true;
      if (d.moved) { labState.yaw += dx * .008; labState.pitch = clamp(labState.pitch + dy * .006, -.45, 1.05); labS.invalidate(); } d.x = e.clientX; d.y = e.clientY; });
    lab.addEventListener("pointerup", e => { const d = labState.drag; labState.drag = null; if (d && !d.moved) { const r = lab.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = 15, bi = -1; const H = labState.hit; for (let i = 0; i < H.length; i += 3) { const dd = Math.hypot(H[i] - x, H[i + 1] - y); if (dd < best) { best = dd; bi = H[i + 2]; } } const jn = bi < 0 ? null : duck.jointOfNode(bi); if (jn) pick(jn); } });
    lab.addEventListener("pointercancel", () => { labState.drag = null; });
    lab.addEventListener("keydown", e => { const m = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (!m) return; e.preventDefault(); stop(); labState.yaw += m[0]; labState.pitch = clamp(labState.pitch + m[1], -.45, 1.05); labS.invalidate(); });
    $("xd-ang").addEventListener("input", e => { stop(); labState.touched = true; labState.cur[labState.sel] = +e.target.value; labState.tw = 1; syncSlider(); labS.invalidate(); });
    document.querySelectorAll("[data-pose]").forEach(b => b.addEventListener("click", () => { stop(); labPose({ zero: ZEROPOSE, home: HOME, squat: SQUAT }[b.dataset.pose]); document.querySelectorAll("[data-pose]").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false")); }));
    document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => { stop(); labState.yaw = b.dataset.view === "side" ? 0 : -Math.PI / 2; labState.pitch = .06; labS.invalidate(); }));
  }

  // ================= the Pi, 65 by 30 mm =================
  function buildPi() {
    const cv = $("xd-pi"), rnd = rngOf(3); let dots = null, dk = 0;
    stage(cv, { draw(g, w, h, c) {
      const nar = narrow(), bw = w * (nar ? .9 : .84), k = bw / 65, bx = nar ? w * .05 : w * .06, bh = 30 * k, by = (h - bh) / 2, X = x => bx + x * k, Y = y => by + (30 - y) * k;
      if (!dots || dk !== k) { dk = k; dots = []; const n = Math.round(65 * 30 * k * k / 55); for (let i = 0; i < n; i++) dots.push(rnd() * 65, rnd() * 30); }
      g.fillStyle = c.ink2; const pts = []; for (let i = 0; i < dots.length; i += 2) pts.push(X(dots[i]), Y(dots[i + 1])); dotsFill(g, pts, 1.3);
      g.strokeStyle = c.ink; g.lineWidth = 1.6; g.beginPath(); g.roundRect(X(0), Y(30), 65 * k, 30 * k, 3 * k); g.stroke();
      [[3.5, 3.5], [61.5, 3.5], [3.5, 26.5], [61.5, 26.5]].forEach(([x, y]) => { g.fillStyle = c.bg; g.beginPath(); g.arc(X(x), Y(y), 1.375 * k, 0, 6.3); g.fill(); g.stroke(); });
      // the processor, and the ports on the long edge: mini HDMI, the data micro-USB (the servo adapter), the power micro-USB
      g.fillStyle = c.bg; g.fillRect(X(23), Y(21), 12 * k, 12 * k); g.strokeRect(X(23), Y(21), 12 * k, 12 * k); hatch(g, X(23) + 4, Y(21) + 4, 12 * k - 8, 12 * k - 8, 6);
      const port = (cx, wd, dp) => { g.fillStyle = c.bg; g.fillRect(X(cx - wd / 2), Y(dp), wd * k, (dp + .8) * k); g.strokeRect(X(cx - wd / 2), Y(dp), wd * k, (dp + .8) * k); hatch(g, X(cx - wd / 2) + 2, Y(dp) + 2, wd * k - 4, (dp + .8) * k - 4, 5); };
      port(12.4, 11.2, 3.1); port(54, 8, 5.6);
      g.fillStyle = c.bg; g.fillRect(X(41.4 - 4), Y(5.6), 8 * k, 6.4 * k); g.fillStyle = c.solid ? c.ink : c.spot; g.globalAlpha = .55; g.fillRect(X(41.4 - 4), Y(5.6), 8 * k, 6.4 * k); g.globalAlpha = 1; g.strokeRect(X(41.4 - 4), Y(5.6), 8 * k, 6.4 * k);
      // the camera socket at the right-hand short edge, empty; the SD card slot at the other
      g.fillStyle = c.bg; g.fillRect(X(63.4), Y(20.5), 2.2 * k, 11 * k); g.strokeRect(X(63.4), Y(20.5), 2.2 * k, 11 * k);
      g.fillRect(X(-.6), Y(21), 4 * k, 12 * k); g.strokeRect(X(-.6), Y(21), 4 * k, 12 * k);
      // the 40-pin header, the motion sensor on pins 1, 3, 5, 6 and 17
      g.fillStyle = c.bg; g.fillRect(X(7), Y(27.6), 51 * k, 5 * k); g.strokeRect(X(7), Y(27.6), 51 * k, 5 * k);
      const used = { 1: 1, 3: 1, 5: 1, 6: 1, 17: 1 };
      for (let n = 1; n <= 40; n++) { const col = Math.ceil(n / 2) - 1, x = 7 + 1.27 + col * 2.54, y = n % 2 ? 23.83 : 26.37, u = used[n];
        g.beginPath(); g.arc(X(x), Y(y), u ? .95 * k : .55 * k, 0, 6.3); if (u) { g.fillStyle = c.bg; g.fill(); g.lineWidth = 2.4; g.stroke(); g.lineWidth = 1.6; } else { g.fillStyle = c.ink; g.fill(); } }
      const p6 = { x: X(7 + 1.27 + 2 * 2.54), y: Y(26.37) }, pu = { x: X(41.4), y: Y(0) }, top = by - 26, bot = by + bh + 26, lab = (s, x, y, a) => txt(g, c, s, x, y, { a });
      lab(nar ? "[motion sensor]" : "[motion sensor, on these pins]", p6.x, top); g.beginPath(); g.moveTo(p6.x, top + 6); g.lineTo(p6.x, p6.y - 8); g.stroke();
      lab("[servo adapter]", pu.x, bot); g.beginPath(); g.moveTo(pu.x, pu.y + 1); g.lineTo(pu.x, bot - 16); g.stroke();
      lab(nar ? "[camera socket]" : "[camera socket, empty]", w - 12, bot + 26, "right"); g.beginPath(); g.moveTo(w - 30, bot + 10); g.lineTo(w - 30, Y(15)); g.lineTo(X(65.6), Y(15)); g.stroke();
    } });
  }

  // ================= the cut through the head =================
  function buildHead(duck, S) {
    const cv = $("xd-head"), fig = cv.closest(".xd-fig");
    const items = ["second shell, up to 15 mm higher at the back", "first shell: the plugs hit it", "the Pi, 65 mm long, with room above it for the plugs", "the eye: a camera will go behind it"];
    stage(cv, { draw(g, w, h, c) {
      const nar = w < 760, X0 = nar ? -30 : -40, X1 = nar ? 112 : 130, K = w / (X1 - X0), Z1 = nar ? 288 : 298, mx = x => (x - X0) * K, mz = z => (Z1 - z) * K, spot = c.solid ? c.ink : c.spot;
      if (duck) { duck.draw(g, w, h, c, { yaw: Math.PI, pitch: 0, ang: { beak: 20 }, hi: /beak/, k: K, cx: K * (29 - X0), cy: K * (Z1 - 131) }); live(cv); }
      const ring = r => { g.beginPath(); r.forEach((p, i) => i ? g.lineTo(mx(p[0]), mz(p[1])) : g.moveTo(mx(p[0]), mz(p[1]))); g.closePath(); };
      if (S) { // the window: everything under the second shell and above z 240 is taken away
        const top = []; for (let x = -14; x <= 89; x += 1) { let z = -1; S.v2[0].forEach(p => { if (Math.abs(p[0] - x) < 1.4 && p[1] > z) z = p[1]; }); if (z > 240) top.push([x, z]); }
        ring(top.concat([[89, 240], [top[0][0], 240]])); erase(g); g.strokeStyle = c.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(mx(top[0][0]), mz(240)); g.lineTo(mx(89), mz(240)); g.stroke();
        g.save(); g.beginPath(); g.rect(0, 0, w, mz(240)); g.clip(); g.lineWidth = 2; g.strokeStyle = c.ink; g.setLineDash([7, 6]); ring(S.v1[0]); g.stroke(); g.setLineDash([]); g.fillStyle = c.ink; ring(S.v2[0]); g.fill(); g.restore(); }
      g.strokeStyle = spot; g.lineWidth = 2.5; g.setLineDash([10, 7]); g.strokeRect(mx(14.5), mz(267.4), 69 * K, 21 * K); g.setLineDash([]);
      g.strokeStyle = c.ink; g.lineWidth = 1.2; g.beginPath(); g.rect(mx(23.5), mz(254.9), 51 * K, 8.5 * K); erase(g); g.strokeRect(mx(23.5), mz(254.9), 51 * K, 8.5 * K); hatch(g, mx(23.5), mz(254.9), 51 * K, 8.5 * K, 7);
      g.fillStyle = spot; g.fillRect(mx(16.5), mz(246.4), 65 * K, Math.max(10, 2.4 * K));
      // labels: words above the head on paper, numbers with a key on the phone
      const L = (n, s, tx, tz, x, z, a) => { const px = mx(x), pz = mz(z), t = "[" + (nar ? n : s) + "]", W = t.length * 7.9, x0 = a === "right" ? tx - W : tx; g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(clamp(px, x0 + 8, x0 + W - 8), tz + 6); g.lineTo(px, pz); g.stroke(); g.beginPath(); g.arc(px, pz, 4.5, 0, 6.3); erase(g); g.lineWidth = 1.6; g.stroke(); txt(g, c, t, x0, tz); };
      if (nar) { L(1, "", mx(14), 16, 22, 271); L(2, "", mx(-16), mz(271), 9, 252.2); L(3, "", mx(48), 16, 48, 245.4); L(4, "", w - 8, 16, 99, 241, "right"); }
      else { L(1, items[0], mx(6), 18, 22, 271); L(2, items[1], 60, 48, 9, 252.2); L(3, items[2], mx(36), 48, 62, 245.4); L(4, items[3], w - 12, 78, 99, 241, "right"); }
    } });
    const key = document.createElement("ol"); key.className = "xd-key"; fig.appendChild(key); key.innerHTML = items.map(i => "<li>" + i + "</li>").join("");
    const upd = () => { key.hidden = cv.clientWidth >= 760; }; new ResizeObserver(upd).observe(cv);
  }

  // ================= the calibration page, drawn =================
  function buildZero(duck) {
    const cv = $("xd-zero"), out = $("xd-zero-out"), A0 = {}, A1 = {}, ang = {};
    IDS.forEach((id, i) => { A0[NAME_OF[id]] = rawToDeg(id, SIT[i]); A1[NAME_OF[id]] = rawToDeg(id, 2047); });
    let p = 0, tgt = 0, tile = null, hk = "";
    const tileOf = (g, ink) => { const t = document.createElement("canvas"), n = t.width = t.height = 8, q = t.getContext("2d"); q.strokeStyle = ink; q.lineWidth = 2.2; q.beginPath(); for (let i = -n; i <= n; i += n) { q.moveTo(i - 2, n + 2); q.lineTo(i + n + 2, -2); } q.stroke(); return g.createPattern(t, "repeat"); };
    const s = stage(cv, { draw(g, w, h, c) {
      const e = ease(p); Object.keys(A0).forEach(n => ang[n] = A0[n] + (A1[n] - A0[n]) * e);
      const fs = Math.min(w * (narrow() ? .38 : .42), h * .44), base = 34 + fs * .73; g.font = "800 " + fs + "px " + c.disp; g.textAlign = "center"; if (hk !== c.ink) { hk = c.ink; tile = tileOf(g, c.ink); }
      g.fillStyle = tile; g.fillText("2047", w * .5, base); g.strokeStyle = c.ink; g.lineWidth = 2.5; g.strokeText("2047", w * .5, base);
      // the folded duck sits on the bottom edge and slides down as it unfolds, so the number stays readable at both ends
      const k = Math.min((h - base) * 1.04 / 224, w * .9 / 310), o = { yaw: -.75, pitch: .08, ang, hi: /neck_pitch/, k, cx: w * .5, cy: h - 6 - (84 + 60 * e) * k };
      duck.draw(g, w, h, c, o); live(cv);
      if (e > .02) txt(g, c, "[neck, in green: " + Math.round(e * 155.7) + " degrees]", 12, 16);
    },
    tick(dt) { const d = tgt - p; p += Math.sign(d) * Math.min(Math.abs(d), dt / 2.4); s.go = p !== tgt; if (!s.go) report(); } });
    const report = () => { out.textContent = tgt ? "Every servo sent to 2047: the neck 156 degrees back, the head sideways, the legs wherever they land." : ""; };
    const go = to => { tgt = to; if (still.matches) { p = to; report(); s.invalidate(); } else { out.textContent = ""; s.go = true; s.invalidate(); } };
    $("xd-open").onclick = () => go(1); $("xd-back").onclick = () => go(0);
  }

  // ================= the leg runs of 18 November =================
  const LEGS = [10, 11, 12, 13, 14, 20, 21, 22, 23, 24];
  const A_START = { 10: 1798, 11: 1909, 12: 1332, 13: 1429, 14: 1446, 20: 2686, 21: 2171, 22: 2960, 23: 2294, 24: 1645 };
  const RUNS = {
    full: { label: "Whole legs", start: { 10: 1820, 11: 1920, 12: 2056, 13: 1895, 14: 1461, 20: 2652, 21: 2058, 22: 2116, 23: 1528, 24: 1641 }, off: { 10: 17, 11: -1, 12: 20, 13: 1, 14: -8, 20: -24, 21: -62, 22: -15, 23: 0, 24: 140 }, ramp: 4, hold: 6, ids: LEGS },
    a4: { label: "Ankle alone", start: Object.assign({}, A_START, { 24: 1594 }), off: { 24: 108 }, ramp: 2, hold: 2, ids: [24] },
    a8: { label: "Ankle alone, twice the stiffness", start: Object.assign({}, A_START, { 24: 1592 }), off: { 24: 38 }, ramp: 2, hold: 2, ids: [24] } };
  const LBL = { 21: "right hip roll", 24: "right ankle" };
  function buildLegs(duck) {
    const cv = $("xd-legs"), play = $("xd-play"), sl = $("xd-t"), clock = $("xd-clock"), out = $("xd-legs-out"), box = $("xd-runs"), errs = $("xd-err");
    let run = "full", t = 0, playing = false, phase = "", ghostKey = ""; const ghost = document.createElement("canvas");
    const seq = r => { const R = RUNS[r], pre = .9, post = .4; return { pre, ramp: R.ramp, hold: R.hold, post, total: pre + R.ramp * 2 + R.hold + post }; };
    const reached = (r, id) => { const R = RUNS[r], z = R.target ? R.target[id] : zeroOf(id); return rawToDeg(id, z + R.off[id]); };
    const startDeg = (r, id) => rawToDeg(id, RUNS[r].start[id]);
    const poseAt = (r, tt) => { const R = RUNS[r], S = seq(r), p = {}; let f = 0, ph;
      if (tt < S.pre) { f = 0; ph = "start"; } else if (tt < S.pre + S.ramp) { f = ease((tt - S.pre) / S.ramp); ph = "ramp"; } else if (tt < S.pre + S.ramp + S.hold) { f = 1; ph = "hold"; } else if (tt < S.pre + S.ramp * 2 + S.hold) { f = 1 - ease((tt - S.pre - S.ramp - S.hold) / S.ramp); ph = "back"; } else { f = 0; ph = "end"; }
      LEGS.forEach(id => { const a = startDeg(r, id), b = R.ids.includes(id) ? reached(r, id) : a; p[NAME_OF[id]] = a + (b - a) * f; });
      return { ang: p, ph }; };
    const deg = (R, id) => Math.abs(R.off[id]) * 360 / 4095;
    const say = ph => { if (ph === phase) return; phase = ph; const R = RUNS[run];
      out.textContent = { start: "Torque off, the legs as they hung.", ramp: "Moving to the target over " + R.ramp + " seconds.", hold: R.ids.length === 1 ? "Holding. The ankle is " + deg(R, 24).toFixed(1) + " degrees short." : "Holding. The right ankle is " + deg(R, 24).toFixed(1) + " degrees short, the right hip roll " + deg(R, 21).toFixed(1) + ".", back: "Moving back.", end: "Torque off." }[ph]; };
    const s = stage(cv, { draw(g, w, h, c) {
      const f = fitDuck(w, h), P = poseAt(run, t), base = { yaw: Math.PI + .55, pitch: .08, hi: "right_ankle", dimBody: true, keep: /^right_(hip|knee|ankle)/ }, zero = {}; LEGS.forEach(id => zero[NAME_OF[id]] = 0);
      const gk = [w, h, s.dpr, c.ink].join(); // the target never moves: print it once
      if (ghostKey !== gk) { ghostKey = gk; ghost.width = cv.width; ghost.height = cv.height; const gg = ghost.getContext("2d"); gg.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); duck.draw(gg, w, h, c, Object.assign({ ang: zero, alpha: .8, ghost: true, legsOnly: true }, base, f, { hi: null, dimBody: false })); }
      g.drawImage(ghost, 0, 0, w, h);
      duck.draw(g, w, h, c, Object.assign({ ang: P.ang }, base, f)); live(cv);
      const pv = duck.pivot("right_ankle", Object.assign({ ang: P.ang }, base, f)); if (pv) { const nar = narrow(), tx = nar ? w - 10 : w - 12, ty = clamp(pv.y + 30, 30, h - 50); g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(pv.x, pv.y); g.lineTo(pv.x + 24, ty - 4); g.lineTo(tx - (nar ? 130 : 160), ty - 4); g.stroke(); txt(g, c, "[right ankle]", tx, ty, { a: "right" }); }
      txt(g, c, "[faint: where it was asked to go]", 12, 22, { fill: c.ink2 });
      say(P.ph); sl.value = Math.round(t / seq(run).total * 1000); clock.textContent = t.toFixed(1) + " s"; },
    tick(dt) { if (!playing) { s.go = false; return; } t += dt; if (t >= seq(run).total) { t = seq(run).total; playing = false; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); s.go = false; } } });
    const showErr = () => { const R = RUNS[run], ids = R.ids.filter(id => LBL[id]); let rest = 0; R.ids.forEach(id => { if (!LBL[id]) rest = Math.max(rest, deg(R, id)); });
      errs.innerHTML = ids.map(id => '<div class="' + (id === 24 ? "hot" : "") + '"><span>' + LBL[id] + '</span><span class="bar" style="width:' + (deg(R, id) / 13 * 100).toFixed(1) + '%"></span><b>' + deg(R, id).toFixed(1) + "\u00B0</b></div>").join("") + (R.ids.length > 2 ? "<p>The other eight: " + rest.toFixed(1) + " degrees or less.</p>" : ""); };
    Object.keys(RUNS).forEach(k => { const b = document.createElement("button"); b.type = "button"; b.dataset.run = k; b.setAttribute("aria-pressed", k === run ? "true" : "false"); b.textContent = RUNS[k].label; b.onclick = () => { run = k; t = 0; phase = ""; playing = false; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false")); showErr(); s.invalidate(); }; box.appendChild(b); });
    play.onclick = () => { if (still.matches) { const S = seq(run); t = t < S.pre + S.ramp ? S.pre + S.ramp + 1 : 0; s.invalidate(); return; } if (playing) { playing = false; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); s.go = false; return; } if (t >= seq(run).total - .05) t = 0; playing = true; play.textContent = "Pause"; play.setAttribute("aria-pressed", "true"); s.go = true; kick(); };
    sl.oninput = () => { playing = false; play.textContent = "Play"; play.setAttribute("aria-pressed", "false"); t = sl.value / 1000 * seq(run).total; s.invalidate(); };
    showErr();
    if (still.matches) { t = seq("full").pre + 4 + 1; }
  }

  // ================= one 20 ms slot, as a walkway =================
  function buildWalk(duck) {
    const cv = $("xd-walk"), sl = $("xd-inf"), msEl = $("xd-ms"), out = $("xd-loop-out");
    const val = () => +sl.value;
    const plan = T => { const m = T >= 20 ? Math.floor((T - 20) / 20) + 1 : 0, step = 20 * (m + 1), starts = []; for (let s0 = 0; s0 < 90; s0 += step) starts.push(s0); return { m, step, starts, rate: 1000 / step }; };
    const say = () => { const T = val(), P = plan(T); msEl.textContent = T.toFixed(1); $("xd-sub").textContent = T < 10 ? "A normal step of the network on the Pi. It has 20." : T < 20 ? "A slow step of the network on the Pi. It has 20." : "Too late. The step has 20."; out.textContent = T < 20 ? T.toFixed(1) + " ms fits in the slot: 50 steps a second." : T.toFixed(1) + " ms is too late: " + (P.m === 1 ? "every other slot" : P.m + " slots after each step") + " skipped, " + (P.rate % 1 ? P.rate.toFixed(1) : P.rate) + " steps a second."; };
    const s = stage(cv, { draw(g, w, h, c) {
      const nar = narrow(), T = val(), P = plan(T), sh = nar ? 130 : 170, y0 = h - sh, xl = w * (nar ? .48 : .4), D = nar ? 46 : 66, ppm = (w - xl) / D, bh = sh * .5, by = y0 + (sh - bh) / 2;
      g.strokeStyle = c.ink2; g.lineWidth = 1; hatch(g, xl, y0, w - xl, sh, 12);
      g.strokeStyle = c.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xl, y0); g.lineTo(w, y0); g.moveTo(0, h - 1); g.lineTo(w, h - 1); g.stroke();
      if (duck) { const k = Math.min((h - 20) / 285, xl * .98 / 165); duck.draw(g, w, h, c, { yaw: Math.PI + .7, pitch: .08, ang: byName(HOME), k, cx: xl * .5, cy: h - 8 - 141 * k }); live(cv); }
      // slots: each is 20 ms wide; the step is a solid bar laid along it
      g.lineWidth = 1; g.beginPath(); for (let q = 0; q <= D; q += 20) { g.moveTo(xl + q * ppm, y0); g.lineTo(xl + q * ppm, h); } g.stroke();
      for (let q = 0; q <= D; q += 20) txt(g, c, q + (q === 20 ? (T >= 20 && !nar ? " ms [over the line]" : " ms") : ""), xl + q * ppm + 6, y0 - 10);
      const rr = rngOf(4), sk = []; P.starts.forEach(s0 => { for (let q = s0 + 20; q < Math.min(D + 20, s0 + P.step); q += 20) for (let m = 0; m < 420; m++) sk.push(xl + (q + rr() * 20) * ppm, y0 + 6 + rr() * (sh - 12)); });
      g.fillStyle = c.ink; dotsFill(g, sk, 2);
      P.starts.forEach(s0 => { const x0 = xl + s0 * ppm, x1 = x0 + T * ppm, se = x0 + 20 * ppm; if (x0 >= w) return;
        g.fillStyle = c.ink; g.fillRect(x0, by, Math.min(x1, se) - x0, bh); if (x1 > se) { g.lineWidth = 2; g.strokeRect(se, by, x1 - se, bh); } });
    } });
    sl.addEventListener("input", () => { say(); s.invalidate(); });
    document.querySelectorAll("[data-ms]").forEach(b => b.addEventListener("click", () => { sl.value = b.dataset.ms; say(); s.invalidate(); }));
    say();
  }

  // ================= the ladder, with the duck at its foot =================
  const RUNGS = [ // rung, words (only four carry any), status
    [1, "legs straight, checked by eye", "open"], [2, "", ""], [3, "", ""], [4, "", ""], [5, "", ""], [6, "motion sensor screwed down", ""], [7, "", ""], [8, "", ""], [9, "", ""],
    [10, "stand for 30 seconds on its own", ""], [11, "walk for two minutes without a fall", ""], [12, "", ""]];
  function buildLadder(duck) {
    const cv = $("xd-ladder");
    stage(cv, { draw(g, w, h, c) {
      const nar = narrow(), gy = h - 40, lean = Math.tan(6 * Math.PI / 180), sp = nar ? 66 : Math.min(90, (h - 190) / 11.3), half = nar ? 36 : 74, rw = nar ? 16 : 26, fx = nar ? 74 : Math.min(w * .32, 470), y1 = gy - (nar ? 38 : 70);
      const rx = (y, side) => fx + side * half + (gy - y) * lean; // a rail's centre at height y
      const rail = side => { g.fillStyle = c.solid ? c.ink : c.spot; g.beginPath(); g.moveTo(rx(gy, side) - rw / 2, gy); g.lineTo(rx(gy, side) + rw / 2, gy); g.lineTo(rx(-60, side) + rw / 2, -60); g.lineTo(rx(-60, side) - rw / 2, -60); g.closePath(); g.fill(); };
      g.strokeStyle = c.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, gy); g.lineTo(w, gy); g.stroke();
      rail(-1);
      const bh = nar ? 14 : 22;
      RUNGS.forEach(([n, wd]) => { const y = y1 - (n - 1) * sp, xa = rx(y, -1) - rw / 2, xb = rx(y, 1) + rw / 2;
        g.beginPath(); g.rect(xa, y - bh / 2, xb - xa, bh); erase(g); g.lineWidth = 1.5; g.strokeStyle = c.ink; g.strokeRect(xa, y - bh / 2, xb - xa, bh); g.lineWidth = 1; hatch(g, xa, y - bh / 2, xb - xa, bh, 6); });
      rail(1);
      const duckH = nar ? 260 : 440;
      RUNGS.forEach(([n, wd]) => { const y = y1 - (n - 1) * sp, xr = rx(y, 1) + rw / 2;
        txt(g, c, String(n), rx(y, -1) - rw / 2 - 8, y + 4, { a: "right", fill: wd ? c.ink : c.ink2 });
        if (!wd) return; const ly = nar && y > gy - duckH - 30 ? gy - duckH - 36 : y, lx = rx(ly, 1) + rw / 2 + (nar ? 26 : 90), labW = Math.max(12, Math.floor((w - lx - 14) / 7.9));
        g.strokeStyle = c.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(xr + 4, y); if (ly !== y) { g.lineTo(lx - 8, y); } g.lineTo(lx - 8, ly); g.stroke();
        const words = wd.split(" "), lines = []; let ln = ""; words.forEach(wo => { if ((ln + " " + wo).trim().length > labW) { lines.push(ln); ln = wo; } else ln = (ln + " " + wo).trim(); }); lines.push(ln);
        lines.forEach((l, i) => txt(g, c, (i ? "" : "[") + l + (i === lines.length - 1 ? "]" : ""), lx, ly + 4 + i * 17)); });
      if (duck) { const k = duckH / 275, pose = Object.assign(byName(HOME), { beak: 26, head_pitch: -28, neck_pitch: 8 }); duck.draw(g, w, h, c, { yaw: 2.4, pitch: .04, ang: pose, k, cx: nar ? w * .66 : Math.max(fx - half - 175, 150), cy: gy - 131 * k - 14 }); live(cv); }
    } });
  }

  // ================= photographs, printed in dots =================
  // A cut-out photograph is sampled once per dot of a staggered grid. A dot is as big as the print is dark (or light, on dark paper).
  // Dots take the ink, or the photograph's own colour. The grids come from images of 500 px or so: nothing else of the photographs is kept.
  const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  function dotGrid(img, w, h, cell) {
    const dy = cell * .866, rows = Math.ceil(h / dy), cols = Math.ceil(w / cell) + 1, sw = Math.max(2, Math.round(w * 2 / cell)), sh = Math.max(2, Math.round(h * 2 / cell));
    const t = document.createElement("canvas"); t.width = sw; t.height = sh; const tg = t.getContext("2d", { willReadFrequently: true }); tg.imageSmoothingQuality = "high"; tg.drawImage(img, 0, 0, sw, sh);
    const d = tg.getImageData(0, 0, sw, sh).data, G = { x: [], y: [], l: [], a: [], col: [], n: 0 };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * cell + (j & 1) * cell / 2, y = j * dy; if (x >= w || y >= h) continue;
      const o = (Math.min(sh - 1, Math.floor(y / h * sh)) * sw + Math.min(sw - 1, Math.floor(x / w * sw))) * 4;
      G.x.push(x); G.y.push(y); G.a.push(d[o + 3] / 255); G.l.push((.3 * d[o] + .59 * d[o + 1] + .11 * d[o + 2]) / 255); G.col.push((d[o] >> 4) << 8 | (d[o + 1] >> 4) << 4 | d[o + 2] >> 4);
    }
    G.n = G.x.length; return G;
  }
  function printDots(g, G, p, c, colour, cell) {
    const A = G[0], B = G[1] || G[0], buckets = new Map(), lerp = (a, b) => a + (b - a) * p; if (!colour) { g.fillStyle = c.ink; g.beginPath(); }
    for (let i = 0; i < A.n; i++) {
      const a = lerp(A.a[i], B.a[i]); if (a < .15) continue; const l = lerp(A.l[i], B.l[i]);
      let cov = colour ? .3 + .7 * (c.dark ? Math.pow(l, .75) : Math.pow(1 - l, .6)) : c.dark ? .04 + .96 * Math.pow(l, 1.5) : .1 + .9 * Math.pow(1 - l, .8);
      const r = cell * .53 * Math.sqrt(cov * a);
      if (colour) { const k = p < .5 ? A.col[i] : B.col[i]; let q = buckets.get(k); if (!q) buckets.set(k, q = []); q.push(A.x[i], A.y[i], r); }
      else { g.moveTo(A.x[i] + r, A.y[i]); g.arc(A.x[i], A.y[i], r, 0, 6.2832); }
    }
    if (!colour) { g.fill(); return; }
    buckets.forEach((q, k) => { g.fillStyle = "rgb(" + (((k >> 8) & 15) * 16 + 8) + "," + (((k >> 4) & 15) * 16 + 8) + "," + ((k & 15) * 16 + 8) + ")"; g.beginPath();
      for (let i = 0; i < q.length; i += 3) { g.moveTo(q[i] + q[i + 2], q[i + 1]); g.arc(q[i], q[i + 1], q[i + 2], 0, 6.2832); } g.fill(); });
  }

  // the beak: two photographs of the real duck. A press opens it for a moment; held, it stays open
  function beakInit() {
    const btn = $("xd-beak"); if (!btn) return;
    let t0 = 0, rel = 0, used = false;
    const set = on => { btn.classList.toggle("open", on); btn.setAttribute("aria-pressed", on ? "true" : "false"); };
    const down = () => { clearTimeout(rel); t0 = performance.now(); set(true); }, up = () => { clearTimeout(rel); rel = setTimeout(set, Math.max(0, 600 - (performance.now() - t0)), false); };
    btn.addEventListener("pointerdown", e => { if (e.button) return; used = true; down(); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(n => btn.addEventListener(n, () => btn.classList.contains("open") && up()));
    btn.addEventListener("contextmenu", e => e.preventDefault());
    btn.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); used = true; if (!e.repeat) down(); } });
    btn.addEventListener("keyup", e => { if (e.key === " " || e.key === "Enter") up(); });
    btn.addEventListener("click", e => { if (e.detail === 0) { down(); up(); } });   // a screen reader's click
    // quack, quack: once, when it is first seen
    if (!still.matches) new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); [700, 1250].forEach(t => setTimeout(() => { if (!used) { set(true); setTimeout(() => used || set(false), 300); } }, t)); } }, { threshold: .6 }).observe(btn);
  }

  // ================= go =================
  buildPi(); beakInit();
  duckP.then(duck => {
    if (duck) { art.classList.add("xd-model"); buildLab(duck); buildZero(duck); buildLegs(duck); }
    shellP.then(S => buildHead(duck, S));
    buildWalk(duck); buildLadder(duck);
    document.documentElement.dataset.xdReady = "1";
  });
})();
