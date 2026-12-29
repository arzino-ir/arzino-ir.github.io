// Arzino accounts server: Cloudflare Worker + D1 (binding name: DB)
// Settings needed: ADMIN_PHONE (like 09121234567) and ADMIN_CODE (a secret only the owner knows).
const ORIGINS = ["https://amiralisaadatzade.github.io", "https://arzino-ir.github.io"];
const DAY = 864e5, SESSION = 30 * DAY;
let ready = false;

async function setup(db) {
  if (ready) return;
  await db.batch([
    "CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, seen INTEGER NOT NULL, fails INTEGER NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 0, secq INTEGER, secsalt TEXT, sechash TEXT, afails INTEGER NOT NULL DEFAULT 0, alocked INTEGER NOT NULL DEFAULT 0, sec TEXT, pick TEXT, pickat INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL, expires INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS visits(day TEXT PRIMARY KEY, n INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS mine(vid TEXT PRIMARY KEY)",
    "CREATE TABLE IF NOT EXISTS hits(k TEXT PRIMARY KEY, n INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, user INTEGER NOT NULL, text TEXT NOT NULL, reply TEXT, created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, vid TEXT NOT NULL, user INTEGER, device TEXT, browser TEXT, country TEXT, src TEXT)"
  ].map(q => db.prepare(q)));
  ready = true;
}
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const tehranDay = t => new Date(t + 126e5).toISOString().slice(0, 10);
const isPhone = p => typeof p === "string" && /^09\d{9}$/.test(p);
const isKey = k => typeof k === "string" && /^[0-9a-f]{64}$/.test(k);
class Fail extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

