// claudesphere: the sphere of the public demo (1,266 synthetic prompts), its geometry ported from memory_sphere/template.html,
// the transcript reader ported from aggregate.py and the masking rules from redact.py with config.example.yaml.
(function (root) {
  "use strict";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ================= the transcript reader (aggregate.py read_session) =================
  const SKIP = ["<local-command", "<command-name>", "<task-notification", "[Request interrupted", "<system-reminder"];
  const FLAGS = {
    correction: /^(no\b|nope|not |don'?t|doesn'?t|didn'?t|it'?s not|isn'?t|wrong|still |again|why |stop|wait|hmm|but )|doesn'?t work|not working|broken|you (forgot|missed|didn)|i (said|asked|told)/i,
    praise: /\b(thanks|thank you|great|perfect|awesome|amazing|love it|nice|well done|cool|excellent|works now|it works)\b/i,
  };
  const glob = p => new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
  const textOf = c => typeof c === "string" ? c : Array.isArray(c) ? c.filter(x => x && x.type === "text").map(x => x.text || "").join(" ") : "";
  const isToolResult = c => Array.isArray(c) && c.some(x => x && x.type === "tool_result");
  // config: {projects: [{label, folders, keywords}], fallback}; rows: transcript objects. Returns prompts and, per row, what happened to it.
  function readSession(rows, cfg) {
    const folders = [], keywords = [];
    cfg.projects.forEach(p => { (p.folders || []).forEach(f => folders.push([glob(f), p.label])); (p.keywords || []).forEach(k => keywords.push([new RegExp(k, "i"), p.label])); });
    const folderOf = name => (folders.find(([rx]) => rx.test(name)) || [])[1];
    const kwOf = t => (keywords.find(([rx]) => rx.test(t)) || [])[1];
    const prompts = [], notes = [];
    let cur = null;
    rows.forEach((d, i) => {
      const msg = d.message || {};
      if (d.type === "user" && !d.isMeta && !d.isSidechain) {
        if (isToolResult(msg.content)) { notes.push({ kind: "skip", why: "tool result" }); return; }
        const t = textOf(msg.content).trim();
        if (!t || SKIP.some(s => t.startsWith(s)) || t.slice(0, 30).includes("Caveat:")) {
          if (t.startsWith("[Request interrupted") && prompts.length) { prompts[prompts.length - 1].intr = 1; notes.push({ kind: "flag", of: prompts.length - 1, why: "interrupt" }); }
          else notes.push({ kind: "skip", why: t.startsWith("<system-reminder") ? "system reminder" : "not a prompt" });
          return;
        }
        cur = { txt: t, words: t.split(/\s+/).filter(Boolean).length, tools: 0, folders: {}, intr: 0 };
        prompts.push(cur); notes.push({ kind: "prompt", n: prompts.length - 1 });
      } else if (d.type === "user") { notes.push({ kind: "skip", why: "sub-agent" }); }
      else if (d.type === "assistant" && !d.isSidechain) {
        let used = false;
        (Array.isArray(msg.content) ? msg.content : []).forEach(x => {
          if (x && x.type === "tool_use") {
            used = true;
            if (cur) {
              cur.tools++;
              const blob = JSON.stringify(x.input || {}), comps = new Set();
              (blob.match(/\/[\w.\-]+(?:\/[\w.\-]+)*/g) || []).forEach(p => p.split("/").forEach(c => c && comps.add(c)));
              comps.forEach(c => { const pid = folderOf(c); if (pid) cur.folders[pid] = (cur.folders[pid] || 0) + 1; });
            }
          }
        });
        notes.push(used && cur ? { kind: "tool", of: prompts.length - 1 } : { kind: "skip", why: "reply text" });
      }
    });
    const dom = {};
    prompts.forEach(p => {
      const top = Object.entries(p.folders).sort((a, b) => b[1] - a[1])[0];
      p.pid = top ? top[0] : kwOf(p.txt.toLowerCase());
      p.how = top ? "folder" : p.pid ? "keyword" : "";
      if (p.pid) dom[p.pid] = (dom[p.pid] || 0) + 1;
    });
    const domTop = Object.entries(dom).sort((a, b) => b[1] - a[1])[0];
    const fallback = domTop ? domTop[0] : cfg.fallback;
    let prev = null;
    prompts.forEach(p => {
      if (!p.pid) { p.pid = prev || fallback; p.how = prev ? "the prompt before" : "the session"; }
      prev = p.pid;
      p.flags = (FLAGS.correction.test(p.txt.slice(0, 200)) ? 1 : 0) | (FLAGS.praise.test(p.txt.slice(0, 300)) ? 2 : 0) | (p.intr ? 4 : 0);
    });
    return { prompts, notes };
  }

  // ================= masking (redact.py with the rules of config.example.yaml) =================
  const RULES = [
    ["email", /[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]"],
    ["url_secret", /(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, "$1[hidden]@"],
    ["ipv4", /\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "[ip]"],
    ["ipv6", /\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{1,4}\b/g, "[ip]"],
    ["secret_word", /\b(password|passwd|token|secret|api[_ -]?key|key)\b\s*[:=]?\s*\S+/gi, "$1 [hidden]"],
    ["long_token", /[A-Za-z0-9_\-]{16,}/g, "[...]"],
    ["hex_id", /\b[0-9a-fA-F]{8,}\b/g, "[...]"],
    ["phone", /\+?\d[\d\s-]{7,}\d/g, "[number]"],
    ["home_path", /\/(?:Users|home)\/[^/\s]+/g, "/~"],
  ];
  const RULE_SRC = [
    "[\\w.+-]+@[\\w-]+\\.[\\w.]+", "(?i)(https?://)[^\\s/@]+:[^\\s/@]+@", "\\b\\d{1,3}(?:\\.\\d{1,3}){3}\\b", "\\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{1,4}\\b",
    "(?i)\\b(password|passwd|token|secret|api[_ -]?key|key)\\b\\s*[:=]?\\s*\\S+", "[A-Za-z0-9_\\-]{16,}", "\\b[0-9a-fA-F]{8,}\\b", "\\+?\\d[\\d\\s-]{7,}\\d", "/(?:Users|home)/[^/\\s]+"];
  const MAX_CHARS = 110;
  // one replace that also says where the replacements ended up in the new string
  function sub(text, rx, rep) {
    let out = "", last = 0; const spans = [];
    for (const m of text.matchAll(new RegExp(rx.source, rx.flags))) {
      out += text.slice(last, m.index);
      const r = rep.replace(/\$(\d)/g, (_, k) => m[+k] || "");
      spans.push([out.length, out.length + r.length]); out += r; last = m.index + m[0].length;
    }
    return { text: out + text.slice(last), spans };
  }
  // steps: strip tags, [names], nine rules, cut. Every step: {name, text, spans}
  function redactSteps(raw, words) {
    const steps = [{ name: "the prompt as typed", text: raw, spans: [] }];
    let t = raw.replace(/<[^>]{1,200}>/g, " "); t = t.replace(/\s+/g, " ").trim();
    steps.push({ name: "strip tags, collapse spaces", text: t, spans: [] });
    if (words.length) {
      const r = sub(t, new RegExp("\\b(" + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi"), "[name]");
      t = r.text; steps.push({ name: "redact_words", text: t, spans: r.spans });
    } else steps.push({ name: "redact_words (empty list)", text: t, spans: [] });
    RULES.forEach(([name, rx, rep]) => { const r = sub(t, rx, rep); t = r.text; steps.push({ name, text: t, spans: r.spans }); });
    steps.push({ name: "cut to " + MAX_CHARS + " characters", text: t.length > MAX_CHARS ? t.slice(0, MAX_CHARS) + "..." : t, spans: [] });
    return steps;
  }

  // ================= the sphere (template.html, lines 213-227) =================
  const V = { norm: v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, add: (a, b, k = 1) => a.map((x, i) => x + b[i] * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
  function basis(d) { const up = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; const u = V.norm(V.cross(d, up)); return [u, V.cross(d, u)]; }
  function offset(d, ang, rho) { const [u, w] = basis(d); return V.norm(V.add(V.add(d.map(x => x * Math.cos(rho)), u, Math.cos(ang) * Math.sin(rho)), w, Math.sin(ang) * Math.sin(rho))); }
  function build(D) {
    let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const DAYS = D.days;
    const PROJ = D.P.map(([label, th], i) => ({ label, th, i, msgs: [] }));
    const MSG = D.M.map(([p, day, min, w, k, f, s], i) => ({ i, proj: PROJ[p], day, min, w, k, f, s }));
    MSG.forEach(m => m.proj.msgs.push(m));
    PROJ.forEach(p => { p.n = p.msgs.length; p.spread = .03 + .02 * Math.sqrt(p.n); });
    const THEME = D.themes.map((label, i) => ({ label, i, projs: PROJ.filter(p => p.th === i) }));
    THEME.forEach((t, i) => { const n = THEME.length, y = 1 - (i + .5) * 2 / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + .5; t.dir = [Math.cos(a) * r, y, Math.sin(a) * r]; });
    THEME.forEach(t => { const ps = t.projs.slice().sort((a, b) => b.n - a.n); ps.forEach((p, j) => { p.target = j === 0 ? t.dir : offset(t.dir, j * 2.3 + rnd(), .18 + .12 * Math.sqrt(j) + p.spread * .6); p.dir = p.target; }); });
    for (let it = 0; it < 260; it++) PROJ.forEach(a => {
      let f = [0, 0, 0];
      PROJ.forEach(b => { if (a === b) return; const need = a.spread + b.spread + .05, c = Math.acos(Math.max(-1, Math.min(1, V.dot(a.dir, b.dir)))); if (c < need) f = V.add(f, V.add(a.dir, b.dir, -1), (need - c) * 1.2); });
      f = V.add(f, V.add(a.target, a.dir, -1), .03); a.dir = V.norm(V.add(a.dir, f, .5));
    });
    PROJ.forEach(p => p.msgs.forEach(m => {
      const rad = .14 + .86 * (m.day / Math.max(1, DAYS - 1)) + (rnd() - .5) * .08, rho = p.spread * 1.5 * (.25 + .75 * Math.sqrt(rnd()));
      const q = offset(p.dir, rnd() * 6.2832, rho).map(v => v * rad); m.rad = rad; m.p = q.map(v => v + (rnd() - .5) * .035);
    }));
    PROJ.forEach(p => { p.c = [0, 1, 2].map(i => p.msgs.reduce((a, m) => a + m.p[i], 0) / p.n); });
    const SHELL = []; for (let i = 0; i < 1400; i++) { const y = 1 - (i + .5) * 2 / 1400, r = Math.sqrt(1 - y * y), a = i * 2.39996; SHELL.push([Math.cos(a) * r * 1.06, y * 1.06, Math.sin(a) * r * 1.06]); }
    return { PROJ, MSG, THEME, SHELL, DAYS };
  }
  const CS = { readSession, redactSteps, RULES, RULE_SRC, build, basis, V, FLAGS };
  if (typeof module === "object" && module.exports) { module.exports = CS; return; }
  root.CS = CS;
  if (!root.document) return;

  // ================= the page =================
  const art = document.querySelector(".art-claudesphere"), head = document.querySelector(".art-claudesphere .cv");
  if (!art || !head) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const css = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const colours = el => ({ ink: css(el, "--ink"), ink2: css(el, "--ink-2"), bg: css(el, "--bg"), spot: css(el, "--spot"), line: css(el, "--line-2"), mono: css(el, "--mono") || "monospace" });
  const $ = id => document.getElementById(id);
  const fmt = v => v.toLocaleString("en-GB");

  // ---------- stages: one canvas each, redrawn on resize, theme change and, when it moves, every frame ----------
  const stages = []; let raf = 0, last = 0;
  function loop(now) {
    raf = 0; const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; let any = false;
    for (const s of stages) if (s.vis && s.tick && (!still.matches || s.go)) { s.tick(dt); s.render(); any = true; }
    if (any) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  function stage(cv, o) {
    const s = Object.assign({ cv, g: cv.getContext("2d"), w: 0, h: 0, vis: false, dpr: 1, dprCap: 2 }, o);
    s.render = () => { if (!s.w || !s.draw) return; s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); s.g.clearRect(0, 0, s.w, s.h); s.draw(s.g, s.w, s.h, s.c); };
    s.fit = () => {
      const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
      s.dpr = Math.min(devicePixelRatio || 1, s.dprCap); cv.width = Math.round(r.width * s.dpr); cv.height = Math.round(r.height * s.dpr);
      s.w = r.width; s.h = r.height; s.c = colours(cv); if (s.layout) s.layout(s.w, s.h); s.render(); if (s.onfit) s.onfit();
    };
    new ResizeObserver(s.fit).observe(cv);
    new IntersectionObserver(e => { s.vis = e[0].isIntersecting; if (s.vis) kick(); }, { rootMargin: "120px" }).observe(cv);
    stages.push(s); return s;
  }
  document.addEventListener("themechange", () => stages.forEach(s => { if (s.w) { s.c = colours(s.cv); if (s.recolour) s.recolour(); s.render(); } }));

  // ---------- a sphere on a canvas ----------
  function view(w, h, st, o) {
    const cy = Math.cos(st.ry), sy = Math.sin(st.ry), cx = Math.cos(st.rx), sx = Math.sin(st.rx);
    return p => { const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy, y2 = p[1] * cx - z1 * sx, z2 = p[1] * sx + z1 * cx, s = 3 / (3 - z2); return { x: o.cx + x1 * o.R * s, y: o.cy - y2 * o.R * s, z: z2, s }; };
  }
  const rngOf = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const gauss = r => (r() + r() + r() - 1.5) / 1.5;
  // every prompt is a clump of grain: more tool calls, a bigger clump. The grain is fixed to the prompt, so it turns with the sphere.
  function addGrain(G) {
    const r = rngOf(5);
    G.MSG.forEach(m => {
      m.sz = 1.1 + .6 * Math.sqrt(m.k); const n = Math.round(10 + m.sz * m.sz * 5), a = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { a[2 * i] = gauss(r) * m.sz * 1.35; a[2 * i + 1] = gauss(r) * m.sz * 1.35; }
      m.gr = a;
    });
    const ring = n => { const o = []; for (let i = 0; i < n; i++) { const y = 1 - (i + .5) * 2 / n, q = Math.sqrt(1 - y * y), a = i * 2.39996; o.push([Math.cos(a) * q, y, Math.sin(a) * q]); } return o; };
    G.FIB = ring(5200);
    G.SH = []; for (let i = 0; i < 16000; i++) { const v = V.norm([gauss(r) + gauss(r) * .01, gauss(r), gauss(r)]), k = 1.06 + (r() - .5) * .025; G.SH.push(v.map(x => x * k)); }
  }
  // a clump never changes shape, only place and scale, so it is drawn once and stamped: 3 variants per size
  function clumps(G, col, k, gs) {
    const key = [col, k.toFixed(3), gs.toFixed(2)].join(); G.cl = G.cl || new Map();
    if (!G.cl.has(key)) { if (G.cl.size > 8) G.cl.clear(); G.cl.set(key, new Map()); }
    const set = G.cl.get(key);
    return m => {
      const id = Math.round(m.sz * 5) * 3 + m.i % 3; let sp = set.get(id);
      if (!sp) {
        const e = Math.ceil(m.sz * 1.35 * k + gs + 1), q = 2, cv = document.createElement("canvas"); cv.width = cv.height = 2 * e * q;
        const h = cv.getContext("2d"); h.scale(q, q); h.fillStyle = col; for (let i = 0; i < m.gr.length; i += 2) h.fillRect(e + m.gr[i] * k, e + m.gr[i + 1] * k, gs, gs);
        sp = { cv, e }; set.set(id, sp);
      }
      return sp;
    };
  }
  // many small squares in eight tones, one path per tone
  function tones(g, pts, P, size, alpha) {
    const T = Array.from({ length: 8 }, () => []);
    for (const p of pts) { const q = P(p), a = alpha(q); if (a > .02) T[Math.min(7, Math.floor(a * 8))].push(q.x, q.y); }
    T.forEach((t, i) => { if (!t.length) return; g.globalAlpha = (i + .5) / 8; g.beginPath(); for (let j = 0; j < t.length; j += 2) g.rect(t[j], t[j + 1], size, size); g.fill(); });
  }
  // the whole sphere in grain. o: {cut, hot, min, ghost, face, shell, shellA}; the layer just under the cut is drawn in the spot ink
  function inkSphere(g, G, P, R, c, o) {
    const sc = R / 430, cut = o.cut == null ? 1e9 : o.cut, gs = Math.max(1.1, 1.3 * sc), D1 = G.DAYS - 1;
    const B = [[], [], [], [], []], hot = [], ghost = [];
    for (const m of G.MSG) {
      if (o.min != null && m.day < o.min) continue;
      const q = P(m.p);
      if (o.allHot) { hot.push([m, q]); continue; }
      if (m.day > cut) { if (o.ghost && q.z > -.3) ghost.push(q); continue; }
      if (o.hot != null && cut < D1 && m.day >= cut - o.hot) { hot.push([m, q]); continue; }
      B[clamp(Math.floor((q.z + 1) / 2 * 5), 0, 4)].push([m, q]);
    }
    // the shell, grainy, darker at the rim
    if (o.shell !== false) {
      g.fillStyle = c.ink; const faint = cut < D1 ? .35 : 1;
      tones(g, G.SH, P, gs, q => { const rim = 1 - Math.abs(q.z) / 1.06; return (.12 + .75 * rim * rim * rim + .1 * Math.max(0, q.z)) * (o.shellA || 1) * faint; });
    }
    if (ghost.length) { g.fillStyle = c.ink; g.globalAlpha = .5; for (const q of ghost) g.fillRect(q.x, q.y, gs * 2.2, gs * 2.2); }
    if (o.halo) {   // each prompt leaves a smudge of fine grain; where many overlap the core goes dark
      if (!G.haloS || G.haloC !== c.ink) { G.haloC = c.ink; const k = document.createElement("canvas"); k.width = k.height = 256; const h = k.getContext("2d"), r = rngOf(3); h.fillStyle = c.ink; for (let i = 0; i < 520; i++) { h.globalAlpha = .3 + .5 * r(); h.fillRect(128 + gauss(r) * 82, 128 + gauss(r) * 82, 2, 2); } G.haloS = k; }
      const hs = R * .36 * (o.halo === true ? 1 : o.halo);
      for (const arr of B) for (const [m, q] of arr) { const sz = hs * q.s * (.85 + .1 * m.sz); g.globalAlpha = .14 + .24 * clamp((q.z + 1) / 2, 0, 1); g.drawImage(G.haloS, q.x - sz / 2, q.y - sz / 2, sz, sz); }
    }
    const put = (arr, col, al) => { const of = clumps(G, col, sc * (o.clump || 1), gs); g.globalAlpha = al; for (const [m, q] of arr) { const sp = of(m), e = sp.e * q.s; g.drawImage(sp.cv, q.x - e, q.y - e, 2 * e, 2 * e); } };
    B.forEach((arr, i) => put(arr, c.ink, .34 + i * .13));
    if (hot.length) put(hot, c.spot, .95);
    if (o.face && cut < D1) {     // the cut face: a skin of spot grain at the radius of the cut
      const rc = .14 + .86 * cut / D1; g.fillStyle = c.spot;
      tones(g, G.FIB, p => P([p[0] * rc, p[1] * rc, p[2] * rc]), gs * 1.5, q => { const rim = 1 - Math.abs(q.z) / rc; return .14 + .86 * rim * rim + .3 * clamp(q.z / rc, 0, 1); });
    }
    g.globalAlpha = 1;
  }
  // old style round dots, batched in five tones (the wallpaper sheet)
  // drag to turn; momentum only when the pointer was still moving at the release
  function spin(cv, st, redraw) {
    let drag = null, vx = 0, vy = 0, t = 0;
    cv.addEventListener("pointerdown", e => { vx = vy = 0; st.vx = st.vy = 0; drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); st.hold = true; });
    cv.addEventListener("pointermove", e => { if (!drag) return; t = e.timeStamp; vy = (e.clientX - drag.x) * .006; vx = (e.clientY - drag.y) * .006; st.ry += vy; st.rx = clamp(st.rx + vx, -1.3, 1.3); drag.x = e.clientX; drag.y = e.clientY; redraw(); });
    const up = e => { if (!drag) return; const live = e.type === "pointerup" && e.timeStamp - t < 60; drag = null; st.hold = false; st.vy = live ? clamp(vy, -.05, .05) : 0; st.vx = live ? clamp(vx, -.05, .05) : 0; };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("keydown", e => {
      const k = { ArrowLeft: [0, -.12], ArrowRight: [0, .12], ArrowUp: [-.12, 0], ArrowDown: [.12, 0] }[e.key]; if (!k) return;
      e.preventDefault(); st.rx = clamp(st.rx + k[0], -1.3, 1.3); st.ry += k[1]; redraw();
    });
  }
  function turn(st, dt, speed = .09) {
    if (st.hold) return; st.vx = (st.vx || 0) * .93; st.vy = (st.vy || 0) * .93; st.ry += (st.vy || 0) + (st.still ? 0 : dt * speed); st.rx = clamp(st.rx + (st.vx || 0), -1.3, 1.3);
  }
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const label = (g, c, text, x, y, align) => { g.font = `400 13px ${c.mono}`; g.textAlign = align || "left"; g.fillStyle = c.ink; g.fillText(text, x, y); };
  const leader = (g, c, x0, y0, x1, y1) => { g.strokeStyle = c.spot; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  function stipple(g, x, y, r, seed, col, cell) {   // a disc of dots, denser at the middle
    const rng = rngOf(seed), n = Math.round(r * r * Math.PI / (cell * cell) * 1.3); g.fillStyle = col;
    for (let i = 0; i < n; i++) { const d = Math.sqrt(rng()), ang = rng() * 6.2832, rr = r * d; g.globalAlpha = .55 + .4 * (1 - d); g.fillRect(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr, cell, cell); }
    g.globalAlpha = 1;
  }

  const url = head.dataset.demo;
  fetch(url).then(r => r.json()).then(start).catch(() => { art.classList.add("cs-nodata"); });
  function start(D) {
    const G = build(D); addGrain(G);
    readerSheet(); depthSheet(G); raysSheet(G); maskSheet(); wallSheet(G); shellSheet(G);
  }

  // ================= sheet: one line of the log, one dot =================
  function readerSheet() {
    const cv = $("cs-dot"), list = $("cs-log"); if (!cv || !list) return;
    const T = "2000-01-01T10:00:00Z";
    const tu = (path, tool) => ({ type: "assistant", message: { content: [{ type: "tool_use", name: tool, input: tool === "Bash" ? { command: "python3 chart.py" } : { file_path: path } }] }, timestamp: T });
    const you = t => ({ type: "user", message: { content: t }, timestamp: T });
    const ROWS = [
      [you("add a chart of prompts per day to the dashboard"), "you", "add a chart of prompts per day to the dashboard"],
      [tu("/work/dashboard/app.py", "Read"), "Claude, Read", "/work/dashboard/app.py"],
      [tu("/work/dashboard/chart.py", "Edit"), "Claude, Edit", "/work/dashboard/chart.py"],
      [{ type: "user", message: { content: [{ type: "tool_result", content: "ok" }] }, timestamp: T }, "tool result", "ok"],
      [tu("", "Bash"), "Claude, Bash", "python3 chart.py"],
      [you("no, still wrong, the axis is empty again"), "you", "no, still wrong, the axis is empty again"],
      [tu("/work/dashboard/chart.py", "Edit"), "Claude, Edit", "/work/dashboard/chart.py"],
      [you("[Request interrupted by user]"), "you", "[Request interrupted by user]"],
      [you("<system-reminder> the task list is empty </system-reminder>"), "reminder", "<system-reminder> the task list is empty"],
      [{ type: "user", isSidechain: true, message: { content: "check the chart colours" }, timestamp: T }, "sub-agent", "check the chart colours"],
      [you("perfect, thanks, that works now"), "you", "perfect, thanks, that works now"],
    ];
    const cfg = { projects: [{ label: "Data dashboard", folders: ["dashboard*", "analytics"], keywords: ["pandas", "chart", "dashboard"] }, { label: "My website", folders: ["website", "my-site*"], keywords: ["landing page", "css"] }], fallback: "Unsorted" };
    const res = readSession(ROWS.map(r => r[0]), cfg), P = res.prompts;
    const lis = ROWS.map((r, i) => {
      const li = mk("li"), b = mk("button"); b.type = "button";
      b.append(mk("span", "k", r[1]), mk("span", "t", r[2]), mk("em", "o", "")); li.append(b); list.append(li); b.addEventListener("click", () => { halt(); at = i + 1; show(); }); return li;
    });
    const outcome = n => n.kind === "prompt" ? "prompt " + (n.n + 1) : n.kind === "tool" ? "tool call for prompt " + (n.of + 1) : n.kind === "flag" ? "interrupt flag on prompt " + (n.of + 1) : "skipped: " + n.why;
    let at = ROWS.length, timer = 0;
    const out = $("cs-dot-out"), dotsAt = () => res.notes.slice(0, at).filter(n => n.kind === "prompt").length;
    function show() {
      lis.forEach((li, i) => {
        const n = res.notes[i], done = i < at;
        li.className = done ? (n.kind === "skip" ? "skip" : n.kind === "prompt" ? "keep" : "part") : "wait";
        li.firstChild.lastChild.textContent = done ? outcome(n) : "";
        li.firstChild.setAttribute("aria-current", i === at - 1 ? "step" : "false");
      });
      const cnt = res.notes.slice(0, at), np = cnt.filter(n => n.kind === "prompt").length, nt = cnt.filter(n => n.kind === "tool").length, ns = cnt.filter(n => n.kind === "skip").length;
      out.textContent = `${at} of ${ROWS.length} lines read: ${np} prompt${np === 1 ? "" : "s"}, ${nt} tool call${nt === 1 ? "" : "s"}, ${ns} skipped`;
      s.render();
    }
    function halt() { clearInterval(timer); timer = 0; }
    function play() { halt(); at = 0; show(); if (still.matches) { at = ROWS.length; show(); return; } timer = setInterval(() => { at++; show(); if (at >= ROWS.length) halt(); }, 520); }
    $("cs-dot-step").addEventListener("click", () => { halt(); at = at >= ROWS.length ? 1 : at + 1; show(); });
    $("cs-dot-play").addEventListener("click", play);
    const s = stage(cv, {
      draw(g, w, h, c) {
        const k = dotsAt(), narrow = w < 560, S = narrow ? 50 : Math.min(150, (h - 256) / 5.7), x = narrow ? 80 : S * 1.13 + 26;
        g.strokeStyle = c.ink; g.lineWidth = 1; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(x, 40); g.lineTo(x, h - 40); g.stroke(); g.setLineDash([]);
        g.font = `400 13px ${c.mono}`; g.fillStyle = c.ink; g.textAlign = "left"; g.fillText("[the centre]", x + 12, 30); g.fillText("[the surface]", x + 12, h - 22);
        let y = 0;
        P.slice(0, k).forEach((p, i) => {
          const rr = (.75 + Math.sqrt(p.tools) * .22) * S, gap = narrow ? 52 : 60; y = (i ? y + (.75 + Math.sqrt(P[i - 1].tools) * .22) * S + gap + rr : 52 + rr + 24);
          stipple(g, x, y, rr, 10 + i, c.ink, narrow ? 1.8 : 2.6);
          if (p.flags & 1) { g.strokeStyle = c.spot; g.lineWidth = 4; g.beginPath(); g.arc(x, y, rr + 12, 0, 6.2832); g.stroke(); }
          if (p.flags & 4) { g.strokeStyle = c.ink; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.arc(x, y, rr + 24, 0, 6.2832); g.stroke(); g.setLineDash([]); }
          if (p.flags & 2) { g.fillStyle = c.spot; g.fillRect(x - 12, y - 12, 24, 24); g.fillStyle = c.bg; g.fillRect(x - 4, y - 4, 8, 8); }
          const tx = x + rr + (p.flags & 4 ? 40 : p.flags & 1 ? 30 : 22), fl = [p.flags & 1 ? "correction" : "", p.flags & 2 ? "praise" : "", p.flags & 4 ? "interrupt" : ""].filter(Boolean).join(" + ");
          g.font = `400 13px ${c.mono}`; g.fillStyle = c.ink; g.textAlign = "left";
          [`[prompt ${i + 1}: ${p.pid}]`, `${p.words} words, ${p.tools} tool call${p.tools === 1 ? "" : "s"}`, fl || "no flag", p.how ? `project from: ${p.how}` : ""].forEach((t, j) => t && g.fillText(t, tx, y - 22 + j * 19));
        });
      },
    });
    if (still.matches) show(); else { show(); const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { io.disconnect(); play(); } }, { threshold: .5 }); io.observe(cv); }
  }

  // ================= sheet: depth is time =================
  function depthSheet(G) {
    const cv = $("cs-depth"); if (!cv) return;
    const st = { rx: -.32, ry: .5, cut: G.DAYS - 1, grow: false, still: still.matches };
    const rng = $("cs-peel"), out = $("cs-peel-out"), D1 = G.DAYS - 1;
    const left = () => G.MSG.filter(m => m.day <= st.cut).length;
    const say = () => { out.textContent = `cut at day ${Math.round(st.cut)} of ${D1}: ${fmt(left())} of ${fmt(G.MSG.length)} prompts left`; rng.value = Math.round(st.cut); };
    const s = stage(cv, {
      dprCap: 1.5,
      tick(dt) { turn(st, dt); if (st.grow) { st.cut += dt * 14; if (st.cut >= D1) { st.cut = D1; st.grow = false; $("cs-grow").textContent = "Grow from the centre"; } say(); } },
      draw(g, w, h, c) {
        const narrow = w < 700, R = narrow ? w * .42 : Math.min(w * .46, h * .45), cx = narrow ? w * .5 : w * .62, cy = narrow ? h * .5 : h * .6, P = view(w, h, st, { cx, cy, R }), rc = .14 + .86 * st.cut / D1;
        const eq = a => view(w, h, { rx: -.25, ry: 0 }, { cx, cy, R })([rc * Math.cos(a), rc * Math.sin(a) * .34, rc * Math.sin(a) * .94]);
        const half = front => { g.beginPath(); let on = false; for (let i = 0; i <= 90; i++) { const q = eq((front ? 0 : Math.PI) + i / 90 * Math.PI); if (!on) { g.moveTo(q.x, q.y); on = true; } else g.lineTo(q.x, q.y); } g.stroke(); };
        g.lineWidth = 5; g.strokeStyle = c.spot; half(false);
        inkSphere(g, G, P, R, c, { cut: st.cut, hot: 3, ghost: true, face: true, halo: true });
        g.lineWidth = 5; g.strokeStyle = c.spot; half(true);
        const q0 = P([0, 0, 0]), qr = eq(.55);
        g.fillStyle = c.ink; g.fillRect(q0.x - 3, q0.y - 3, 6, 6);
        const lyy = Math.min(h - 22, cy + R * 1.14 + 24), dy = (lyy - cy) / R, lx = Math.max(172, cx - R * Math.sqrt(Math.max(0, 1.3 - dy * dy)) - 12); label(g, c, "[day 0]", lx, lyy, "right"); leader(g, c, q0.x, q0.y, lx - 40, lyy - 14);
        const ly = narrow ? 24 : cy - R * 1.04; label(g, c, `[the cut: day ${Math.round(st.cut)}]`, w - 12, ly, "right"); leader(g, c, qr.x, qr.y, w - 60, ly + 10);
      },
    });
    st.redraw = () => s.render(); spin(cv, st, st.redraw);
    rng.addEventListener("input", () => { st.grow = false; $("cs-grow").textContent = "Grow from the centre"; st.cut = +rng.value; say(); s.render(); });
    $("cs-grow").addEventListener("click", e => {
      if (st.grow) { st.grow = false; e.target.textContent = "Grow from the centre"; return; }
      if (still.matches) { st.cut = st.cut >= D1 ? 0 : D1; say(); s.render(); return; }
      st.cut = 0; st.grow = true; e.target.textContent = "Stop"; s.go = true; kick();
    });
    say();
  }

  // ================= sheet: one ray =================
  function raysSheet(G) {
    const cv = $("cs-rays"); if (!cv) return;
    const rank = G.PROJ.slice().sort((a, b) => b.n - a.n), picks = [rank[0], rank[20], rank[40]];
    const pts = p => { const [u, w] = basis(p.dir); return p.msgs.map(m => ({ ax: V.dot(m.p, p.dir), y: V.dot(m.p, u), z: V.dot(m.p, w), k: m.k })); };
    const data = picks.map(pts);
    let grain = null;
    const make = (w, h) => {
      const narrow = w < 700, O = [w * (narrow ? .1 : .12), h * (narrow ? .95 : .94)], E = [w * (narrow ? 1.1 : 1.06), h * (narrow ? .1 : .11)];
      const base = Math.atan2(E[1] - O[1], E[0] - O[0]), L = Math.hypot(E[0] - O[0], E[1] - O[1]), f = .62;
      const offs = [0, narrow ? .25 : .3, narrow ? .5 : .62], lens = [1, .72, .55];   // the slivers lean away from the text, towards the lower right
      const r = rngOf(9);
      grain = picks.map((p, i) => {
        const ang = base + offs[i], len = L * lens[i], ca = Math.cos(ang), sa = Math.sin(ang), rho = p.spread * 1.5, n = [24000, 7000, 3200][i], pts2 = [];
        for (let j = 0; j < n; j++) { const t = .06 + (i ? 1 : .94) * r(); if (r() > Math.min((t - .05) / .14, i ? (1.06 - t) / .3 : 1)) continue; const hw = Math.sin(rho) * t * len * f * 1.0, y = gauss(r) * hw * 1.05; pts2.push([O[0] + ca * t * len - sa * y, O[1] + sa * t * len + ca * y, t]); }
        return { ang, len, ca, sa, rho, pts: pts2 };
      });
      grain.O = O; grain.f = f; grain.base = base; grain.L = L; return grain;
    };
    stage(cv, {
      layout: make,
      draw(g, w, h, c) {
        const narrow = w < 700, sc = narrow ? .8 : 1.15, O = grain.O, C = narrow ? [w * .54, h * .5] : [w * .69, h * .46], rx = w * (narrow ? .34 : .25), ry = w * .1, rot = -.42;
        const ring = a => { const x = rx * Math.cos(a), y = ry * Math.sin(a); return [C[0] + x * Math.cos(rot) - y * Math.sin(rot), C[1] + x * Math.sin(rot) + y * Math.cos(rot)]; };
        const half = front => { g.beginPath(); for (let i = 0; i <= 80; i++) { const q = ring((front ? Math.PI : 0) + i / 80 * Math.PI); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.stroke(); };
        g.lineWidth = 6; g.strokeStyle = c.spot; half(false);
        g.fillStyle = c.ink;
        grain.forEach((G2, i) => { g.globalAlpha = [.45, .4, .4][i]; const sz = 1.4 * sc; for (const [x, y, t] of G2.pts) g.fillRect(x, y, sz, sz); });
        picks.forEach((p, i) => {
          const G2 = grain[i], vpx = G2.len * grain.f; g.fillStyle = c.ink;
          data[i].slice().sort((a, b) => a.z - b.z).forEach(m => {
            const t = m.ax, y = m.y * vpx * 1, x = O[0] + G2.ca * t * G2.len - G2.sa * y, yy = O[1] + G2.sa * t * G2.len + G2.ca * y, r = (1.6 + 1.1 * Math.sqrt(m.k)) * sc * (.8 + .3 * (m.z + .3));
            g.globalAlpha = .9; g.beginPath(); g.arc(x, yy, r, 0, 6.2832); g.fill();
          });
        });
        g.globalAlpha = 1; g.lineWidth = 6; g.strokeStyle = c.spot; half(true);
        // labels at the far ends, leaders to empty paper
        const lab = (i, text, along, side, dx, dy, align) => {
          const G2 = grain[i], t = along, hw = Math.sin(G2.rho) * t * G2.len * grain.f * 1.15, x = O[0] + G2.ca * t * G2.len - G2.sa * hw * side, y = O[1] + G2.sa * t * G2.len + G2.ca * hw * side;
          leader(g, c, x, y, x + dx, y + dy); label(g, c, text, x + dx + (align === "right" ? -6 : 6), y + dy + 4, align);
        };
        const G0 = grain[0], hx = O[0] + G0.ca * .2 * G0.len, hy = O[1] + G0.sa * .2 * G0.len, tx = narrow ? 14 : Math.max(24, hx - 330), ty = narrow ? h - 16 : hy + 6;
        label(g, c, `[${picks[0].label}: ${picks[0].n} prompts]`, tx, ty, "left"); leader(g, c, hx - (narrow ? 0 : 50), hy, narrow ? 70 : tx + 202, narrow ? h - 32 : ty - 4);
        if (!narrow) [1, 2].forEach(i => { const q = grain[i], x = O[0] + q.ca * 1.04 * q.len, y = O[1] + q.sa * 1.04 * q.len, ex = Math.min(x + 40, w - 46); leader(g, c, x - 6, y, ex, y); label(g, c, `[${picks[i].n}]`, ex + 6, y + 4, "left"); });
      },
    });
  }

  // ================= sheet: masking =================
  function maskSheet() {
    const PLAIN = { "strip tags, collapse spaces": "tidy the text", "redact_words (empty list)": "my own list of words to hide (empty)", redact_words: "my own list of words to hide", email: "email addresses", url_secret: "passwords inside links", ipv4: "network addresses", ipv6: "newer network addresses", secret_word: "words after \u201Cpassword\u201D or \u201Ctoken\u201D", long_token: "long keys", hex_id: "long codes", phone: "phone numbers", home_path: "home folder" };
    const box = $("cs-mask"); if (!box) return;
    const RAW = "<b>Hi</b> Sam says the dashboard token is sk-test-4f9c2a7e11b0d83a and the old box at 192.0.2.17 still fails. Mail sam.lee@example.com or call +44 20 7946 0000, the files are in /Users/sam/work/dashboard.";
    const rng = $("cs-mask-step"), name = $("cs-mask-name"), words = $("cs-mask-words"), outp = $("cs-mask-out");
    const render = () => {
      const steps = redactSteps(RAW, words.getAttribute("aria-pressed") === "true" ? ["Sam"] : []), i = clamp(+rng.value, 0, steps.length - 1), s = steps[i];
      box.textContent = ""; let at = 0;
      (i ? [...s.text.matchAll(/\[(?:email|ip|hidden|number|name|\.\.\.)\]|\/~/g)].map(x => [x.index, x.index + x[0].length]) : []).forEach(([a, b]) => { box.append(s.text.slice(at, a)); box.append(mk("mark", "", s.text.slice(a, b))); at = b; });
      box.append(s.text.slice(at));
      name.textContent = i === 0 ? "the prompt as typed" : `step ${i} of ${steps.length - 1}: ${PLAIN[s.name] || s.name}`;
      outp.textContent = s.spans.length ? `${s.spans.length} place${s.spans.length === 1 ? "" : "s"} changed` : (i > 2 && i < 12 ? "nothing here matches" : "");
    };
    rng.addEventListener("input", render); words.addEventListener("click", () => { words.setAttribute("aria-pressed", words.getAttribute("aria-pressed") !== "true"); render(); });
    render();
  }

  // ================= sheet: the sphere behind my icons =================
  function ctrl(a, b, bend) {
    const mid = a.map((v, i) => (v + b[i]) / 2), d = V.add(b, a, -1), L = Math.hypot(...d); if (L < 1e-4) return mid;
    let n = V.cross(d, [0, 1, 0]); if (Math.hypot(...n) < 1e-4) n = V.cross(d, [1, 0, 0]); n = V.norm(n);
    const ml = Math.hypot(...mid), out = ml > 1e-3 ? mid.map(v => v / ml) : [0, 0, 0];
    return mid.map((v, i) => v + out[i] * bend * L + n[i] * bend * .6 * L);
  }
  function wallSheet(G) {
    const cv = $("cs-wall"); if (!cv) return;
    const st = { rx: -.32, ry: 0, still: still.matches };
    const sess = []; G.MSG.forEach(m => (sess[m.s] = sess[m.s] || []).push(m));
    const big = sess.map((a, i) => [a.length, i]).sort((a, b) => b[0] - a[0]);
    let lit = big[0][1], clock = 0, sprite = null;
    const makeSprite = c => { const k = document.createElement("canvas"); k.width = k.height = 64; const g = k.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, c.ink); gr.addColorStop(.35, c.ink); gr.addColorStop(1, "transparent"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return k; };
    let P = null;
    const pickSession = () => { const cand = []; sess.forEach((a, i) => { if (a.length >= 4 && a.some(m => { const q = P(m.p); return q.z > .3 && q.x > s.w * (s.w < 700 ? .1 : .55) && q.x < s.w * .92 && q.y > 220 && q.y < s.h * .72; })) cand.push(i); }); if (cand.length) lit = cand[Math.floor(Math.random() * cand.length)]; };
    const s = stage(cv, {
      dprCap: 2,
      draw(g, w, h, c) {
        const narrow = w < 700, R = narrow ? w * .62 : Math.min(w * .5, h * .56); P = view(w, h, st, { cx: narrow ? w * .6 : w * .7, cy: narrow ? h * .7 : h * .74, R });
        {
          if (!sprite) sprite = makeSprite(c);
          const list = G.MSG.map(m => [m, P(m.p)]).filter(a => a[1].z > -.85).sort((a, b) => a[1].z - b[1].z), sc = R / 300;
          g.fillStyle = c.ink;
          for (const [m, q] of list) { const r = (.75 + Math.sqrt(m.k) * .22) * q.s * sc * 1.7, a = .22 + (q.z + 1) * .39; g.globalAlpha = a * .5; const gs = r * 4.5; g.drawImage(sprite, q.x - gs / 2, q.y - gs / 2, gs, gs); g.globalAlpha = a; g.beginPath(); g.arc(q.x, q.y, r, 0, 6.2832); g.fill(); }
        }
        g.globalAlpha = 1;
        // one session, threaded
        const a = sess[lit]; if (a) {
          g.strokeStyle = c.spot; g.lineWidth = 2.5; g.beginPath();
          a.forEach((m, i) => { if (!i) return; const p0 = a[i - 1], q0 = P(p0.p), q1 = P(m.p), qc = P(ctrl(p0.p, m.p, .18)); g.moveTo(q0.x, q0.y); g.quadraticCurveTo(qc.x, qc.y, q1.x, q1.y); }); g.stroke();
          g.fillStyle = c.spot; a.forEach(m => { const q = P(m.p); g.beginPath(); g.arc(q.x, q.y, 4 + 1.2 * Math.sqrt(m.k), 0, 6.2832); g.fill(); });
        }
        // the desktop: a flat menu bar in front, three folders
        g.fillStyle = c.ink; g.fillRect(0, 0, w, 32);
        g.fillStyle = c.bg; g.font = `600 26px ${c.mono}`; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText("\u25CD", w - 24, 17); g.textBaseline = "alphabetic";
        const folder = (x, y) => { g.fillStyle = c.bg; g.strokeStyle = c.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x, y + 84); g.lineTo(x + 116, y + 84); g.lineTo(x + 116, y + 14); g.lineTo(x + 50, y + 14); g.lineTo(x + 42, y); g.lineTo(x, y); g.closePath(); g.fill(); g.stroke(); };
        if (!narrow) { folder(w - 150, 70); folder(w - 150, 190); folder(w * .56, h - 130); } else { folder(w - 140, 54); folder(w - 140, 160); }
      },
      tick(dt) { turn(st, dt, .09); clock += dt; if (clock > 9) { clock = 0; pickSession(); } },
      recolour() { sprite = null; },
    });
  }

  // ================= sheet: the empty outer shell =================
  function shellSheet(G) {
    const cv = $("cs-shell"); if (!cv) return;
    const st = { rx: -.5, ry: 0, still: still.matches };
    stage(cv, {
      dprCap: 1.5,
      tick(dt) { turn(st, dt, .04); },
      draw(g, w, h, c) {
        const R = Math.min(w * .62, h * .87), P = view(w, h, st, { cx: w * .62, cy: h * 1.02, R });
        inkSphere(g, G, P, R, c, { min: G.DAYS - 1, allHot: true, shellA: .9, clump: 2.2 });
      },
    });
  }
})(typeof window !== "undefined" ? window : globalThis);
