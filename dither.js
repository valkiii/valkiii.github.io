/* Hybrid image (variant B): the crisp grayscale photo stays; a 1-bit rendering of it sits on top inside a rectangular
   crop zone framed by a crimson hairline. Hover (or keyboard focus on the surrounding link) sweeps the zone open.
   Markup: any element with data-dither="bayer" (ordered dither, 8x8 Bayer) or "halftone" (dot matrix) that holds an <img>.
   Same-origin images only (a cross-origin one would taint the canvas): those are left as they are. */
(() => {
  const els = [...document.querySelectorAll("[data-dither]")];
  if (!els.length) return;
  const B8 = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
  // crop zones as CSS inset (top right bottom left, %): half clean / half bitmap, a window, a band
  const ZONES = ["0 0 0 50%", "14% 10% 22% 38%", "0 50% 0 0", "48% 0 0 0", "10% 30% 34% 12%"];
  // colours follow the theme: bone dots on charcoal (x-ray), carbon dots on paper, sized by darkness on paper
  let INK, BG, PAPER;
  const theme = () => { const cs = getComputedStyle(document.documentElement), hx = v => { v = v.trim().replace("#", ""); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)); };
    INK = hx(cs.getPropertyValue("--ink") || "#DEDCD6"); BG = hx(cs.getPropertyValue("--bg") || "#161618"); PAPER = document.documentElement.dataset.theme === "light"; };
  theme();
  // seeded noise, so a resize redraws the same grain: the bitmap should look printed, not computed
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // luminance of the image drawn as object-fit: cover into a w x h grid, contrast-stretched to 0..1
  const sample = (img, w, h) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true });
    const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
    x.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);   // throws on a tainted canvas
    let lo = 1, hi = 0;
    for (let i = 0; i < L.length; i++) { const v = (d[4 * i] * .299 + d[4 * i + 1] * .587 + d[4 * i + 2] * .114) / 255; L[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const r = hi - lo || 1;
    for (let i = 0; i < L.length; i++) L[i] = (L[i] - lo) / r;
    return L;
  };

  const render = (el, img, cv, seed) => {
    const rnd = rng(seed);
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H || !img.naturalWidth) return;
    const ctx = cv.getContext("2d");
    if (el.dataset.dither === "halftone") {
      const dpr = Math.min(devicePixelRatio || 1, 2), step = 7, cols = Math.ceil(W / step), rows = Math.ceil(H / step);
      const L = sample(img, cols, rows);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = `rgb(${BG})`; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgb(${INK})`;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const v = (PAPER ? 1 - L[y * cols + x] : L[y * cols + x]) + (rnd() - .5) * .28;   // ink spread: sizes wobble, a few dots drop out or stray
        const r = step * .5 * Math.sqrt(Math.max(0, v)) * (.75 + rnd() * .4);
        if (r > .55 && rnd() > .04) { ctx.beginPath(); ctx.arc(x * step + step / 2 + (rnd() - .5) * 1.6, y * step + step / 2 + (rnd() - .5) * 1.6, r, 0, 6.2832); ctx.fill(); }
        else if (rnd() < .012) { ctx.fillRect(x * step + rnd() * step, y * step + rnd() * step, 1, 1); }
      }
    } else {
      const cell = 3, w = Math.ceil(W / cell), h = Math.ceil(H / cell);   // one canvas pixel per cell; CSS scales it up pixelated
      const L = sample(img, w, h);
      cv.width = w; cv.height = h;
      const out = ctx.createImageData(w, h), o = out.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, on = (PAPER ? 1 - L[i] : L[i]) + (rnd() - .5) * .22 > (B8[(y & 7) * 8 + (x & 7)] + .5) / 64;
        o[4 * i] = on ? INK[0] : BG[0]; o[4 * i + 1] = on ? INK[1] : BG[1]; o[4 * i + 2] = on ? INK[2] : BG[2]; o[4 * i + 3] = 255;
      }
      ctx.putImageData(out, 0, 0);
    }
  };

  const ro = "ResizeObserver" in window ? new ResizeObserver(es => es.forEach(e => e.target._dz && e.target._dz())) : null;
  els.forEach((el, n) => {
    const img = el.querySelector("img");
    if (!img) return;
    try { if (new URL(img.getAttribute("src"), location.href).origin !== location.origin) return; } catch (e) { return; }
    const cv = document.createElement("canvas"), fr = document.createElement("i");
    cv.className = "dz"; fr.className = "dz-frame";
    cv.setAttribute("aria-hidden", "true"); fr.setAttribute("aria-hidden", "true");
    fr.dataset.tag = (el.dataset.dither === "halftone" ? "HT" : "PX") + String(n + 1).padStart(2, "0");
    el.style.setProperty("--zone", ZONES[n % ZONES.length]);
    let raf = 0;
    el._dz = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      try { render(el, img, cv, n + 1); el.classList.add("dz-on"); }
      catch (e) { cv.remove(); fr.remove(); ro && ro.unobserve(el); delete el._dz; }   // tainted or undecodable: keep the plain photo
    }); };
    el.append(cv, fr);
    if (img.complete && img.naturalWidth) el._dz(); else img.addEventListener("load", () => el._dz && el._dz(), { once: true });
    ro ? ro.observe(el) : addEventListener("resize", () => el._dz && el._dz());
  });
  document.addEventListener("themechange", () => { theme(); els.forEach(el => el._dz && el._dz()); });
})();