// stops one address from trying too often
async function limit(env, req, what, max) {
  const k = what + "|" + tehranDay(Date.now()) + "|" + await sha(req.headers.get("CF-Connecting-IP") || "?");
  const row = await env.DB.prepare("INSERT INTO hits VALUES(?,1) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n").bind(k).first();
  if (row.n > max) throw new Fail(429, "slow");
}
async function newSession(env, user) {
  const token = rand(32);
  await env.DB.prepare("DELETE FROM sessions WHERE expires<?").bind(Date.now()).run();
  await env.DB.prepare("INSERT INTO sessions VALUES(?,?,?)").bind(await sha(token), user.id, Date.now() + SESSION).run();
  return {token, ...profile(env, user)};
}
const isAdmin = (env, u) => u.phone === env.ADMIN_PHONE;
const deviceOf = a => /iPhone/.test(a) ? "آیفون" : /iPad/.test(a) ? "آیپد" : /Android/.test(a) ? "اندروید" : /Windows/.test(a) ? "ویندوز" : /Mac OS/.test(a) ? "مک" : /Linux/.test(a) ? "لینوکس" : "نامشخص";
const browserOf = a => /Telegram/i.test(a) ? "تلگرام" : /Instagram/.test(a) ? "اینستاگرام" : /SamsungBrowser/.test(a) ? "سامسونگ" : /Edg/.test(a) ? "Edge" : /OPR|Opera/.test(a) ? "Opera" : /Firefox|FxiOS/.test(a) ? "Firefox" : /Chrome|CriOS/.test(a) ? "Chrome" : /Safari/.test(a) ? "Safari" : "نامشخص";
// Counts people, not page loads: one row per person per Tehran day, kept for 30 days; no IP address is stored.
// The site owner's own devices are never counted, even after signing out on them.
async function record(env, req, body) {
  const vid = body.vid, now = Date.now();
  if (typeof vid !== "string" || !/^[0-9a-f]{8}$/.test(vid)) return;
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  const u = token ? await env.DB.prepare("SELECT u.id, u.phone FROM users u JOIN sessions s ON s.user=u.id WHERE s.token=? AND s.expires>?").bind(await sha(token), now).first() : null;
  const owner = !!u && isAdmin(env, u);
  if (owner) await env.DB.prepare("INSERT INTO mine VALUES(?) ON CONFLICT(vid) DO NOTHING").bind(vid).run();
  if (owner || await env.DB.prepare("SELECT vid FROM mine WHERE vid=?").bind(vid).first()) return forget(env, vid, owner ? u.id : -1);
  const day = tehranDay(now), start = Date.parse(day + "T00:00:00Z") - 126e5;
  const seen = await env.DB.prepare("SELECT id FROM log WHERE ts>=? AND (vid=? OR user=?) LIMIT 1").bind(start, vid, u ? u.id : -1).first();
  if (seen) {
    if (u) await env.DB.prepare("UPDATE log SET user=? WHERE id=?").bind(u.id, seen.id).run();
    return;
  }
  const ua = req.headers.get("User-Agent") || "";
  await env.DB.batch([
    env.DB.prepare("DELETE FROM log WHERE ts<?").bind(now - 30 * DAY),
    env.DB.prepare("INSERT INTO log(ts,vid,user,device,browser,country,src) VALUES(?,?,?,?,?,?,?)")
      .bind(now, vid, u ? u.id : null, deviceOf(ua), browserOf(ua), String(req.cf?.country || ""), String(body.src || "").slice(0, 60)),
    env.DB.prepare("INSERT INTO visits VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1").bind(day)]);
}
// takes the owner's earlier visits back out of the list and the counters
async function forget(env, vid, owner) {
  const rows = (await env.DB.prepare("SELECT vid, ts FROM log WHERE vid=? OR user=?").bind(vid, owner).all()).results;
  if (!rows.length) return;
  const gone = new Map();
  for (const key of new Set(rows.map(r => tehranDay(r.ts) + "|" + r.vid))) gone.set(key.slice(0, 10), (gone.get(key.slice(0, 10)) || 0) + 1);
  await env.DB.batch([
    ...[...gone].map(([day, n]) => env.DB.prepare("UPDATE visits SET n=MAX(n-?,0) WHERE day=?").bind(n, day)),
    ...[...new Set(rows.map(r => r.vid))].map(v => env.DB.prepare("INSERT INTO mine VALUES(?) ON CONFLICT(vid) DO NOTHING").bind(v)),
    env.DB.prepare("DELETE FROM log WHERE vid=? OR user=?").bind(vid, owner)]);
}
const profile = (env, u) => ({name: u.name, phone: u.phone, admin: isAdmin(env, u), hasQ: u.sec != null, data: JSON.parse(u.data)});
async function auth(env, req) {
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  const u = token && await env.DB.prepare("SELECT u.* FROM users u JOIN sessions s ON s.user=u.id WHERE s.token=? AND s.expires>?").bind(await sha(token), Date.now()).first();
  if (!u) throw new Fail(401, "login");
  return {u, token};
}

