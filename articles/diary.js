// The Diary: the plugin's hand and timings ported to the page. Layout, wrapping, joining, simplifying, the pen-travel clock and the
// spoken date are ports of plugin/src/hand/layout.ts, stage.ts and prompt.ts; every constant comes from media/stories/diary/diary.json.
(function (root) {
  "use strict";
  let atlas = null;
  const SUB = { "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u00a0": " ", "\t": " " };
  const normalize = text => { let out = ""; for (const ch of text) { const s = SUB[ch] !== undefined ? SUB[ch] : ch; if (s === " " || s === "\n" || atlas.glyphs[s]) out += s; } return out; };
  const measure = (text, px) => { let w = 0; for (const ch of text) w += ch === " " ? atlas.space : (atlas.glyphs[ch] ? atlas.glyphs[ch].a : 0); return w * px / atlas.px; };
  function wrap(text, px, maxW) {
    const lines = [];
    for (const para of normalize(text).split("\n")) {
      let cur = "";
      for (const word of para.split(" ").filter(Boolean)) {
        const cand = cur ? cur + " " + word : word;
        if (!cur || measure(cand, px) <= maxW) cur = cand; else { lines.push(cur); cur = word; }
      }
      if (cur) lines.push(cur);
    }
    return lines;
  }
  const lineHeight = px => (atlas.ascent - atlas.descent + atlas.lineGap) * px / atlas.px;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function joinOrPush(out, line, tol) { // strokes of one word that meet end to start become one pen line
    for (let i = out.length - 1; i >= 0; i--) {
      const s = out[i], e = s[s.length - 1];
      if (dist(e, line[0]) <= tol) { s.push(...line.slice(1)); return; }
      if (dist(e, line[line.length - 1]) <= tol) { s.push(...line.slice(0, -1).reverse()); return; }
      if (dist(s[0], line[line.length - 1]) <= tol) { s.unshift(...line.slice(0, -1)); return; }
    }
    out.push(line);
  }
  function inkWords(text, x, baseline, px) {
    const k = px / atlas.px, words = []; let out = [], caret = 0;
    for (const ch of text) {
      if (ch === " ") { caret += atlas.space; if (out.length) { words.push(out); out = []; } continue; }
      const g = atlas.glyphs[ch]; if (!g) continue;
      for (const flat of g.s) {
        const line = [];
        for (let i = 0; i + 1 < flat.length; i += 2) line.push({ x: x + (caret + flat[i]) * k, y: baseline + flat[i + 1] * k });
        if (line.length >= 2) joinOrPush(out, line, Math.max(2.5, 3 * k));
      }
      caret += g.a;
    }
    if (out.length) words.push(out);
    return words;
  }
  function layout(text, box, px) {
    const lh = lineHeight(px), ascent = atlas.ascent * px / atlas.px, lines = wrap(text, px, box.width);
    const words = lines.map((t, i) => inkWords(t, box.left, box.top + ascent + i * lh, px));
    return { lines: words.map(w => w.flat()), words: words.flat(), bottom: box.top + lines.length * lh, px };
  }
  function simplify(pts, eps = 0.8) { // Douglas-Peucker, as simplifyLine
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    let worst = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], d = len < 1e-6 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
      if (d > worst) { worst = d; at = i; }
    }
    if (worst <= eps) return [a, b];
    return [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)];
  }
  // stage.ts segments(): each point stamped with the pen travel at which it is drawn, a pen lift costs 1
  function prep(strokes) {
    const st = strokes.map(s => simplify(s)); let at = 0;
    const ts = st.map(s => { const a = [at]; for (let i = 1; i < s.length; i++) { at += dist(s[i - 1], s[i]); a.push(at); } at += 1; return a; });
    return { st, ts, total: at, segs: st.reduce((n, s) => n + Math.max(0, s.length - 1), 0) };
  }
  function fit(text, size, top, scale, M) { // diary.ts fit()
    const left = size.width * M, width = size.width - 2 * left, minTop = size.height * 0.05, maxBottom = size.height * 0.95;
    let px = scale * size.width;
    for (let i = 0; i < 6; i++) {
      const probe = layout(text, { left, top: 0, width }, px);
      if (probe.bottom <= maxBottom - minTop) return layout(text, { left, top: Math.max(minTop, Math.min(top, maxBottom - probe.bottom)), width }, px);
      px *= 0.85;
    }
    return layout(text, { left, top: minTop, width }, px);
  }
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function spokenDate(ms) { // prompt.ts spokenDate
    const d = new Date(ms), day = d.getDate(), h = d.getHours();
    const suffix = day >= 11 && day <= 13 ? "th" : ["th", "st", "nd", "rd"][day % 10] || "th";
    const tod = h <= 4 ? "in the small hours" : h <= 11 ? "in the morning" : h <= 17 ? "in the afternoon" : h <= 21 ? "in the evening" : "late at night";
    return `the ${day}${suffix} of ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${tod}`;
  }
  const decimate = stroke => { const out = []; let lx = NaN, ly = NaN; stroke.forEach((p, i) => { const x = Math.round(p.x), y = Math.round(p.y); if (isNaN(lx) || (x - lx) ** 2 + (y - ly) ** 2 >= 9 || i === stroke.length - 1) { out.push({ x, y }); lx = x; ly = y; } }); return out; };
  const D = { setAtlas: a => { atlas = a; }, normalize, measure, wrap, lineHeight, inkWords, layout, simplify, prep, fit, spokenDate, decimate };
  if (typeof module === "object" && module.exports) { module.exports = D; return; }
  root.DIARY = D;
  if (!root.document) return;

  // ================= the page =================
  const art = document.querySelector(".art-diary"), head = document.querySelector(".art-diary .cv");
  if (!art || !head) return;
  const $ = id => document.getElementById(id);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const css = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const colours = el => ({ ink: css(el, "--ink"), ink2: css(el, "--ink-2"), bg: css(el, "--bg"), spot: css(el, "--spot"), spotLight: css(el, "--spot-light"), line: css(el, "--line-2"), mono: css(el, "--mono") || "monospace", display: css(el, "--display") || "sans-serif" });
  const PEN = "#26221f"; // ink on the printed pages, which are light in both papers
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (() => { let s = 20261012; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();

  // ---------- stages: one canvas each, redrawn on resize and theme change; ticked only while on screen and active ----------
  const stages = []; let raf = 0, last = 0;
  function loop(now) {
    raf = 0; const dt = clamp((now - last) / 1000 || 0, 0, .1); // never negative: the first frame can be stamped before kick(), and a count below 0 means "not counting"
    last = now; let any = false;
    for (const s of stages) if (s.vis && s.active) { if (s.tick) s.tick(dt); s.render(); any = true; }
    if (any) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  function stage(cv, o) {
    const s = Object.assign({ cv, g: cv.getContext("2d"), w: 0, h: 0, vis: false, dpr: 1, active: false }, o);
    s.render = () => { if (!s.w || !s.draw) return; s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); s.g.clearRect(0, 0, s.w, s.h); s.draw(s.g, s.w, s.h, s.c); };
    s.fit = () => {
      if (s.layout) s.layout(cv.parentElement.clientWidth);
      const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
      s.dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r.width * s.dpr); cv.height = Math.round(r.height * s.dpr);
      s.w = r.width; s.h = r.height; s.c = colours(cv); if (s.onfit) s.onfit(); s.render();
    };
    s.go = () => { s.active = true; kick(); };
    new ResizeObserver(s.fit).observe(cv);
    new IntersectionObserver(e => { s.vis = e[0].isIntersecting; if (s.vis) { if (s.onvis) s.onvis(); s.render(); kick(); } }, { rootMargin: "120px" }).observe(cv);
    stages.push(s); return s;
  }
  document.addEventListener("themechange", () => requestAnimationFrame(() => stages.forEach(s => { if (s.w) { s.c = colours(s.cv); s.render(); } })));

  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const soft = st => { let p = st; for (let n = 0; n < 3; n++) { if (p.length < 3) return p; const q = [p[0]]; for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1]; q.push({ x: a.x * .75 + b.x * .25, y: a.y * .75 + b.y * .25 }, { x: a.x * .25 + b.x * .75, y: a.y * .25 + b.y * .75 }); } q.push(p[p.length - 1]); p = q; } return p; }; // corners cut three times: the traced letters are polygons, and it shows at poster size
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // pressure: every pen line gets its own width along its length, and every reply its own weight, so no two replies are drawn alike
  function press(P, seed) {
    const r = mulberry(seed), amp = .95 + .2 * r();
    P.wd = P.st.map((s, i) => {
      const t = P.ts[i], t0 = t[0], len = Math.max(1, t[t.length - 1] - t0), f1 = 6.283 / (110 + 260 * r()), f2 = 6.283 / (40 + 90 * r()), p1 = r() * 6.283, p2 = r() * 6.283, lvl = .94 + .12 * r();
      if (len < 40) return t.map(() => 1.25); // a full stop or the dot of an i keeps its weight
      return t.map(x => { const u = (x - t0) / len, edge = .6 + .4 * Math.min(1, u / .12, (1 - u) / .22), n = .5 + .5 * (.65 * Math.sin(x * f1 + p1) + .35 * Math.sin(x * f2 + p2)); return amp * lvl * (.7 + .4 * n) * edge; });
    });
    return P;
  }
  const WB = 7; // widths are grouped in seven weights, so a whole reply is seven stroke calls
  function strokeVar(g, P, pen, k, w, color, alpha) {
    const paths = Array.from({ length: WB }, () => []);
    for (let i = 0; i < P.st.length; i++) {
      const s = P.st[i], t = P.ts[i], wd = P.wd[i]; if (t[0] >= pen) break;
      for (let j = 1; j < s.length; j++) {
        if (t[j - 1] >= pen) break;
        let bx = s[j].x, by = s[j].y;
        if (t[j] > pen) { const f = (pen - t[j - 1]) / (t[j] - t[j - 1]); bx = s[j - 1].x + (s[j].x - s[j - 1].x) * f; by = s[j - 1].y + (s[j].y - s[j - 1].y) * f; }
        const m = clamp((wd[j - 1] + wd[j]) / 2, .3, 1.5);
        paths[Math.round((m - .3) / 1.2 * (WB - 1))].push(s[j - 1].x * k, s[j - 1].y * k, bx * k, by * k);
      }
    }
    g.save(); g.strokeStyle = color; g.globalAlpha = alpha === undefined ? 1 : alpha; g.lineCap = "round";
    paths.forEach((p, b) => { if (!p.length) return; g.lineWidth = w * (.3 + 1.2 * b / (WB - 1)); g.beginPath(); for (let n = 0; n < p.length; n += 4) { g.moveTo(p[n], p[n + 1]); g.lineTo(p[n + 2], p[n + 3]); } g.stroke(); });
    g.restore();
  }
  const strokePrep = (g, P, pen, k, w, color, alpha) => { // draw a prepared set of pen lines up to a pen travel
    if (P.wd) return strokeVar(g, P, pen, k, w, color, alpha);
    g.save(); g.strokeStyle = color; g.globalAlpha = alpha === undefined ? 1 : alpha; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
    for (let i = 0; i < P.st.length; i++) {
      const s = P.st[i], t = P.ts[i]; if (t[0] >= pen) break;
      g.moveTo(s[0].x * k, s[0].y * k);
      for (let j = 1; j < s.length; j++) {
        if (t[j] <= pen) g.lineTo(s[j].x * k, s[j].y * k);
        else { const f = (pen - t[j - 1]) / (t[j] - t[j - 1]); g.lineTo((s[j - 1].x + (s[j].x - s[j - 1].x) * f) * k, (s[j - 1].y + (s[j].y - s[j - 1].y) * f) * k); break; }
      }
    }
    g.stroke(); g.restore();
  };
  const penAt = (P, pen) => { // where the nib is
    for (let i = P.st.length - 1; i >= 0; i--) { if (P.ts[i][0] > pen) continue; const s = P.st[i], t = P.ts[i]; for (let j = 1; j < s.length; j++) if (t[j] >= pen) { const f = (pen - t[j - 1]) / (t[j] - t[j - 1] || 1); return { x: s[j - 1].x + (s[j].x - s[j - 1].x) * f, y: s[j - 1].y + (s[j].y - s[j - 1].y) * f }; } return s[s.length - 1]; }
    return null;
  };
  const strokeRaw = (g, strokes, k, w, color, alpha) => { // the reader's own lines, smoothed through midpoints
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.globalAlpha = alpha === undefined ? 1 : alpha; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round";
    for (const s of strokes) {
      if (s.length === 1) { g.beginPath(); g.arc(s[0].x * k, s[0].y * k, w / 2, 0, 6.2832); g.fill(); continue; }
      g.beginPath(); g.moveTo(s[0].x * k, s[0].y * k);
      for (let i = 1; i < s.length - 1; i++) g.quadraticCurveTo(s[i].x * k, s[i].y * k, (s[i].x + s[i + 1].x) / 2 * k, (s[i].y + s[i + 1].y) / 2 * k);
      g.lineTo(s[s.length - 1].x * k, s[s.length - 1].y * k); g.stroke();
    }
    g.restore();
  };
  function glyphs(text, px, x0, base) { // each character's own pen lines, not joined: [{ ch, a, b, st }]
    const k = px / atlas.px, out = []; let caret = 0;
    for (const ch of text) {
      if (ch === " ") { caret += atlas.space; continue; }
      const g = atlas.glyphs[ch]; if (!g) continue;
      const st = g.s.map(flat => { const l = []; for (let i = 0; i + 1 < flat.length; i += 2) l.push({ x: x0 + (caret + flat[i]) * k, y: base + flat[i + 1] * k }); return l; }).filter(l => l.length >= 2).map(l => px > 120 ? soft(l) : l);
      out.push({ ch, a: x0 + caret * k, b: x0 + (caret + g.a) * k, st }); caret += g.a;
    }
    return out;
  }

  fetch(head.dataset.hand).then(r => r.json()).then(a => { atlas = a; return fetch(head.dataset.diary).then(r => r.json()); }).then(boot).catch(e => console.error("diary", e));

  function boot(data) {
    const K = data.constants, PAGE = K.page, SCALE = K.inkScale, HAND = K.handScale, M = K.margin;
    const fmt = (v, d = 1) => v.toFixed(d);
    const lingerMs = n => clamp(n * K.lingerPerChar, K.lingerMin, K.lingerMax);
    const memory = [];   // pages remembered in this tab only
    const bus = { onRemember: null };
    let order = [], oi = 0, lastReply = -1;
    const nextReply = () => { // the made-up replies in a shuffled order, never the same one twice in a row
      if (oi >= order.length) { order = data.replies.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } if (order[0] === lastReply) order.push(order.shift()); oi = 0; }
      lastReply = order[oi++]; return data.replies[lastReply];
    };
    const newSeed = () => (rnd() * 4294967295) >>> 0;
    // the ink as the poster's dots: they let go one by one and fall towards the lower right, where the poster's own dots lie
    function makeDots(strokes, k, w, h, step, corner) {
      const out = []; let end = 0;
      for (const st of strokes) for (let i = 0; i < st.length; i++) {
        const a = st[i], b = st[i + 1] || a, n = Math.max(1, Math.ceil(dist(a, b) * k / step));
        for (let j = 0; j < n; j++) {
          const f = j / n, fx = (a.x + (b.x - a.x) * f) * k / w, fy = (a.y + (b.y - a.y) * f) * k / h;
          const d = { x: fx, y: fy, d: K.fadeDots.spread / 1000 * (.04 + .96 * (.5 * rnd() + .5 * (1 - fy))), fl: K.fadeDots.flight / 1000 * (.75 + .5 * rnd()), tx: 1 - corner.x * Math.pow(rnd(), 1.7), ty: 1 - corner.y * Math.pow(rnd(), 1.7), r: 1.5 + 1.7 * rnd(), ph: rnd() * 6.283 };
          if (d.d + d.fl > end) end = d.d + d.fl; out.push(d);
        }
      }
      out.end = end; return out;
    }
    function drawDots(g, D, T, w, h, color, r0) {
      g.fillStyle = color; g.beginPath(); const late = [];
      for (const d of D) {
        const u = (T - d.d) / d.fl; if (u >= 1) continue;
        let x, y, r;
        if (u < 0) { x = d.x * w; y = d.y * h; r = r0; }
        else {
          const ex = 1 - Math.pow(1 - u, 1.6), ey = Math.pow(u, 1.9);
          x = (d.x + (d.tx - d.x) * ex) * w + Math.sin(u * 9 + d.ph) * 7 * (1 - u); y = (d.y + (d.ty - d.y) * ey) * h; r = r0 + (d.r - r0) * Math.min(1, u * 3);
          if (u > .82) { late.push(x, y, r, 1 - (u - .82) / .18); continue; }
        }
        g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.2832);
      }
      g.fill();
      for (let i = 0; i < late.length; i += 4) { g.globalAlpha = late[i + 3]; g.beginPath(); g.arc(late[i], late[i + 1], late[i + 2], 0, 6.2832); g.fill(); }
      g.globalAlpha = 1;
    }

    // =========================== the notebook ===========================
    (function notebook() {
      const cv = $("dr-pad"), status = $("dr-status"), sr = $("dr-reply"), bHand = $("dr-hand"), bClear = $("dr-clear"), bType = $("dr-typebtn"), form = $("dr-type"), inp = $("dr-text"), sec = $("dr-live");
      const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
      let finger = fine; sec.dataset.draw = finger ? "on" : "off";
      // on a touch screen a swipe scrolls until the page has been tapped once; then it takes the finger until the page leaves the screen
      const arm = on => { if (fine || finger === on) return; finger = on; sec.dataset.draw = on ? "on" : "off"; };
      new IntersectionObserver(e => { if (!e[0].isIntersecting) arm(false); }).observe(cv);
      const s = stage(cv, {});
      const CUE = K.lift.cue / 1000, IDLE = K.lift.hand / 1000; // seconds after the lift: the ink starts to pale, the page is handed over
      let ink = [], kept = [], cur = null, dots = [], phase = "idle", t = 0, ask = 0, reply = null, replyText = "", linger = 0, down = null, idle = -1, hello = null, typed = "", said = "", disEnd = 0;
      const k = () => s.w / PAGE, Hp = () => s.h / k(), corner = () => ({ x: s.w / s.h > 1.1 ? .4 : .52, y: .42 });
      const say = m => { if (status.textContent !== m) status.textContent = m; };
      const announce = m => { if (said !== m) { said = m; sr.textContent = m; } };  // the only words a screen reader hears: writing, the reply, empty
      const busy = () => phase !== "idle";
      const setPhase = p => { phase = p; t = 0; bHand.textContent = p === "linger" ? "Back to the page" : "Hand over now"; bHand.setAttribute("aria-disabled", String(!(p === "idle" || p === "linger"))); bClear.setAttribute("aria-disabled", String(busy())); if (p !== "idle") s.go(); };
      const bbox = () => { let top = Infinity; for (const st of ink) for (const p of st) top = Math.min(top, p.y); return top; };
      function handOver() {
        if (busy() || !ink.length) return;
        const top = bbox(), text = nextReply();
        idle = -1; kept = ink; reply = fit(text, { width: PAGE, height: Hp() }, Number.isFinite(top) ? top : Hp() * .08, HAND, M); replyText = text;
        reply.P = press(prep(reply.words.flat()), newSeed()); dots = makeDots(ink, k(), s.w, s.h, 2, corner());
        ask = K.askMs[0] / 1000; // the quick end of the 2.5 to 4.5 seconds measured for Claude
        setPhase("dissolve"); say(still.matches ? "the ink fades" : "the ink falls apart");
      }
      function finishWriting() {
        memory.unshift({ id: Date.now(), strokes: kept.map(decimate), reply: replyText, said: typed, H: Hp() });
        typed = ""; if (bus.onRemember) bus.onRemember();
        ink = []; kept = []; reply.pen = reply.P.total; linger = lingerMs(replyText.length) / 1000;
        setPhase("linger");
      }
      s.tick = dt => {
        t += dt;
        if (hello) { if (!hello.dots) hello.pen = Math.min(hello.P.total, hello.pen + dt * K.quill * .6); else { hello.t += dt; if (hello.t > hello.dots.end) hello = null; } }
        if (phase === "idle" && idle >= 0 && !down) { idle += dt; if (idle >= IDLE) handOver(); }
        if (phase === "dissolve" && t >= dots.end) { disEnd = dots.end; setPhase("wait"); ink = []; dots = []; say("waiting for a reply"); }
        else if (phase === "wait" && t >= Math.max(0, ask - disEnd)) { reply.pen = 0; setPhase("quill"); say("the diary is writing"); announce("The reply, made up for this page: " + replyText); if (still.matches) reply.pen = reply.P.total; }
        else if (phase === "quill") { reply.pen = Math.min(reply.P.total, reply.pen + dt * K.quill); if (reply.pen >= reply.P.total) { finishWriting(); say(`the reply stays ${fmt(linger, 0)} seconds, touch the page to go on`); } }
        else if (phase === "linger" && t >= linger) { setPhase("fade"); say("the reply fades"); }
        else if (phase === "fade" && t >= K.fadeReply / 1000) { setPhase("idle"); reply = null; sec.classList.remove("writing"); say("empty"); announce("The page is empty."); }
        const helloBusy = hello && (hello.dots || hello.pen < hello.P.total);
        s.active = !!(down || busy() || (idle >= 0) || helloBusy);
      };
      s.draw = (g, w, h, c) => {
        const kk = w / PAGE, lw = Math.max(2, 5.6 * kk);
        if (hello) { if (hello.dots) drawDots(g, hello.dots, hello.t, w, h, PEN, 1.5); else strokePrep(g, hello.P, hello.pen, kk, Math.max(2.4, hello.px * kk * .05), PEN, 1); }
        if (phase === "idle") strokeRaw(g, ink, kk, lw, PEN, idle > CUE ? 1 - .5 * clamp((idle - CUE) / (IDLE - CUE), 0, 1) : 1); // the ink pales before it goes
        else if (phase === "dissolve") { if (still.matches) strokeRaw(g, ink, kk, lw, PEN, 1 - Math.floor(t / (K.fadeInk / 1000 / K.fadeInkSteps)) / K.fadeInkSteps); else drawDots(g, dots, t, w, h, PEN, lw / 2); }
        if ((phase === "quill" || phase === "linger" || phase === "fade") && reply) {
          const al = phase === "fade" ? 1 - Math.floor(t / (K.fadeReply / 1000 / K.fadeReplySteps)) / K.fadeReplySteps : 1;
          strokePrep(g, reply.P, reply.pen, kk, Math.max(1.9, reply.px * kk * .06), PEN, al);
          if (phase === "quill") { const p = penAt(reply.P, reply.pen); if (p) { g.fillStyle = c.spotLight; g.beginPath(); g.arc(p.x * kk, p.y * kk, 4, 0, 6.2832); g.fill(); } }
        }
        if (down && phase === "idle") { // the tablet's rule: a ring that fills while the pen rests 1.2 seconds, inside the radius the pen has to stay in
          const r = Math.max(K.holdRadius * kk, 6), f = clamp((performance.now() - down.t0) / K.holdMs, 0, 1);
          if (f > .08) {
            g.save(); g.lineWidth = 2; g.strokeStyle = c.spotLight; g.globalAlpha = .55; g.beginPath(); g.arc(down.x, down.y, r, 0, 6.2832); g.stroke(); g.globalAlpha = 1; g.lineWidth = 3.5;
            g.beginPath(); g.arc(down.x, down.y, r + 5, -1.5708, -1.5708 + 6.2832 * f); g.stroke(); g.restore();
          }
        }
      };
      // the page speaks first, once, when half of it is on screen; the first touch makes the line fall apart under the reader's stroke
      const bye = () => { if (!hello || hello.dots) return; if (still.matches) { hello = null; return; } hello.t = 0; hello.dots = makeDots(hello.P.st, k(), s.w, s.h, 2, corner()); s.go(); };
      const first = new IntersectionObserver(e => {
        if (!e[0].isIntersecting || !s.w) return; first.disconnect(); if (ink.length || busy()) return;
        const L = fit(fine ? "Write to me here, then lift your pen." : "Touch the page, then write to me.", { width: PAGE, height: Hp() }, Hp() * .1, HAND * (fine ? 1.25 : 1.1), M);
        hello = { P: prep(L.words.flat()), pen: 0, t: 0, px: L.px }; if (still.matches) hello.pen = hello.P.total; s.go();
      }, { threshold: .5 });
      first.observe(cv);
      const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cv.addEventListener("pointerdown", e => {
        if (e.button > 0) return;
        if (phase === "linger") { setPhase("fade"); say("the reply fades"); return; }
        if (phase === "dissolve" && t < .8) { dots = []; setPhase("idle"); oi = Math.max(0, oi - 1); } // a late dot on an i calls the ink back
        if (busy()) return;
        idle = -1;
        if (e.pointerType !== "touch" || finger) { sec.classList.add("writing"); bye(); say("writing"); announce("Writing."); }
        cv.setPointerCapture(e.pointerId); const p = pos(e);
        down = { x: p.x, y: p.y, t0: e.timeStamp, id: e.pointerId }; cur = [{ x: p.x / k(), y: p.y / k() }]; ink.push(cur);
        s.go(); e.preventDefault();
      });
      cv.addEventListener("pointermove", e => {
        if (!down || e.pointerId !== down.id) return;
        for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).concat(e)) {
          const p = pos(ev), l = cur[cur.length - 1];
          if (Math.hypot(p.x / k() - l.x, p.y / k() - l.y) * k() < 1) continue;
          cur.push({ x: p.x / k(), y: p.y / k() });
          if (Math.hypot(p.x - down.x, p.y - down.y) > Math.max(K.holdRadius * k(), 6)) { down.x = p.x; down.y = p.y; down.t0 = ev.timeStamp; }
        }
      });
      const lift = (e, cancel) => {
        if (!down || e.pointerId !== down.id) return;
        const rest = e.timeStamp - down.t0, tap = e.pointerType === "touch" && !finger; down = null;
        if (tap && !cancel && cur.length > 3) { arm(true); sec.classList.add("writing"); bye(); } // the first stroke ran sideways, so it was writing: keep it
        else if (tap) { // a finger that is only scrolling leaves no mark; a tap wakes the page
          ink.splice(ink.indexOf(cur), 1); cur = null;
          if (!cancel) { arm(true); sec.classList.add("writing"); bye(); say("write with your finger"); announce("Writing."); }
          if (!ink.length) idle = -1; s.render(); return;
        }
        if (cur && cancel) ink.splice(ink.indexOf(cur), 1);
        else if (cur && cur.length === 1) cur.push({ x: cur[0].x + .01, y: cur[0].y });
        cur = null;
        if (!cancel && rest >= K.holdMs) handOver();
        else if (!ink.length) { idle = -1; say("empty"); announce("The page is empty."); }
        else { idle = 0; s.go(); say("write on, or wait a moment"); }
        s.render();
      };
      cv.addEventListener("pointerup", e => lift(e, false)); cv.addEventListener("pointercancel", e => lift(e, true));
      cv.addEventListener("lostpointercapture", e => lift(e, true));
      bHand.addEventListener("click", () => { if (phase === "linger") { setPhase("fade"); say("the reply fades"); } else handOver(); });
      bClear.addEventListener("click", () => { if (busy()) return; ink = []; idle = -1; typed = ""; sec.classList.remove("writing"); s.render(); say("empty"); announce("The page is empty."); });
      bType.addEventListener("click", () => { const open = form.hidden; form.hidden = !open; bType.setAttribute("aria-expanded", String(open)); if (open) inp.focus(); });
      form.addEventListener("submit", e => {
        e.preventDefault(); if (busy()) return;
        const text = normalize(inp.value.trim()); if (!text) return;
        const size = { width: PAGE, height: Hp() }, top = ink.length ? Math.min(size.height * .8, Math.max(...ink.flat().map(p => p.y)) + 80) : size.height * .08;
        const L = fit(text, size, top, HAND * .8, M); L.words.flat().forEach(st => ink.push(st)); typed = text; inp.value = "";
        sec.classList.add("writing"); bye(); idle = 0; say("write on, or wait a moment"); announce("Writing."); s.go();
      });
      addEventListener("keydown", e => { if (e.key === "Escape" && phase === "linger") { setPhase("fade"); say("the reply fades"); } });
    })();

    // =========================== where the words go ===========================
    (function flood() {
      const cv = $("dr-flood"); if (!cv) return;
      let G = null, q = 0;
      const text = () => cv.parentElement.clientWidth < 700 ? data.line.phone : data.line.desktop;
      const pxOf = w => w < 700 ? 190 : clamp(w * .26, 250, 520);
      // the figure is only the spacer that keeps room for the line; the canvas covers the whole sheet, so the bar can run its full height
      const s = stage(cv, { layout(w) { const px = pxOf(w); cv.parentElement.style.height = Math.round(w < 700 ? clamp(measure(text(), px) * .92, 620, 900) : px * 1.2) + "px"; } });
      s.onfit = () => {
        const w = s.w, h = s.h, tall = w < 700, fr = cv.parentElement.getBoundingClientRect(), cr = cv.getBoundingClientRect(), zt = fr.top - cr.top, zh = fr.height;
        const U = tall ? zh : w, V = tall ? w : zh, px = pxOf(w), base = tall ? V * .84 : zh - px * .2, lw = px * .05;
        const map = tall ? (u, v) => [v, zt + zh - u] : (u, v) => [u, zt + v];
        const r = mulberry(4242), Wt = measure(text(), px), u0 = (U - Wt) / 2, gl = glyphs(text(), px, u0, base);
        // the bar stands on the joint of two letters near 44% of the line: in front of the left one, behind the right one
        let j = 0, best = 1e9; for (let i = 0; i + 1 < gl.length; i++) { const d = Math.abs(gl[i].b - U * .44); if (d < best) { best = d; j = i; } }
        const bu = gl[j].b, bw = px * .16;
        // samples along every pen line; each keeps its own random numbers so the picture is the same every time
        const pts = [], strokes = [];
        gl.forEach((G0, gi) => G0.st.forEach(st => {
          const run = []; strokes.push({ gi, run });
          for (let i = 0; i + 1 < st.length; i++) {
            const a = st[i], b = st[i + 1], n = Math.max(1, Math.ceil(dist(a, b) / 4));
            for (let m = 0; m < n; m++) { const f = m / n, P = { u: a.x + (b.x - a.x) * f, v: a.y + (b.y - a.y) * f, gi, r1: r(), r2: r(), r3: r(), r4: r() }; pts.push(P); run.push(P); }
          }
          const e = st[st.length - 1], P = { u: e.x, v: e.y, gi, r1: r(), r2: r(), r3: r(), r4: r() }; pts.push(P); run.push(P);
        }));
        const word2 = text().lastIndexOf("t"), u1 = gl[[...text().slice(0, word2)].filter(ch => ch !== " ").length].a, edge = u0 + Wt, pd = P => .85 * smooth(u1, edge, P.u); // only the last word breaks up; the words before it stay whole
        // the answer, written with the same hand on the right
        const ypx = px * .8, Wy = measure(data.line.yes, ypx), yu0 = Math.max(u1, U - Wy - U * .06), yg = glyphs(data.line.yes, ypx, yu0, base);
        const yst = yg.flatMap(x => x.st), ys = [];
        const YP = prep(yst.map(st => st.map(p => { const [x, y] = map(p.x, p.y); return { x, y }; })));
        yst.forEach(st => { for (let i = 0; i + 1 < st.length; i++) { const n = Math.max(1, Math.ceil(dist(st[i], st[i + 1]) / 5)); for (let m = 0; m < n; m++) ys.push(map(st[i].x + (st[i + 1].x - st[i].x) * m / n, st[i].y + (st[i + 1].y - st[i].y) * m / n)); } });
        const dotsP = pts.filter(P => P.r1 < pd(P));
        dotsP.forEach(P => { const p = pd(P); P.du = p * P.r2 * px * .35 * (.6 + P.r3); P.dv = (P.r3 - .3) * px * .22 * p + p * p * px * .12 * P.r4; P.rad = 2 + 4.2 * P.r2 * (.45 + .55 * p); P.tg = ys[Math.floor(P.r4 * ys.length) % ys.length]; P.dl = P.r3 * .35; });
        G = { tall, U, px, lw, bu, bw, j, strokes, pd, YP, dotsP, map, base, zt, zh };
      };
      s.draw = (g, w, h, c) => {
        if (!G) return;
        const { tall, U, px, lw, bu, bw, j, strokes, pd, YP, dotsP, map, base, zt, zh } = G;
        const barCol = /^#?(f|e|d)/i.test(c.ink.replace("#", "")) ? "#231F1C" : "#F2F2EE"; // opposite of the ink: soot on the light flood, cream on the dark one
        g.lineCap = "round"; g.lineJoin = "round";
        const ink = (list, fa) => { // the unbroken stretches of ink: neighbouring samples that did not turn into dots; whole stretches stay, the rest fades as the dots leave
          g.strokeStyle = c.ink; g.lineWidth = lw; const A = [], B = [];
          for (const S of list) {
            let prev = null;
            for (const P of S.run) {
              if (P.r1 < pd(P)) { prev = null; continue; }
              const [x, y] = map(P.u, P.v);
              if (prev) (pd(prev.P) === 0 && pd(P) === 0 ? A : B).push(prev.x, prev.y, x, y); else (pd(P) === 0 ? A : B).push(x, y, x + .01, y);
              prev = { P, x, y };
            }
          }
          [[A, 1], [B, fa]].forEach(([arr, al]) => { if (!arr.length) return; g.globalAlpha = al; g.beginPath(); for (let n = 0; n < arr.length; n += 4) { g.moveTo(arr[n], arr[n + 1]); g.lineTo(arr[n + 2], arr[n + 3]); } g.stroke(); });
          g.globalAlpha = 1;
        };
        const fragA = 1 - smooth(0, .5, q);
        ink(strokes.filter(S => S.gi <= j), fragA);
        g.fillStyle = barCol; if (tall) g.fillRect(0, zt + zh - bu - bw / 2, w, bw); else g.fillRect(bu - bw / 2, 0, bw, h); // the bar, the full height of the sheet
        ink(strokes.filter(S => S.gi > j), fragA);
        g.fillStyle = c.ink; // the dots: where they broke, then, on scroll, on their way to the answer
        for (const P of dotsP) {
          const home = map(P.u + P.du, P.v + P.dv), e = smooth(P.dl, 1, q), a = 1 - smooth(.88, 1, e);
          if (a <= .01) continue;
          const x = home[0] + (P.tg[0] - home[0]) * e + Math.sin(e * 3.1416) * (P.r2 - .5) * 90, y = home[1] + (P.tg[1] - home[1]) * e + Math.sin(e * 3.1416) * (P.r4 - .5) * 90;
          g.globalAlpha = a; g.beginPath(); g.arc(x, y, P.rad * (1 - .35 * e), 0, 6.2832); g.fill();
        }
        g.globalAlpha = 1;
        if (q > .02) strokePrep(g, YP, smooth(.2, 1, q) * YP.total, 1, lw, c.ink, 1); // Yes., drawn on as the dots arrive
        g.font = `14px ${c.mono}`; g.fillStyle = c.ink; g.textBaseline = "middle"; // three labels, on empty green above the letters
        const ly = zt + base - px * 1.02, lab = (txt, u, align) => { if (tall) { g.textAlign = "left"; g.fillText(txt, 12, zt + zh - u); } else { g.textAlign = align; g.fillText(txt, u, ly); } };
        lab("[tablet]", tall ? U * .22 : U * .14, "left"); lab("[Wi-Fi]", bu + bw / 2 + 12, "left"); lab("[my computer]", tall ? U * .74 : U * .86, tall ? "left" : "center");
      };
      const onScroll = () => { if (!s.vis || still.matches) return; const r = cv.parentElement.getBoundingClientRect(), f = (r.top + r.height / 2) / innerHeight, tall = r.width < 700, nq = 1 - smooth(tall ? .46 : .3, tall ? .66 : .52, f); if (Math.abs(nq - q) > .002) { q = nq; s.render(); } };
      s.onvis = onScroll; if (!still.matches) { addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll); }
    })();

    // =========================== the same reply, two ways ===========================
    (function race() {
      const ca = $("dr-race-a"), cb = $("dr-race-b"), go = $("dr-race-go"), end = $("dr-race-end"), na = $("dr-na"), nb = $("dr-nb");
      const ASP = 2, Hpg = PAGE / ASP, L = fit(data.long, { width: PAGE, height: Hpg }, Hpg * .06, SCALE, M), lines = L.words.flat(), RP = press(prep(lines), 99);
      const per = K.insertMs[1] / 1000, N = lines.length, tA = N * per, tB = RP.total / K.quill, tMax = Math.max(tA, tB);
      let el = tMax; // it opens on the finished pages, and the button plays it again
      const mk = (cv, f) => { const s = stage(cv, {}); s.draw = (g, w) => f(g, w / PAGE); return s; };
      const bw = k => Math.max(1.5, L.px * k * .06);
      const sa = mk(ca, (g, k) => { const n = Math.min(N, Math.floor(el / per)); if (n) strokePrep(g, { st: RP.st.slice(0, n), ts: RP.ts.slice(0, n), wd: RP.wd.slice(0, n) }, 1e9, k, bw(k), PEN, 1); });
      const sb = mk(cb, (g, k) => strokePrep(g, RP, Math.min(RP.total, el * K.quill), k, bw(k), PEN, 1));
      const show = () => { na.textContent = Math.round(Math.min(el, tA)) + " s"; nb.textContent = Math.round(Math.min(el, tB)) + " s"; };
      sa.tick = dt => { el += dt; if (el >= tMax) { el = tMax; sa.active = sb.active = false; } show(); };
      go.addEventListener("click", () => { if (still.matches) { el = tMax; show(); sa.render(); sb.render(); return; } el = 0; sa.go(); sb.go(); show(); });
      end.addEventListener("click", () => { el = tMax; sa.active = sb.active = false; sa.render(); sb.render(); show(); });
      show();
    })();

    // =========================== the diary remembers ===========================
    (function remember() {
      const cw = $("dr-word"), cm = $("dr-mem-cv"), list = $("dr-catalog"), st = $("dr-mem-status"), blade = $("dr-blade2");
      const FADED = K.faded, WORD = "remember";
      // ---- the word, the blade across it
      let GW = null, pen = still.matches ? 1e9 : -1;
      const emOf = w => Math.min(w * .94 / (measure(WORD, atlas.px) / atlas.px), 420);
      const sw = stage(cw, { layout(w) { cw.style.height = Math.round(emOf(w) * 1.02) + "px"; } });
      sw.onfit = () => {
        const w = sw.w, h = sw.h, em = emOf(w), x0 = (w - measure(WORD, em)) / 2, base = h * .8;
        const gl = glyphs(WORD, em, x0, base), bl = blade.getBoundingClientRect(), cr = cw.getBoundingClientRect(), bx = bl.left - cr.left, bwid = bl.width;
        let j = 0; gl.forEach((g0, i) => { if (g0.a <= bx + bwid / 2) j = i; }); if (j === 0) j = -1; // on a phone the blade stands on the first letter, which then lies over it
        // the letter the blade crosses stays behind it, the next one lies over it
        const all = gl.flatMap(g0 => g0.st), P = press(prep(all), 5150), n1 = gl.slice(0, j + 1).reduce((n, g0) => n + g0.st.length, 0);
        GW = { em, P, bx, bwid, w1: { st: P.st.slice(0, n1), ts: P.ts.slice(0, n1), wd: P.wd.slice(0, n1) }, w2: { st: P.st.slice(n1), ts: P.ts.slice(n1), wd: P.wd.slice(n1) } };
      };
      sw.tick = dt => { pen += dt * GW.P.total / 1.7; if (pen >= GW.P.total) { pen = GW.P.total; sw.active = false; } };
      sw.draw = (g, w, h, c) => {
        if (!GW) return; const { em, P, bx, bwid, w1, w2 } = GW, lw = em * .034;
        if (pen >= 0) strokePrep(g, w1, pen, 1, lw, c.ink, 1);
        g.fillStyle = c.spot; g.fillRect(bx, 0, bwid, h);
        if (pen >= 0) strokePrep(g, w2, pen, 1, lw, c.ink, 1);
        if (pen >= 0 && pen < P.total) { const p = penAt(P, pen); if (p) { g.fillStyle = c.spotLight; g.beginPath(); g.arc(p.x, p.y, em * .02 + 3, 0, 6.2832); g.fill(); } }
      };
      sw.onvis = () => { if (pen < 0 && !still.matches) { pen = 0; sw.go(); } };
      // ---- the list and the page
      const sm = stage(cm, {}); let lay = null, T0 = 0, shown = null, sample = null, played = false;
      const cut = (txt, n) => { const w = txt.split(/\s+/).filter(Boolean); let out = ""; for (const x of w) { if ((out + " " + x).trim().length > n) return out + "..."; out = (out + " " + x).trim(); } return out; };
      const samplePage = () => { // a page made up for this one: the diary's own hand, a little shaken
        if (sample) return sample;
        const H = PAGE / 1.2, g0 = glyphs(data.sample.text, PAGE * .068, PAGE * .1, H * .22), rj = mulberry(31);
        const strokes = g0.flatMap(x => x.st).map(sx => sx.map(p => ({ x: p.x + (rj() - .5) * 2, y: p.y + (rj() - .5) * 2 })));
        return (sample = { id: Date.now() - 2 * 86400000, strokes, reply: data.sample.reply, said: "", H, made: true });
      };
      function render() {
        list.innerHTML = ""; const rows = memory.length ? memory.slice(0, 3) : [samplePage()];
        rows.forEach((m, i) => {
          const li = document.createElement("li"), b = document.createElement("button"); b.type = "button";
          b.innerHTML = `<span class="t"><span class="n">${i + 1}.</span> <span class="d"></span><span class="g"></span></span><span class="o">Show me</span>`;
          b.querySelector(".d").textContent = spokenDate(m.id);
          b.querySelector(".g").textContent = m.made ? "[made up for this page]" : m.said ? `(you wrote: ${cut(m.said, 44)})` : `(reply: ${cut(m.reply, 44)})`;
          b.addEventListener("click", () => conjure(m)); li.appendChild(b); list.appendChild(li);
        });
      }
      function conjure(m) { // the date first, then the writer's own hand, then the old reply: all in grey
        const k = cm.clientWidth / PAGE, H = cm.clientHeight / k, big = cm.clientWidth < 500 ? 1.5 : 1, px = HAND * PAGE * .55 * big, left = PAGE * M, width = PAGE - 2 * left, f = m.H > H ? H / m.H : 1;
        const dt = spokenDate(m.id).replace(/^the /, "The "), date = layout(dt, { left, top: H * .05, width }, px), DP = prep(date.words.flat());
        let bottom = date.bottom + lineHeight(px) * .5;
        const mine = m.strokes.map(s => s.map(p => ({ x: p.x * f, y: p.y * f }))); let ys = Infinity, yb = -Infinity; mine.forEach(s => s.forEach(p => { ys = Math.min(ys, p.y); yb = Math.max(yb, p.y); }));
        const dy = ys < bottom ? bottom - ys : 0, moved = mine.map(s => s.map(p => ({ x: p.x, y: p.y + dy }))), MP = prep(moved);
        bottom = yb + dy + lineHeight(px) * .4;
        const RL = fit(m.reply, { width: PAGE, height: H }, bottom, HAND * .6 * big, M), RP = prep(RL.words.flat());
        lay = { DP, MP, RP, a: DP.total / K.quill, b: MP.total / K.recall, c: RP.total / K.quill, px: RL.px }; T0 = 0; shown = m; st.textContent = "";
        if (still.matches) { T0 = lay.a + lay.b + lay.c; sm.render(); st.textContent = `The page of ${spokenDate(m.id)}, with its reply: ${m.reply}`; } else sm.go();
      }
      sm.tick = dt => { T0 += dt; if (T0 >= lay.a + lay.b + lay.c) { sm.active = false; st.textContent = `The page of ${spokenDate(shown.id)}, with its reply: ${shown.reply}`; } };
      sm.draw = (g, w) => {
        if (!lay) return; const k = w / PAGE, lw = Math.max(1.8, lay.px * k * .06);
        strokePrep(g, lay.DP, Math.min(T0, lay.a) * K.quill, k, lw, FADED, 1);
        if (T0 > lay.a) strokePrep(g, lay.MP, Math.min(T0 - lay.a, lay.b) * K.recall, k, Math.max(2, 5.6 * k * 1.3), FADED, 1); // the reader's own line, about 1.3 times as thick
        if (T0 > lay.a + lay.b) strokePrep(g, lay.RP, Math.min(T0 - lay.a - lay.b, lay.c) * K.quill, k, lw, FADED, 1);
      };
      sm.onvis = () => { if (!played) { played = true; if (!memory.length) conjure(samplePage()); } };
      bus.onRemember = render; render();
    })();

    // =========================== the line left unfinished ===========================
    (function ending() {
      const cv = $("dr-end"); if (!cv) return;
      let P = null, pen = still.matches ? 1e9 : -1, px = 40, began = false;
      const s = stage(cv, {});
      s.onfit = () => {
        const w = s.w, h = s.h, wide = w > 860, T = data.unfinished;
        px = wide ? w * .55 / measure(T, 1) : w * .86 / (measure(T, 1) / 2.1);
        const box = wide ? { left: w * .4, top: h * .2, width: w * .55 } : { left: w * .07, top: h * .2, width: w * .86 };
        P = prep(layout(T, box, px).words.flat().map(soft));
        if (still.matches) pen = P.total;
      };
      s.tick = dt => { pen += dt * 650; if (pen >= P.total) { pen = P.total; s.active = false; } };
      s.draw = (g, w, h, c) => {
        if (!P || pen < 0) return; strokePrep(g, P, pen, 1, Math.max(2.2, px * .06), PEN, 1);
        const p = penAt(P, pen); if (p) { g.fillStyle = c.spot; g.beginPath(); g.arc(p.x, p.y, Math.max(5, px * .09), 0, 6.2832); g.fill(); }
      };
      s.onvis = () => { if (!began && !still.matches) { began = true; pen = 0; s.go(); } };
    })();
  }
})(typeof window !== "undefined" ? window : globalThis);
