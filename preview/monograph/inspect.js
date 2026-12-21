/* Inspection window. Wraps an <img>: the whole picture is shown processed (an x-ray scan or a heavy blur), and one
   crisp 1px rectangle shows the sharp original inside it. The rectangle glides after a mouse (damped, frame-rate
   independent), can be dragged with a finger or pen, and drifts slowly around a resting spot when nobody touches it.
   With reduced motion it simply rests. The <img> stays the real, alt-texted element; the processed copy is decorative.

   Inspect(img, { mode: 'xray' | 'blur', w: .34, h: .42, rest: [x, y], ease: 6, track: element, tag, note, cross })
     w, h and rest are fractions of the picture; ease is the follow speed per second; track receives the mouse;
     tag / note are the window's corner labels (text), cross draws a thin + inside it.
   Inspect.annotate(box, { name, slug, n }) adds the hairline specimen graph (tags, vertices, coordinates). */
(() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const live = new Set();
  let raf = 0, last = 0;
  const tick = now => {
    const dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now;
    live.forEach(it => it.step(dt, now / 1000));
    raf = live.size ? requestAnimationFrame(tick) : 0;
    if (!raf) last = 0;
  };
  const wake = () => { if (!raf && !still && live.size) raf = requestAnimationFrame(tick); };
  const seen = new IntersectionObserver(es => es.forEach(e => {
    const it = e.target._ix;
    if (e.isIntersecting) { it.prepare(); if (!still) { live.add(it); wake(); } } else live.delete(it);
  }), { rootMargin: "300px 0px" });

  // the x-ray: grey, inverted when the photo is mostly light, plus a Sobel edge pass blurred into a silver glow
  function xray(img, cv) {
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = cv.width = Math.max(1, Math.round(img.naturalWidth * k)), h = cv.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
    let d;
    try { d = ctx.getImageData(0, 0, w, h); } catch (e) { return false; } // cross-origin picture: leave it plain
    const p = d.data, n = w * h, L = new Float32Array(n), E = new Float32Array(n), G = new Float32Array(n), C = new Float32Array(h);
    let mean = 0;
    for (let i = 0; i < n; i++) { L[i] = (.2126 * p[4 * i] + .7152 * p[4 * i + 1] + .0722 * p[4 * i + 2]) / 255; mean += L[i]; }
    const inv = mean / n > .45;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, a = L[i - w - 1], b = L[i - w], c = L[i - w + 1], l = L[i - 1], r = L[i + 1], f = L[i + w - 1], g = L[i + w], q = L[i + w + 1];
      E[i] = Math.min(1, Math.hypot(c + 2 * r + q - a - 2 * l - f, f + 2 * g + q - a - 2 * b - c) * 1.5);
    }
    // glow: a box blur of the edges, horizontal then vertical (radius 3)
    const R = 3, s = 1 / (2 * R + 1);
    for (let y = 0; y < h; y++) { let acc = 0; for (let x = -R; x < w; x++) { if (x + R < w) acc += E[y * w + x + R]; if (x - R - 1 >= 0) acc -= E[y * w + x - R - 1]; if (x >= 0) G[y * w + x] = acc * s; } }
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) C[y] = G[y * w + x];
      let acc = 0;
      for (let y = -R; y < h; y++) { if (y + R < h) acc += C[y + R]; if (y - R - 1 >= 0) acc -= C[y - R - 1]; if (y >= 0) G[y * w + x] = acc * s; }
    }
    for (let i = 0; i < n; i++) {
      const v = Math.min(1, Math.pow(inv ? 1 - L[i] : L[i], 1.35) * .7 + E[i] * .75 + G[i] * 1.1);
      p[4 * i] = v * 232; p[4 * i + 1] = v * 237; p[4 * i + 2] = v * 244; p[4 * i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
    return true;
  }

  function Inspect(img, o = {}) {
    if (!img || img.closest(".ix")) return null;
    const mode = o.mode || "xray", fw = o.w || .34, fh = o.h || .42, rest = o.rest || [.56, .3], speed = o.ease || 6;
    const box = document.createElement("span");
    box.className = "ix ix-" + mode;
    img.before(box); box.append(img);
    img.classList.add("ix-sharp");
    const base = mode === "blur" ? new Image() : document.createElement("canvas");
    base.className = "ix-base"; base.setAttribute("aria-hidden", "true");
    if (mode === "blur") base.alt = "";
    box.prepend(base);
    const win = document.createElement("span");
    win.className = "ix-win"; win.setAttribute("aria-hidden", "true");
    win.innerHTML = (o.tag ? `<span class="ix-l">${esc(o.tag)}</span>` : "") + (o.note ? `<span class="ix-r">${esc(o.note)}</span>` : "") +
      (o.cross ? '<i class="ix-cross"></i>' : "") + '<span class="ix-xy"></span>';
    box.append(win);
    const xy = win.querySelector(".ix-xy"), track = o.track || box;

    let W = 0, H = 0, w = 0, h = 0, x = 0, y = 0, tx = 0, ty = 0, mouse = false, drag = null, quiet = -1e9, ready = false, prepared = false, lx = -1, ly = -1;
    const clampT = () => { tx = Math.max(0, Math.min(W - w, tx)); ty = Math.max(0, Math.min(H - h, ty)); };
    const render = force => {
      if (!force && Math.abs(x - lx) < .05 && Math.abs(y - ly) < .05) return;
      lx = x; ly = y;
      win.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
      if (ready) img.style.clipPath = `inset(${y.toFixed(2)}px ${(W - x - w).toFixed(2)}px ${(H - y - h).toFixed(2)}px ${x.toFixed(2)}px)`;
      if (W) xy.textContent = ((x + w / 2) / W).toFixed(3) + " · " + ((y + h / 2) / H).toFixed(3);
    };
    const size = () => {
      W = box.clientWidth; H = box.clientHeight;
      w = Math.max(56, Math.round(W * fw)); h = Math.max(72, Math.round(H * fh));
      win.style.width = w + "px"; win.style.height = h + "px";
      if (!mouse && !drag) { tx = W * rest[0] - w / 2; ty = H * rest[1] - h / 2; }
      clampT(); if (still || !ready) { x = tx; y = ty; } render(true);
    };
    const it = {
      prepare() {
        if (prepared) return; prepared = true;
        const go = () => {
          if (mode === "blur") { base.src = img.currentSrc || img.src; ready = true; }
          else ready = xray(img, base);
          box.classList.toggle("ix-ready", ready); size();
        };
        img.complete && img.naturalWidth ? go() : img.addEventListener("load", go, { once: true });
      },
      step(dt, t) {
        if (!ready || box.closest(".frame:not(.on)")) return;
        let k = speed;
        if (!mouse && !drag && t - quiet > 2.5) { // idle: a slow Lissajous drift around the resting spot
          tx = W * (rest[0] + .07 * Math.sin(t * .23)) - w / 2; ty = H * (rest[1] + .05 * Math.sin(t * .17 + 1.3)) - h / 2; clampT(); k = speed * .3;
        }
        const a = 1 - Math.exp(-k * dt);
        x += (tx - x) * a; y += (ty - y) * a;
        render(false);
      },
    };
    box._ix = it;
    const at = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    if (!still) {
      track.addEventListener("pointermove", e => {
        if (e.pointerType !== "mouse" || drag) return;
        const [px, py] = at(e);
        mouse = px >= 0 && py >= 0 && px <= W && py <= H;
        if (mouse) { tx = px - w / 2; ty = py - h / 2; clampT(); quiet = performance.now() / 1000; }
      });
      track.addEventListener("pointerleave", () => { mouse = false; });
    }
    // touch and pen: drag the window itself (only the window blocks scrolling; the rest of the picture scrolls)
    win.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse") return;
      const [px, py] = at(e); drag = [px - x, py - y]; win.setPointerCapture(e.pointerId); win.classList.add("held");
    });
    win.addEventListener("pointermove", e => {
      if (!drag) return;
      const [px, py] = at(e); tx = px - drag[0]; ty = py - drag[1]; clampT(); quiet = performance.now() / 1000;
      if (still) { x = tx; y = ty; render(true); }
    });
    const drop = () => { drag = null; win.classList.remove("held"); quiet = performance.now() / 1000; };
    win.addEventListener("pointerup", drop); win.addEventListener("pointercancel", drop);
    new ResizeObserver(size).observe(box);
    seen.observe(box);
    return box;
  }

  // the specimen graph: file-tag boxes and coordinates joined by hairlines to hollow vertices on the picture
  const seed = s => { let v = 2166136261; for (const c of s) v = Math.imul(v ^ c.charCodeAt(0), 16777619); return () => (((v = Math.imul(v ^ (v >>> 15), 2246822507) ^ 0x9e3779b9) >>> 0) % 100000) / 100000; };
  Inspect.annotate = (box, o) => {
    const r = seed(o.name + o.slug), num = () => (r() * 2600 - 400).toFixed(2 + (r() * 3 | 0)).replace(".", r() > .5 ? "." : ",");
    const ext = (o.name.match(/\.\w+$/) || [".img"])[0];
    const tags = [[o.name, "file"], [".xray", ""], ["object." + o.slug, "obj"], [num(), "num"], ["xray.effect", "mute"], [ext, ""], ["not.found", "mute"], [num(), "num"]].slice(0, o.n || 8);
    // slots around the edge of the picture (fractions), jittered a little per picture
    const slots = [[.04, .05], [.72, -.03], [1.02, .26], [.86, .58], [-.04, .44], [.08, .86], [.6, 1.02], [.38, .16]];
    const P = v => (v * 100).toFixed(1) + "%";
    let svg = "", html = "", prev = null;
    tags.forEach(([t, k], i) => {
      const ax = slots[i][0] + (r() - .5) * .08, ay = slots[i][1] + (r() - .5) * .08;
      const vx = .2 + r() * .6, vy = .2 + r() * .6; // the vertex on the specimen this tag points at
      svg += `<line x1="${P(ax)}" y1="${P(ay)}" x2="${P(vx)}" y2="${P(vy)}"/>`;
      if (prev && i % 3) svg += `<line x1="${P(prev[0])}" y1="${P(prev[1])}" x2="${P(ax)}" y2="${P(ay)}"/>`;
      svg += `<circle cx="${P(ax)}" cy="${P(ay)}" r="3.5"/><circle cx="${P(vx)}" cy="${P(vy)}" r="3.5"${i === 1 || i === 4 ? ' class="hot"' : ""}/>`;
      html += `<span class="ix-tag ${k}${ax > .6 ? " flip" : ""}" style="left:${P(ax)};top:${P(ay)};--i:${i}">${esc(t)}</span>`;
      prev = [ax, ay];
    });
    const ann = document.createElement("span");
    ann.className = "ix-ann"; ann.setAttribute("aria-hidden", "true");
    ann.innerHTML = `<svg>${svg}</svg>${html}`;
    box.append(ann);
  };
  window.Inspect = Inspect;
})();