async function handle(req, env) {
  const path = new URL(req.url).pathname;
  if (path === "/") return {ok: true, message: "ارزینو: سرور فعاله"};
  if (path === "/live") {
    const row = await env.DB.prepare("SELECT at, body FROM live WHERE id=1").first().catch(() => null);
    const m = await env.DB.prepare("SELECT body FROM live WHERE id=2").first().catch(() => null);
    return row ? {at: row.at, p: JSON.parse(row.body), y: m ? JSON.parse(m.body).prev : {}} : {at: 0, p: {}, y: {}};
  }
  await setup(env.DB);
  const text = req.method === "POST" ? await req.text() : "";
  if (text.length > 30000) throw new Fail(413, "big");
  let body = {};
  try { if (text) body = JSON.parse(text) || {}; } catch { throw new Fail(400, "bad"); }
  const post = req.method === "POST";

  if (post && path === "/visit") {
    await limit(env, req, "visit", 200);
    await record(env, req, body);
    return {ok: true};
  }
  if (post && path === "/register") {
    await limit(env, req, "register", 40);
    const {phone, key, code} = body, name = String(body.name || "").trim().slice(0, 40);
    if (!isPhone(phone) || !isKey(key) || !name) throw new Fail(400, "bad");
    if (phone === env.ADMIN_PHONE && (!env.ADMIN_CODE || code !== env.ADMIN_CODE)) throw new Fail(403, "code");
    const salt = rand(16), now = Date.now();
    // recovery questions arrive with the sign-up, so one request does everything
    let sec = null;
    const items = body.items;
    if (items !== undefined) {
      if (!Array.isArray(items) || items.length !== 3 || !items.every(x => x && [0, 1, 2, 3, 4].includes(x.q) && isKey(x.ans)) || new Set(items.map(x => x.q)).size !== 3) throw new Fail(400, "bad");
      const list = [];
      for (const {q, ans} of items) { const s = rand(16); list.push({q, salt: s, hash: await sha(s + ans)}); }
      sec = JSON.stringify(list);
    }
    const u = await env.DB.prepare("INSERT INTO users(phone,name,salt,hash,created,seen,sec) VALUES(?,?,?,?,?,?,?) ON CONFLICT(phone) DO NOTHING RETURNING *")
      .bind(phone, name, salt, await sha(salt + key), now, now, sec).first();
    if (!u) throw new Fail(409, "exists");
    return newSession(env, u);
  }
  if (post && path === "/login") {
    await limit(env, req, "login", 40);
    const {phone, key} = body;
    if (!isPhone(phone) || !isKey(key)) throw new Fail(400, "bad");
    const u = await env.DB.prepare("SELECT * FROM users WHERE phone=?").bind(phone).first();
    if (!u) throw new Fail(401, "wrong");
    if (u.locked > Date.now()) throw new Fail(429, "locked");
    if (await sha(u.salt + key) !== u.hash) {
      const fails = u.fails + 1;
      await env.DB.prepare("UPDATE users SET fails=?, locked=? WHERE id=?").bind(fails % 5, fails >= 5 ? Date.now() + 9e5 : 0, u.id).run();
      throw new Fail(401, "wrong");
    }
    await env.DB.prepare("UPDATE users SET fails=0, seen=? WHERE id=?").bind(Date.now(), u.id).run();
    return newSession(env, u);
  }

  if (post && path === "/forgot/question") {
    await limit(env, req, "question", 20);
    const u = isPhone(body.phone) && await env.DB.prepare("SELECT * FROM users WHERE phone=?").bind(body.phone).first();
    if (!u || !u.sec || isAdmin(env, u)) throw new Fail(404, "noq");
    const items = JSON.parse(u.sec);
    // two of the three, chosen at random and then kept for a day, so asking again doesn't change them
    let pick = u.pick && u.pickat > Date.now() - DAY ? JSON.parse(u.pick) : null;
    if (!pick) {
      const skip = crypto.getRandomValues(new Uint8Array(1))[0] % 3;
      pick = [0, 1, 2].filter(i => i !== skip);
      await env.DB.prepare("UPDATE users SET pick=?, pickat=? WHERE id=?").bind(JSON.stringify(pick), Date.now(), u.id).run();
    }
    return {qs: pick.map(i => items[i].q)};
  }
  if (post && path === "/forgot/reset") {
    await limit(env, req, "reset", 10);
    const {phone, answers, key} = body;
    if (!isPhone(phone) || !Array.isArray(answers) || answers.length !== 2 || !answers.every(isKey) || !isKey(key)) throw new Fail(400, "bad");
    const u = await env.DB.prepare("SELECT * FROM users WHERE phone=?").bind(phone).first();
    if (!u || !u.sec || !u.pick || isAdmin(env, u)) throw new Fail(404, "noq");
    if (u.alocked > Date.now()) throw new Fail(429, "alocked");
    const items = JSON.parse(u.sec), pick = JSON.parse(u.pick);
    let right = 0;
    for (let n = 0; n < 2; n++) if (await sha(items[pick[n]].salt + answers[n]) === items[pick[n]].hash) right++;
    if (right < 2) {
      const n = u.afails + 1;
      await env.DB.prepare("UPDATE users SET afails=?, alocked=? WHERE id=?").bind(n % 5, n >= 5 ? Date.now() + DAY : 0, u.id).run();
      throw new Fail(401, "answer");
    }
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET salt=?, hash=?, fails=0, locked=0, afails=0, alocked=0, pick=NULL, seen=? WHERE id=?").bind(salt, await sha(salt + key), Date.now(), u.id),
      env.DB.prepare("DELETE FROM sessions WHERE user=?").bind(u.id)]);
    return newSession(env, {...u, pick: null});
  }

  const {u, token} = await auth(env, req);
  if (post && path === "/security") {
    await limit(env, req, "security", 10);
    const {key, items} = body;
    if (isAdmin(env, u) || !isKey(key) || !Array.isArray(items) || items.length !== 3
      || !items.every(x => x && [0, 1, 2, 3, 4].includes(x.q) && isKey(x.ans)) || new Set(items.map(x => x.q)).size !== 3) throw new Fail(400, "bad");
    if (await sha(u.salt + key) !== u.hash) throw new Fail(403, "wrong");
    const sec = [];
    for (const {q, ans} of items) { const salt = rand(16); sec.push({q, salt, hash: await sha(salt + ans)}); }
    await env.DB.prepare("UPDATE users SET sec=?, pick=NULL, secq=NULL, secsalt=NULL, sechash=NULL, afails=0, alocked=0 WHERE id=?").bind(JSON.stringify(sec), u.id).run();
    return {ok: true};
  }
  if (path === "/me") {
    await env.DB.prepare("UPDATE users SET seen=? WHERE id=?").bind(Date.now(), u.id).run();
    return profile(env, u);
  }
  if (post && path === "/data") {
    const data = JSON.stringify(body.data);
    if (!body.data || typeof body.data !== "object" || data.length > 20000) throw new Fail(400, "bad");
    await env.DB.prepare("UPDATE users SET data=? WHERE id=?").bind(data, u.id).run();
    return {ok: true};
  }
  if (post && path === "/logout") {
    await env.DB.prepare("DELETE FROM sessions WHERE token=?").bind(await sha(token)).run();
    return {ok: true};
  }
  if (path === "/messages") return {list: (await env.DB.prepare("SELECT id,text,reply,created FROM messages WHERE user=? ORDER BY id DESC LIMIT 20").bind(u.id).all()).results};
  if (post && path === "/message") {
    await limit(env, req, "message", 10);
    const msg = String(body.text || "").trim().slice(0, 1000);
    if (!msg) throw new Fail(400, "bad");
    await env.DB.prepare("INSERT INTO messages(user,text,created) VALUES(?,?,?)").bind(u.id, msg, Date.now()).run();
    return {ok: true};
  }
  if (post && path === "/password") {
    await limit(env, req, "password", 10);
    if (!isKey(body.old) || !isKey(body.key)) throw new Fail(400, "bad");
    if (await sha(u.salt + body.old) !== u.hash) throw new Fail(403, "wrong");
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET salt=?, hash=? WHERE id=?").bind(salt, await sha(salt + body.key), u.id),
      env.DB.prepare("DELETE FROM sessions WHERE user=? AND token<>?").bind(u.id, await sha(token))]);
    return {ok: true};
  }
  if (post && path === "/delete") {
    await env.DB.batch([env.DB.prepare("DELETE FROM log WHERE user=?").bind(u.id), env.DB.prepare("DELETE FROM messages WHERE user=?").bind(u.id), env.DB.prepare("DELETE FROM sessions WHERE user=?").bind(u.id), env.DB.prepare("DELETE FROM users WHERE id=?").bind(u.id)]);
    return {ok: true};
  }

  if (!isAdmin(env, u)) throw new Fail(403, "admin");
  if (path === "/admin/stats") {
    const since = tehranDay(Date.now() - 6 * DAY);
    const users = (await env.DB.prepare("SELECT id,name,phone,created,seen FROM users ORDER BY created DESC LIMIT 500").all()).results;
    const count = await env.DB.prepare("SELECT COUNT(*) n FROM users").first();
    const visits = await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN day=? THEN n END),0) today, COALESCE(SUM(CASE WHEN day>=? THEN n END),0) week, COALESCE(SUM(n),0) total FROM visits")
      .bind(tehranDay(Date.now()), since).first();
    const log = (await env.DB.prepare("SELECT l.ts,l.vid,l.device,l.browser,l.country,l.src,u.name,u.phone FROM log l LEFT JOIN users u ON u.id=l.user WHERE l.ts>? ORDER BY l.ts DESC LIMIT 300").bind(Date.now() - 7 * DAY).all()).results;
    return {count: count.n, visits, users, log};
  }
  if (path === "/admin/messages") return {list: (await env.DB.prepare("SELECT m.id,m.text,m.reply,m.created,u.name,u.phone FROM messages m JOIN users u ON u.id=m.user ORDER BY (m.reply IS NOT NULL), m.id DESC LIMIT 100").all()).results};
  if (post && path === "/admin/reply") {
    const reply = String(body.reply || "").trim().slice(0, 1000);
    if (!reply) throw new Fail(400, "bad");
    await env.DB.prepare("UPDATE messages SET reply=? WHERE id=?").bind(reply, Number(body.id) || 0).run();
    return {ok: true};
  }
  const target = post && await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(Number(body.id) || 0).first();
  if (!target || target.id === u.id) throw new Fail(400, "bad");
  if (path === "/admin/delete") {
    await env.DB.batch([env.DB.prepare("DELETE FROM log WHERE user=?").bind(target.id), env.DB.prepare("DELETE FROM messages WHERE user=?").bind(target.id), env.DB.prepare("DELETE FROM sessions WHERE user=?").bind(target.id), env.DB.prepare("DELETE FROM users WHERE id=?").bind(target.id)]);
    return {ok: true};
  }
  if (path === "/admin/reset") {
    if (!isKey(body.key)) throw new Fail(400, "bad");
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET salt=?, hash=?, fails=0, locked=0 WHERE id=?").bind(salt, await sha(salt + body.key), target.id),
      env.DB.prepare("DELETE FROM sessions WHERE user=?").bind(target.id)]);
    return {ok: true};
  }
  throw new Fail(404, "bad");
}

