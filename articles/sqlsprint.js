// sqlsprint: every figure is drawn from media/stories/sqlsprint/sqlsprint.json (made by plans/articles/sqlsprint-build-data.js).
// The engine (sql.js 1.10.3) runs in a worker and is fetched only when the reader presses the key.
(function () {
  "use strict";
  const art = document.querySelector(".art-sqlsprint"), head = art && art.querySelector(".cv");
  if (!head) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = id => document.getElementById(id);
  const css = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const colours = el => ({ ink: css(el, "--ink"), ink2: css(el, "--ink-2"), bg: css(el, "--bg"), spot: css(el, "--spot"), line: css(el, "--line-2"), mono: css(el, "--mono") || "monospace" });
  const fmt = (v, d = 0) => v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rngOf = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const light = () => document.documentElement.dataset.theme === "light";

  // ---------- one canvas per figure: redrawn on resize and on theme change, with a flag for being on screen ----------
  const stages = [];
  function stage(cv, o) {
    const s = Object.assign({ cv, g: cv.getContext("2d"), w: 0, h: 0, vis: false }, o);
    s.render = () => { if (!s.w || !s.draw) return; s.g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); s.g.clearRect(0, 0, s.w, s.h); s.draw(s.g, s.w, s.h, s.c); };
    s.fit = () => {
      const r = cv.getBoundingClientRect(); if (!r.width) return;
      if (s.height) { const hh = s.height(r.width); if (Math.abs(parseFloat(cv.style.height) - hh) > .5 || !cv.style.height) cv.style.height = hh + "px"; }
      const r2 = cv.getBoundingClientRect(); if (!r2.height) return;
      s.dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r2.width * s.dpr); cv.height = Math.round(r2.height * s.dpr);
      s.w = r2.width; s.h = r2.height; s.c = colours(cv); s.render();
    };
    new ResizeObserver(s.fit).observe(cv);
    new IntersectionObserver(e => { s.vis = e[0].isIntersecting; if (s.onvis) s.onvis(s.vis); }, { threshold: .35 }).observe(cv);
    stages.push(s); return s;
  }
  document.addEventListener("themechange", () => stages.forEach(s => { if (s.w) { s.c = colours(s.cv); s.render(); } }));
  // a text that screen readers should hear once, when a change has settled
  const announcer = (el, wait) => { let t = 0; return text => { clearTimeout(t); t = setTimeout(() => { el.textContent = text; }, wait); }; };

  fetch(head.dataset.src).then(r => r.json()).then(D => { keySheet(D); daysSheet(D); windowSheet(D); wrongSheet(D); retentionSheet(D); });

  // ================= the semicolon: a real SQLite, in a worker, on demand =================
  const LIMIT = 5000;   // ms a query may run before the engine is stopped
  let W = null, engine = null, live = false, seq = 0, giveUp = null; const wait = new Map();
  const abs = u => new URL(u, document.baseURI).href;
  function loadEngine() {
    if (engine) return engine;
    const d = head.dataset, q = new URLSearchParams([["wasm", abs(d.wasm)], ["s", abs(d.sqljs)], ["rows", abs(d.rows)]]);
    engine = new Promise((ok, bad) => {
      giveUp = bad; const me = W = new Worker(abs(d.worker) + (d.worker.includes("?") ? "&" : "?") + q);
      setTimeout(() => { if (!live && W === me) stopEngine("the engine did not load"); }, 20000);
      W.onerror = e => { e.preventDefault(); stopEngine("the engine did not load"); };
      W.onmessage = ({ data }) => {
        if ("ready" in data) { if (!data.ready) return stopEngine("the engine did not load"); live = true; ok(); return; }
        const w = wait.get(data.id); wait.delete(data.id); if (w) data.error ? w.bad(new Error(data.error)) : w.ok(data.out);
      };
    });
    return engine;
  }
  function stopEngine(why) {   // the only way to interrupt SQLite: throw the worker away; the next press builds a new one from the browser's cache
    if (W) W.terminate();
    const e = Object.assign(new Error(why), { stopped: true }); if (giveUp) giveUp(e); wait.forEach(w => w.bad(e)); wait.clear(); W = engine = giveUp = null; live = false;
  }
  function call(job, data) {
    const id = ++seq; let timer;
    return new Promise((ok, bad) => { wait.set(id, { ok, bad }); timer = setTimeout(() => stopEngine(`stopped after ${LIMIT / 1000} seconds`), LIMIT); W.postMessage(Object.assign({ id, job }, data)); }).finally(() => clearTimeout(timer));
  }
  function table(r, shown, grouped) {
    if (!r.cols.length) return '<p class="more">The statement ran. It returned no table.</p>';
    const num = r.rows[0] ? r.rows[0].map(v => typeof v === "number") : [];
    const val = v => v === null ? "NULL" : typeof v === "number" ? (grouped ? fmt(v, Number.isInteger(v) ? 0 : 2) : String(v)) : v;
    const cell = (v, i) => `<td${num[i] ? ' class="n"' : ""}>${esc(val(v))}</td>`;
    return `<table><thead><tr>${r.cols.map((c, i) => `<th${num[i] ? ' class="n"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${r.rows.slice(0, shown).map(row => `<tr>${row.map(cell).join("")}</tr>`).join("")}</tbody></table>` +
      (r.rows.length > shown || r.more ? `<p class="more">${shown} of ${r.rows.length}${r.more ? "+" : ""} rows shown.</p>` : "");
  }
  function keySheet(D) {
    const key = $("sq-run"), q = $("sq-q"), tab = $("sq-tab"), stat = $("sq-stat"), reset = $("sq-reset"), halt = $("sq-stop"), pre = $("sq-pre");
    D.presets.forEach((p, i) => {
      const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", "false"); b.innerHTML = `<i>${i + 1}</i>${esc(p.label)}`;
      b.onclick = () => { q.value = p.sql; [...pre.children].forEach(x => x.setAttribute("aria-pressed", String(x === b))); };
      pre.appendChild(b);
    });
    q.value = D.presets[0].sql; pre.firstChild.setAttribute("aria-pressed", "true");
    tab.innerHTML = '<p class="more">The result of the query appears here.</p>';
    q.addEventListener("input", () => [...pre.children].forEach(x => x.setAttribute("aria-pressed", "false")));
    q.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); go(); } });
    let busy = false;
    async function go() {
      if (busy) return; busy = true;
      key.classList.add("down"); setTimeout(() => key.classList.remove("down"), 140);
      const sql = q.value, first = !live, t0 = performance.now();
      try {
        if (!sql.replace(/--.*|\/\*[^]*?\*\//g, "").replace(/[\s;]/g, "")) { tab.innerHTML = '<p class="more">The query is empty. Pick a question above, or type one.</p>'; stat.textContent = "Nothing was run."; busy = false; return; }
        key.setAttribute("aria-busy", "true"); halt.hidden = false;
        stat.textContent = first ? "Loading the engine, about 1 MB, once." : "Running.";
        await loadEngine(); if (first) reset.hidden = false;
        const r = await call("run", { sql }), ready = performance.now() - t0 - r.ms;
        const preset = D.presets.some(p => p.sql.trim() === sql.trim());
        tab.innerHTML = table(r, 10, preset);
        stat.textContent = `${r.rows.length}${r.more ? "+" : ""} row${r.rows.length === 1 ? "" : "s"} in ${fmt(r.ms, 1)} ms, run just now by SQLite in this page.${first ? ` The engine took ${fmt(ready)} ms to load.` : ""}`;
      } catch (e) {
        const rec = D.presets.find(p => p.sql.trim() === sql.trim());
        if (e.stopped && e.message !== "the engine did not load") {
          reset.hidden = true; tab.innerHTML = `<p class="err">Query ${esc(e.message)}.</p>`; stat.textContent = "The tables are rebuilt as they were the next time you press the key.";
        } else if (e.stopped && rec) {   // the engine did not come: show what the same query returned when I recorded it
          tab.innerHTML = table(rec.result, 10, true);
          stat.textContent = "The engine did not load, so this is the recorded result of the same query. Press again to retry.";
        } else { tab.innerHTML = `<p class="err">${esc(e.stopped ? "The engine did not load. Press the key to try again." : e.message)}</p>`; stat.textContent = e.stopped ? "The four ready-made questions show a recorded result without it." : "SQLite refused the query. Its message is above."; }
      }
      key.removeAttribute("aria-busy"); halt.hidden = true;
      busy = false;
    }
    key.onclick = go;
    halt.onclick = () => { stopEngine("stopped"); key.focus({ preventScroll: true }); };
    reset.onclick = async () => { if (busy || !live) return; busy = true; try { await call("reset"); tab.innerHTML = '<p class="more">The tables are back as they were.</p>'; stat.textContent = "Nothing has run since."; } catch (e) { stat.textContent = e.message; } busy = false; };
  }

  // ================= seven keys cut from the poster =================
  function daysSheet(D) {
    const GLOSS = {
      1: "Reading one table: picking columns, keeping some rows, sorting, and what to do with missing values, which SQL calls NULL.",
      2: "Turning rows into numbers: counts, sums and rates for each group.",
      3: "Lining up two tables on a column they share, and knowing how many rows come out the other side.",
      4: "Breaking a question into named steps, so that each step can be read and checked on its own.",
      5: "Calculations that look at neighbouring rows without squashing them into one: rankings, running totals, the row before.",
      6: "Months and dates, then the numbers a product team watches: retention, funnels, A/B test readouts, monthly revenue and churn.",
      7: "Two timed sessions of 45 minutes, five questions each, then a quiz of 32 questions on concepts.",
    };
    const keys = $("sq-keys"), dp = $("sq-dp"), frame = $("sq-frame"), K = 312, TOP = 40, ROW = 255;
    const CUT = "polygon(18.1% 2.2%, 20.4% 0.6%, 23.0% 0.0%, 36.8% 0.6%, 50.0% 1.0%, 69.7% 0.3%, 78.0% 0.2%, 81.2% 1.3%, 83.9% 3.8%, 91.1% 10.2%, 97.0% 16.6%, 99.7% 22.3%, 100.0% 32.5%, 98.0% 91.1%, 97.4% 94.6%, 95.4% 97.5%, 92.4% 99.4%, 88.8% 100.0%, 7.2% 100.0%, 4.3% 99.4%, 2.0% 97.8%, 0.3% 95.2%, -0.0% 91.4%, 5.3% 22.9%, 6.6% 19.1%, 12.2% 10.2%)";   // the outline of the key at the bottom left of the poster
    const at = d => d.day <= 3 ? { x: 156 + (d.day - 1) * K, y: TOP, front: false } : { x: (d.day - 4) * K, y: TOP + ROW, front: true };
    function pick(d) {
      [...keys.querySelectorAll(".sq-k")].forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.day === d.day)));
      const p = at(d), kw = 304, kh = 314;
      frame.style.setProperty("--fx", (p.x + kw / 2) / 12.5); frame.style.setProperty("--fy", (p.y + kh / 2) / 6.25);
      dp.innerHTML = `<h3>Day ${d.day}: ${esc(d.title.replace(" & ", " and "))}</h3><p class="m">${d.day === 7 ? `${d.exercises} graded exercises in 2 sessions, about 4 h` : `${d.exercises} graded exercises, ${d.examples} runnable examples, ${esc(d.time)}`}</p><p>${GLOSS[d.day]}</p>`;
    }
    D.days.forEach(d => {
      const p = at(d), seven = d.day === 7, b = document.createElement("button"); b.type = "button"; b.dataset.day = d.day; b.setAttribute("aria-pressed", "false");
      b.className = "sq-k" + (p.front ? " front" : "") + (seven ? " k7" : "");
      const st = b.style; st.setProperty("--x", p.x); st.setProperty("--y", p.y); st.setProperty("--kw", 304); st.setProperty("--kh", 314);
      st.setProperty("--ox", 88); st.setProperty("--oy", 938); st.setProperty("--cut", CUT);
      b.setAttribute("aria-label", `Day ${d.day}, ${d.title}, ${d.exercises} graded exercises, ${d.time}`);
      b.innerHTML = `<span class="sq-art"></span><b class="num" aria-hidden="true">${d.day}</b><span class="pxs" aria-hidden="true">${"<i></i>".repeat(d.exercises)}</span><em class="hrs" aria-hidden="true">${esc(d.time)}</em>`;
      b.onclick = () => pick(d); keys.appendChild(b);
    });
    pick(D.days[4]);
  }

  // ================= the window =================
  function windowSheet(D) {
    const rows = D.window.rows, N = rows.length, cv = $("sq-win"), sl = $("sq-end"), out = $("sq-winout"), btn = $("sq-slide"), say = announcer($("sq-winlive"), 500);
    let end = 13, timer = 0, played = false;
    const fontPx = w => w < 520 ? 13 : 15, rh = w => w < 520 ? 26 : 34, TOP = 40, HEAD = ["day", "spent", "7-day avg"];
    const maxS = Math.max(...rows.map(r => r[1]));
    const s = stage(cv, {
      height: w => TOP + N * rh(w) + 8,
      draw(g, w, h, c) {
        const f = fontPx(w), R = rh(w); g.font = `400 ${f}px ${c.mono}`; g.textBaseline = "middle";
        const mw = Math.max(g.measureText("8,888.88").width, g.measureText(HEAD[2]).width), vw = g.measureText("8,888.88").width, dw = g.measureText("2025-09-01").width;
        const maR = w - 14, valR = maR - mw - 14, barX = dw + 18, barMax = valR - vw - 12 - barX;
        g.fillStyle = c.ink2; g.textAlign = "left"; g.fillText(HEAD[0], 10, TOP / 2); g.textAlign = "right"; g.fillText(HEAD[1], valR, TOP / 2); g.fillText(HEAD[2], maR, TOP / 2);
        g.beginPath(); g.strokeStyle = c.ink; g.lineWidth = 1; g.moveTo(0, TOP - 4.5); g.lineTo(w, TOP - 4.5); g.stroke();
        const lo = Math.max(0, end - 6);
        rows.forEach((r, i) => {
          const y = TOP + i * R, mid = y + R / 2, inF = i >= lo && i <= end;
          g.fillStyle = inF ? c.ink : c.ink2; g.textAlign = "left"; g.fillText(r[0], 10, mid);
          const len = barMax * r[1] / maxS; g.strokeStyle = inF ? c.ink : c.line; g.lineWidth = 1; g.beginPath();   // the bar is hatched; its length is the day's spend measured from zero
          for (let x = barX; x < barX + len; x += 3) { g.moveTo(x + .5, y + 8); g.lineTo(x + .5, y + R - 8); } g.stroke();
          g.fillStyle = inF ? c.ink : c.ink2; g.textAlign = "right"; g.fillText(fmt(r[1], 2), valR, mid);
          if (i <= end) { g.fillStyle = c.ink; g.fillText(fmt(r[2], 2), maR, mid); } else { g.fillStyle = c.line; g.fillText("\u2013", maR, mid); }
          if (i === end) { const tw = g.measureText(fmt(r[2], 2)).width; g.fillStyle = c.spot; g.fillRect(maR - tw, mid + f * .62, tw, 3); }
        });
        g.strokeStyle = c.spot; g.lineWidth = 5; g.strokeRect(3, TOP + lo * R + 3, w - 6, (end - lo + 1) * R - 6);   // the frame, drawn over the text
      },
    });
    const sentence = () => { const lo = Math.max(0, end - 6), n = end - lo + 1; return `${fmt(rows[end][2], 2)}, the average of ${n} row${n > 1 ? "s" : ""}, ${rows[lo][0]}${n > 1 ? " to " + rows[end][0] : ""}${n < 7 ? ". The frame is cut short at the top" : ""}.`; };
    function show() {
      sl.value = end + 1; sl.setAttribute("aria-valuetext", `Row ${end + 1}, ${rows[end][0]}`);
      const lo = Math.max(0, end - 6), n = end - lo + 1;
      out.innerHTML = `<b>${fmt(rows[end][2], 2)}</b>average of ${n} row${n > 1 ? "s" : ""}, ${rows[lo][0]}${n > 1 ? " to " + rows[end][0] : ""}${n < 7 ? ". The frame is cut short at the top." : "."}`;
      s.render();
    }
    sl.oninput = () => { stop(true); end = +sl.value - 1; show(); say(sentence()); };
    cv.addEventListener("click", e => { const r = cv.getBoundingClientRect(), i = Math.floor((e.clientY - r.top - TOP) / rh(r.width)); if (i >= 0 && i < N) { stop(true); end = i; show(); say(sentence()); } });
    function stop(quiet) { clearInterval(timer); if (timer && !quiet) say(sentence()); timer = 0; }
    function play() { stop(true); end = 0; show(); timer = setInterval(() => { if (!s.vis) return; end++; if (end >= N - 1) { end = N - 1; stop(); } show(); }, 300); played = true; }
    if (still.matches) btn.hidden = true; else btn.onclick = play;
    s.onvis = v => { if (v && !played && !still.matches) play(); };
    show();
  }

  // ================= four wrong answers, with what the checker said =================
  function wrongSheet(D) {
    const W4 = D.wrong, tabs = $("sq-tabs"), code = $("sq-code"), say = $("sq-say");
    const items = W4.tries.map((t, i) => ({ id: t.id, label: `${i + 1}. ${t.say}`, sql: t.sql, msg: t.msg, mark: t.mark })).concat([{ id: "ok", label: "The right answer", sql: W4.rightSql, ok: true }]);
    function show(i) {
      const it = items[i];
      [...tabs.children].forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
      const lines = it.sql.split("\n"), m = it.mark;
      code.innerHTML = lines.map((l, k) => m && k === m[0] ? `<span class="nb">-- ${esc(m[1])}</span>\n<mark>${esc(l)}</mark>` : esc(l)).join("\n");
      say.innerHTML = (it.ok ? "<b>Correct.</b> Marked as solved." : `<b>Not yet.</b> ${it.msg}`) + "<small>What the checker said, recorded for this page.</small>";
    }
    items.forEach((it, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = it.label; b.setAttribute("aria-pressed", "false"); b.onclick = () => show(i); tabs.appendChild(b); });
    show(0);
  }

  // ================= retention: the poster's dissolving key, one cell per person =================
  function retentionSheet(D) {
    const Rt = D.retention, N = Rt.days, U = Rt.users, bit = (u, d) => (parseInt(Rt.bits[u][d >> 2], 16) >> (3 - (d & 3))) & 1;
    const lit = Array.from({ length: N }, (_, d) => { const a = new Uint8Array(U); for (let u = 0; u < U; u++) a[u] = bit(u, d); return a; });
    const sl = $("sq-day"), out = $("sq-dayout"), btn = $("sq-play"), gc = $("sq-people"), cc = $("sq-curve"), say = announcer($("sq-daylive"), 500);
    const sect = art.querySelector(".sq-ret"), imgs = { lt: new Image(), dk: new Image() };
    imgs.lt.src = sect.dataset.art; imgs.dk.src = head.dataset.artDark; imgs.lt.onload = imgs.dk.onload = () => grid.render();
    let day = 30, timer = 0, played = false;
    const SX = 1042, SY = 432, SW = 180, SH = 174, G = 20;   // the poster's pixel cap, cut into 20 by 20 cells
    const rr = rngOf(23), off = Array.from({ length: U }, () => { const a = rr(), b = rr(); return [(b - .5) * 1.6, Math.pow(a, 1.5)]; });   // fixed seeded places: sideways in cells, upwards as a share of the room above the key
    const geo = w => { const kw = w * .84, cell = kw / G, ch = cell * SH / SW; return { kw, cell, ch, kh: ch * G, kx: (w - kw) / 2, room: ch * 10.5 }; };
    const grid = stage(gc, {
      height: w => { const g = geo(w); return Math.round(g.kh + g.room + 24); },
      draw(g, w, h, c) {
        const img = light() ? imgs.lt : imgs.dk; if (!img.complete || !img.naturalWidth) return;
        const k = img.naturalWidth / 1400, { cell, ch, kh, kx } = geo(w), ky = h - kh - 14, L = lit[day];
        g.imageSmoothingEnabled = false;
        g.strokeStyle = c.spot; g.lineWidth = 6; g.strokeRect(kx - 14, ky - 14, G * cell + 28, kh + 28);   // the poster's frame, behind the pixels
        const cellAt = (u, x, y, a, z) => { g.globalAlpha = a; g.drawImage(img, (SX + (u % G) * SW / G) * k, (SY + Math.floor(u / G) * SH / G) * k, SW / G * k, SH / G * k, x, y, cell * z + .6, ch * z + .6); };
        for (let u = 0; u < U; u++) { if (!L[u]) continue; const x = kx + (u % G) * cell, y = ky + Math.floor(u / G) * ch; g.globalAlpha = .3; g.fillStyle = c.ink; g.fillRect(x, y, cell + .6, ch + .6); cellAt(u, x, y, 1, 1); }   // the tint keeps the pale highlights countable
        for (let u = 0; u < U; u++) {   // the others lift off and hang above the key
          if (L[u]) continue;
          const x = kx + (u % G) * cell + off[u][0] * cell, y = ky - 30 - ch * .5 - off[u][1] * (ky - 34 - ch * .5);
          cellAt(u, Math.max(2, Math.min(w - cell - 2, x)), Math.max(2, y), .92, .5);
        }
        g.globalAlpha = 1;
      },
    });
    const sp = rngOf(11);
    const dots = Array.from({ length: N }, () => Array.from({ length: 70 }, () => sp()));   // fixed grain, so it does not shimmer
    const curve = stage(cc, {
      draw(g, w, h, c) {
        const padL = 46, padB = 48, padT = 12, padR = 12, Wd = w - padL - padR, H = h - padB - padT;
        const X = d => padL + Wd * d / (N - 1), Y = v => padT + H * (1 - v / U);
        g.font = `400 13px ${c.mono}`; g.fillStyle = c.ink2; g.strokeStyle = c.line; g.lineWidth = 1; g.textBaseline = "middle"; g.textAlign = "right";
        [0, .5, 1].forEach(f => { const y = Y(f * U); g.beginPath(); g.moveTo(padL, y + .5); g.lineTo(w - padR, y + .5); g.stroke(); g.fillText(`${f * 100}%`, padL - 8, y); });
        g.textAlign = "center"; g.textBaseline = "top"; [0, 30, 60, 90].forEach(d => g.fillText(d, X(d), h - padB + 10));
        g.textAlign = "left"; g.fillText("days after signing up", padL, h - 18);
        g.fillStyle = c.ink;
        for (let d = 0; d <= day; d++) { const top = Y(Rt.curve[d]), base = Y(0), n = Math.round((base - top) / 5); for (let k = 0; k < n; k++) { const y = base - (k + dots[d][k % 70]) * 5; if (y > top) g.fillRect(X(d) - 1 + dots[d][(k * 7) % 70] * (Wd / (N - 1)), y, 1.6, 1.6); } }
        g.strokeStyle = c.ink; g.lineWidth = 1.5; g.beginPath(); for (let d = 0; d <= day; d++) { d ? g.lineTo(X(d), Y(Rt.curve[d])) : g.moveTo(X(d), Y(Rt.curve[d])); } g.stroke();
        g.strokeStyle = c.line; g.setLineDash([2, 4]); g.beginPath(); for (let d = day; d < N; d++) { d === day ? g.moveTo(X(d), Y(Rt.curve[d])) : g.lineTo(X(d), Y(Rt.curve[d])); } g.stroke(); g.setLineDash([]);
        g.strokeStyle = c.spot; g.lineWidth = 5; g.beginPath(); g.moveTo(X(day), Y(0)); g.lineTo(X(day), Y(Rt.curve[day])); g.stroke();
      },
    });
    const sentence = () => `${Rt.curve[day]} of ${U} opened the app on day ${day}, which is ${fmt(100 * Rt.curve[day] / U, 1)} per cent.`;
    function show() {
      sl.value = day; sl.setAttribute("aria-valuetext", `Day ${day}, ${Rt.curve[day]} of ${U}`);
      const n = Rt.curve[day];
      out.innerHTML = `<b>${n} of ${U}</b>opened the app on day ${day}, which is ${fmt(100 * n / U, 1)} per cent.`;
      grid.render(); curve.render();
    }
    function stop(quiet) { clearInterval(timer); if (timer && !quiet) say(sentence()); timer = 0; btn.textContent = "Play 90 days"; }
    function play(to) { stop(true); day = 0; show(); btn.textContent = "Stop"; timer = setInterval(() => { if (!grid.vis && !curve.vis) return; day++; if (day >= to) { day = to; stop(); } show(); }, to > 40 ? 80 : 110); played = true; }
    sl.oninput = () => { stop(true); day = +sl.value; show(); say(sentence()); };
    if (still.matches) btn.hidden = true; else btn.onclick = () => timer ? stop() : play(N - 1);
    grid.onvis = v => { if (v && !played && !still.matches) play(30); };
    show();
  }
})();
