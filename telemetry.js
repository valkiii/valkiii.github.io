// Crimson telemetry over the dot engine, kept to the minimum the references use: one fine crosshair on the form's
// focal core, four short hairline ticks at the form's edges, and a one-line readout tucked under the form
// (an HTML element, so it never sits on the artwork). Positions follow the engine with a slow, damped lag.
(function (root) {
  "use strict";
  const ruler = document.querySelector(".ruler");
  let edge = 0; const measureEdge = () => { edge = ruler ? ruler.getBoundingClientRect().left - 16 : 0; };
  addEventListener("resize", measureEdge); requestAnimationFrame(measureEdge);
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };
  const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

  function Telemetry(svg, readout, captions) {
    svg.setAttribute("aria-hidden", "true");
    const g = el("g", { class: "tm" }, svg);
    const cross = el("g", { class: "tm-cross" }, g);
    for (const [x1, y1, x2, y2] of [[-16, 0, -5, 0], [5, 0, 16, 0], [0, -16, 0, -5], [0, 5, 0, 16]]) el("line", { x1, y1, x2, y2 }, cross);
    el("circle", { r: 9, class: "ring" }, cross);
    const ticks = [0, 1, 2, 3].map(() => el("line", { class: "tm-tick" }, g));
    let s = null, last = 0, shown = null, text = "", tw = 0, vw = 0, vh = 0;
    const set = (n, a) => { for (const k in a) n.setAttribute(k, a[k].toFixed ? a[k].toFixed(1) : a[k]); };
    return function update(st) {
      const now = performance.now(), k = s ? 1 - Math.exp(-Math.min(.05, (now - last) / 1000) * 3) : 1; last = now;
      const want = [st.focal[0], st.focal[1], st.box[0][0], st.box[0][1], st.box[1][0], st.box[1][1]];
      if (!s) s = want.slice(); else for (let i = 0; i < 6; i++) s[i] += (want[i] - s[i]) * k;
      const [fx, fy, x0, y0, x1, y1] = s, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, L = 10;
      if (vw !== st.W || vh !== st.H) { vw = st.W; vh = st.H; svg.setAttribute("viewBox", `0 0 ${vw} ${vh}`); }
      cross.setAttribute("transform", `translate(${fx.toFixed(1)} ${fy.toFixed(1)})`);
      set(ticks[0], { x1: x0 - 14, y1: my, x2: x0 - 14 - L, y2: my }); set(ticks[1], { x1: x1 + 14, y1: my, x2: x1 + 14 + L, y2: my });
      set(ticks[2], { x1: mx, y1: y0 - 14, x2: mx, y2: y0 - 14 - L }); set(ticks[3], { x1: mx, y1: y1 + 14, x2: mx, y2: y1 + 14 + L });
      g.style.opacity = st.pending ? "0" : (st.u < 1 ? (.25 + .75 * Math.abs(st.u * 2 - 1)).toFixed(2) : "1");
      if (readout) {
        if (shown !== st.key) { shown = st.key; readout.dataset.cap = captions[st.index] || ""; }
        const t = st.pending ? `${readout.dataset.cap}  ·  plate in preparation`
          : `${readout.dataset.cap}  ·  x ${(fx / st.W).toFixed(3)}  y ${(fy / st.H).toFixed(3)}  ·  ${fmt(st.count)} pts`;
        if (t !== text) { text = t; readout.textContent = t; tw = readout.offsetWidth; }  // touch the DOM only on change
        const w = tw;
        readout.style.transform = `translate(${Math.max(24, Math.min((edge > st.W / 2 ? edge : st.W - 24) - w, mx - w / 2)).toFixed(0)}px, ${Math.min(st.H - 34, y1 + 40).toFixed(0)}px)`;
      }
    };
  }
  root.MonographTelemetry = Telemetry;
})(window);
