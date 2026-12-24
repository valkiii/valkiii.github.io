/* Turns the books. One open book at a time in the spines view; in the covers view all are turned and a click only shows the details. */
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const books = $$(".bk"), info = $(".bks-info"), shelves = $$(".bks-shelf");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let view = "spines", cur = null;
  const btn = b => b.firstElementChild;
  function paint() {
    books.forEach(b => { b.classList.toggle("open", view === "covers" || b === cur); btn(b).setAttribute("aria-expanded", b === cur); });
    info.hidden = !cur;
    if (!cur) return;
    // the details go under the row of shelves the book stands in (two small shelves can share a row)
    const top = cur.closest(".bks-shelf").offsetTop, row = shelves.filter(s => Math.abs(s.offsetTop - top) < 4), last = row[row.length - 1];
    if (last.nextElementSibling !== info) last.after(info);
    const d = btn(cur).dataset, put = (s, v) => { const e = info.querySelector(s); e.querySelector("dd").textContent = v; e.hidden = !v; };
    info.querySelector("h3").textContent = d.title; put(".d-a", d.author); put(".d-s", d.status); put(".d-h", d.shelf === d.status ? "" : d.shelf);
    info.querySelector(".d-n").textContent = d.note;
    const a = info.querySelector(".b-link"); a.hidden = !d.link; if (d.link) a.href = d.link;
  }
  // bring the opened book into view once the shelf has made room for it
  const reveal = () => setTimeout(() => { if (!cur) return; const scroll = cur.closest(".bks-scroll"), a = cur.getBoundingClientRect(), s = scroll.getBoundingClientRect(), behavior = still ? "auto" : "smooth";
    scroll.scrollBy({ left: a.left + a.width / 2 - s.left - s.width / 2, behavior });
    const low = Math.min(info.getBoundingClientRect().bottom - innerHeight, a.top - 90); if (low > 0) scrollBy({ top: low, behavior }); }, still ? 0 : 420);
  const open = b => { cur = b; paint(); if (b) reveal(); };
  books.forEach(b => btn(b).addEventListener("click", () => open(b === cur ? null : b)));
  const go = n => open(books[(books.indexOf(cur) + n + books.length) % books.length]);
  $(".b-prev").onclick = () => go(-1); $(".b-next").onclick = () => go(1);
  const close = () => { const b = cur; open(null); if (b) btn(b).focus({ preventScroll: true }); };
  $(".b-close").onclick = close;
  $(".bks").addEventListener("keydown", e => {
    if (e.key === "Escape" && cur) close();
    const at = books.findIndex(b => btn(b) === document.activeElement);
    if (at >= 0 && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); btn(books[(at + (e.key === "ArrowRight" ? 1 : -1) + books.length) % books.length]).focus(); }
  });
  const press = (all, b) => all.forEach(x => x.setAttribute("aria-pressed", x === b));
  const views = $$(".bks-view button");
  views.forEach(v => v.onclick = () => { press(views, v); view = v.dataset.view; paint(); });
})();
