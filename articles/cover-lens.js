/* The square on the cover: it follows the pointer and breaks whatever lies under it into pixels, as printed on the poster.
   `lens: x y w h` in projects.yaml is the square's place on the poster, in art pixels; it reaches the figure as data-lens-home.
   The art itself has no printed square (tools/cover_square.py). Heartbeat keeps its own clean art in data-lens / data-lens-dark. */
(() => {
  const head = document.querySelector(".cv"), fig = head && head.querySelector(".cv-art"), place = fig && (head.dataset.lensHome || fig.dataset.lensHome);
  if (!place) return;
  const [hx, hy, LW, LH] = place.split(" ").map(Number), CELL = 7;
  const cv = document.createElement("canvas"), g = cv.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  cv.className = "lens"; cv.setAttribute("aria-hidden", "true");
  const rnd = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const home = { x: hx + LW / 2, y: hy + LH / 2 }, pos = { ...home }, to = { ...home }, prints = {};
  let art = null, raf = 0;

  // the art once, reduced to one colour per cell
  const load = src => prints[src] || (prints[src] = new Promise((ok, no) => {
    const im = new Image(); im.onerror = no;
    im.onload = () => {
      const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement("canvas"); c.width = W; c.height = H;
      const q = c.getContext("2d"); q.drawImage(im, 0, 0);
      const d = q.getImageData(0, 0, W, H).data, nx = Math.ceil(W / CELL), ny = Math.ceil(H / CELL), cells = new Float32Array(nx * ny * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, a = d[s + 3] / 255, o = ((y / CELL | 0) * nx + (x / CELL | 0)) * 4; cells[o] += d[s] * a; cells[o + 1] += d[s + 1] * a; cells[o + 2] += d[s + 2] * a; cells[o + 3] += a; }
      ok({ im, W, H, nx, ny, cells });
    };
    im.src = src;
  }));

  function draw() {
    const { im, W, H, nx, ny, cells } = art, x0 = pos.x - LW / 2, y0 = pos.y - LH / 2, k = cv.width / W;
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H); g.clearRect(x0, y0, LW, LH);
    for (let j = Math.max(0, Math.floor(y0 / CELL)); j < Math.min(ny, (y0 + LH) / CELL); j++) for (let i = Math.max(0, Math.floor(x0 / CELL)); i < Math.min(nx, (x0 + LW) / CELL); i++) {
      const o = (j * nx + i) * 4, a = cells[o + 3], cover = a / (CELL * CELL), x = i * CELL, y = j * CELL;
      if (cover < .13 || x < x0 || y < y0 || x + CELL > x0 + LW || y + CELL > y0 + LH) continue;
      g.fillStyle = `rgb(${cells[o] / a | 0},${cells[o + 1] / a | 0},${cells[o + 2] / a | 0})`;
      const z = cover > .6 ? CELL : 4 + 2 * Math.min(1, cover * 2);
      g.fillRect(x + (CELL - z) / 2, y + (CELL - z) / 2, z, z);
      // towards its upper right the square lets go of a few pixels; they may leave it
      const far = (x - x0) / LW + 1 - (y - y0) / LH;
      if (rnd(i, j, 1) < .1 * Math.max(0, far - .8)) { const s = 20 + 110 * rnd(i, j, 2), t = -.2 - 1.2 * rnd(i, j, 3); g.fillRect(x + Math.cos(t) * s, y + Math.sin(t) * s, 5.5, 5.5); }
    }
    g.strokeStyle = getComputedStyle(fig).color; g.globalAlpha = .6; g.lineWidth = 2; g.strokeRect(x0, y0, LW, LH); g.globalAlpha = 1;
  }
  function step() {
    const dx = to.x - pos.x, dy = to.y - pos.y, rest = Math.hypot(dx, dy) < .5;
    const e = rest || still ? 1 : .16; pos.x += dx * e; pos.y += dy * e;
    draw(); raf = e === 1 ? 0 : requestAnimationFrame(step);
  }
  const wake = () => { if (art && !raf) raf = requestAnimationFrame(step); };
  function size() { const b = fig.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr); wake(); }
  function theme() {
    const light = document.documentElement.dataset.theme === "light", src = (light ? head.dataset.lens : head.dataset.lensDark) || fig.querySelector(light ? "img.lt" : "img.dk").src;
    load(src).then(a => { art = a; if (!cv.isConnected) { fig.append(cv); fig.classList.add("lens-on"); new ResizeObserver(size).observe(fig); } wake(); }, () => {});
  }
  // the headline lies over part of the art, so the whole cover listens
  const follow = e => {
    if (!art) return;
    const b = fig.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * art.W, y = (e.clientY - b.top) / b.height * art.H;
    const inside = x > -60 && x < art.W + 60 && y > -60 && y < art.H + 60;
    to.x = inside ? Math.max(LW / 2, Math.min(art.W - LW / 2, x)) : home.x; to.y = inside ? Math.max(LH / 2, Math.min(art.H - LH / 2, y)) : home.y; wake();
  };
  head.addEventListener("pointermove", follow); head.addEventListener("pointerdown", follow);
  head.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { Object.assign(to, home); wake(); } });
  document.addEventListener("themechange", theme); (window.requestIdleCallback || setTimeout)(theme);
})();
