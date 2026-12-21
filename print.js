/* Print treatments for the story pages.
   canvas[data-print=src]: the photo as a coarse 45° newsprint halftone (one per page, photos only).
   svg[data-mesh=seed]: a thin network laid over the cover, each node joined to its three nearest. */
(() => {
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

  function halftone(cv, img) {
    const w = cv.clientWidth, h = Math.round(Math.min(w * img.naturalHeight / img.naturalWidth, w * .5)), dpr = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + "px";
    const S = document.createElement("canvas"), sx = S.getContext("2d", { willReadFrequently: true });
    S.width = Math.ceil(w / 2); S.height = Math.ceil(h / 2);
    const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(S.width / iw, S.height / ih);   // cover crop, kept high: faces sit in the upper part of a photo
    sx.drawImage(img, (iw - S.width / k) / 2, (ih - S.height / k) * .2, S.width / k, S.height / k, 0, 0, S.width, S.height);
    let d; try { d = sx.getImageData(0, 0, S.width, S.height).data; } catch { return; }   // a cross-origin image taints the canvas
    let lo = 1, hi = 0; for (let i = 0; i < d.length; i += 16) { const v = (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const paper = document.documentElement.dataset.theme === "light", lum = (x, y) => {
      const i = 4 * (Math.min(S.height - 1, Math.max(0, y >> 1)) * S.width + Math.min(S.width - 1, Math.max(0, x >> 1)));
      const v = ((d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255 - lo) / (hi - lo || 1); return paper ? v : 1 - v; };   // x-ray: light ink, so dots grow with brightness
    const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = css("--bg"); x.fillRect(0, 0, w, h); x.fillStyle = css("--ink");
    const C = Math.max(6, w / 120), a = Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a), R = Math.hypot(w, h);
    for (let u = -R; u < R; u += C) for (let v = -R; v < R; v += C) {   // walk the rotated grid
      const px = w / 2 + u * ca - v * sa, py = h / 2 + u * sa + v * ca;
      if (px < -C || py < -C || px > w + C || py > h + C) continue;
      const L = Math.pow(lum(px | 0, py | 0), 1.15), r = C * .62 * Math.sqrt(1 - L);   // darker = bigger ink dot
      if (r > .35) { x.beginPath(); x.arc(px, py, r, 0, 6.2832); x.fill(); }
    }
  }
  document.querySelectorAll("canvas[data-print]").forEach(cv => {
    const img = new Image(); img.src = cv.dataset.print;
    const draw = () => img.complete && img.naturalWidth && halftone(cv, img);
    let t; img.onload = draw; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 150); }); document.addEventListener("themechange", draw);
  });

  document.querySelectorAll("svg[data-mesh]").forEach(svg => {
    const r = rng(hash(svg.dataset.mesh)), P = [];
    for (let i = 0; i < 46; i++) { const t = r() * 6.2832, k = Math.sqrt(r()); P.push([50 + 40 * k * Math.cos(t), 50 + 38 * k * Math.sin(t)]); }
    svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("preserveAspectRatio", "none");
    const seen = new Set(); let lines = "", nodes = "";
    P.forEach((p, i) => {
      P.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1]), j]).sort((a, b) => a[0] - b[0]).slice(1, 4).forEach(([, j]) => {
        const key = Math.min(i, j) + "-" + Math.max(i, j); if (seen.has(key)) return; seen.add(key);
        lines += `M${p[0].toFixed(2)} ${p[1].toFixed(2)}L${P[j][0].toFixed(2)} ${P[j][1].toFixed(2)}`; });
      if (r() < .18) nodes += `<rect x="${(p[0] - .5).toFixed(2)}" y="${(p[1] - .7).toFixed(2)}" width="1" height="1.4"/>`;
    });
    svg.innerHTML = `<path d="${lines}"/>${nodes}`;
  });
})();