// live prices: the source allows 250 requests a day, so fetch every 4 minutes by day and every 12 at night (Tehran)
async function pull(env, time) {
  const d = new Date(time + 126e5), h = d.getUTCHours();
  if ((h < 9 || h >= 21) && Math.floor(d.getTime() / 6e4 - 2) % 12 >= 4) return;
  const r = await fetch("https://backend.gheymat.online/api/prices", {headers: {Accept: "application/json"}});
  if (!r.ok) return console.error("prices", r.status);
  const p = {};
  for (const x of (await r.json()).data) {
    const v = Math.max(Number(x.buy_price), Number(x.sell_price));
    if (x.is_up_to_date && v > 0) p[x.symbol] = v;
  }
  if (!p["USD-IRT"]) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS live(id INTEGER PRIMARY KEY, at INTEGER, status INTEGER, body TEXT)").run();
  await env.DB.prepare("INSERT OR REPLACE INTO live VALUES(1,?,?,?)").bind(Date.now(), r.status, JSON.stringify(p)).run();
  // row 2 remembers yesterday's last prices, for the daily change in the phone widget
  const day = d.toISOString().slice(0, 10);
  const old = await env.DB.prepare("SELECT body FROM live WHERE id=2").first();
  const m = old ? JSON.parse(old.body) : null;
  await env.DB.prepare("INSERT OR REPLACE INTO live VALUES(2,?,0,?)").bind(Date.now(), JSON.stringify({day, prev: !m ? p : m.day === day ? m.prev : m.last, last: p})).run();
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(pull(env, event.scheduledTime)); },
  async fetch(req, env) {
    const origin = req.headers.get("Origin");
    const allowed = [...ORIGINS, env.EXTRA_ORIGIN].includes(origin);
    const headers = {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Vary": "Origin",
      ...(allowed ? {"Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST"} : {})};
    if (req.method === "OPTIONS") return new Response(null, {status: 204, headers});
    try { return new Response(JSON.stringify(await handle(req, env)), {headers}); }
    catch (e) {
      if (!(e instanceof Fail)) console.error(e);
      return new Response(JSON.stringify({error: e.code || "server"}), {status: e.status || 500, headers});
    }
  }
};
