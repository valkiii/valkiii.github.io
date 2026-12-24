// sqlsprint: SQLite off the page's own thread, so a query that never ends cannot freeze the tab. The page stops it with terminate().
// The tables are built from sqlsprint-rows.json, a small invented data set made once, offline.
const P = new URL(location).searchParams;
importScripts(P.get("s"));
(() => {
  let SQL, db, rows;
  const ds = [], day = n => ds[n] || (ds[n] = new Date(Date.parse(rows.base + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10));
  function build() {
    const d = new SQL.Database(), U = rows.users, T = rows.tx, S = rows.subs, cat = rows.categories;
    d.run(`CREATE TABLE users (user_id INTEGER PRIMARY KEY, signup_date TEXT, country TEXT, channel TEXT);
CREATE TABLE transactions (transaction_id INTEGER PRIMARY KEY, user_id INTEGER, txn_date TEXT, direction TEXT, amount REAL, category TEXT);
CREATE TABLE subscriptions (subscription_id INTEGER PRIMARY KEY, user_id INTEGER, plan TEXT, monthly_price REAL, started_at TEXT, cancelled_at TEXT);`);
    d.run("BEGIN");
    let st = d.prepare("INSERT INTO users VALUES (?,?,?,?)");
    U.signup.forEach((s, i) => st.run([i + 1, day(s), U.country[i] ? "US" : "UK", U.channel[i] < 0 ? null : rows.channels[U.channel[i]]])); st.free();
    st = d.prepare("INSERT INTO transactions (user_id, txn_date, direction, amount, category) VALUES (?,?,?,?,?)");
    let t = 0; T.u.forEach((u, i) => { t += T.day[i]; const c = cat[T.cat[i]]; st.run([u, day(t), c === "salary" || c === "transfer" ? "credit" : "debit", T.cents[i] / 100, c]); }); st.free();
    st = d.prepare("INSERT INTO subscriptions (user_id, plan, monthly_price, started_at, cancelled_at) VALUES (?,?,?,?,?)");
    S.u.forEach((u, i) => st.run([u, rows.plans[S.plan[i]][0], rows.plans[S.plan[i]][1], day(S.start[i]), S.end[i] < 0 ? null : day(S.end[i])])); st.free();
    d.run("COMMIT");
    return d;
  }
  function run(sql, max) {
    const out = { cols: [], rows: [], more: false }; let st = null;
    try {
      for (st of db.iterateStatements(sql)) {
        const cols = st.getColumnNames();
        if (!cols.length) { st.step(); continue; }
        out.cols = cols; out.rows = []; out.more = false;
        while (st.step()) { if (out.rows.length >= max) { out.more = true; break; } out.rows.push(st.get()); }
      }
    } catch (e) { if (st) { try { st.free(); } catch (e2) { /* already freed */ } } throw e; }   // a failed statement would otherwise block the next one
    return out;
  }
  const clip = v => v instanceof Uint8Array ? `[${v.length} bytes]` : typeof v === "string" && v.length > 120 ? v.slice(0, 120) + "\u2026" : v;
  const jobs = {
    run({ sql }) { const t = performance.now(), r = run(sql, 200); r.ms = performance.now() - t; r.rows = r.rows.map(x => x.map(clip)); return r; },
    reset() { db.close(); db = build(); return null; },
  };
  const ready = (async () => {
    SQL = await initSqlJs({ locateFile: () => P.get("wasm") });
    const r = await fetch(P.get("rows")); if (!r.ok) throw new Error("rows " + r.status);
    rows = await r.json(); db = build(); postMessage({ ready: true });
  })().catch(e => postMessage({ ready: false, error: String(e.message || e) }));
  onmessage = async ({ data }) => {
    await ready;
    if (!db) return;
    try { postMessage({ id: data.id, out: jobs[data.job](data) }); } catch (e) { postMessage({ id: data.id, error: String(e.message || e) }); }
  };
})();
