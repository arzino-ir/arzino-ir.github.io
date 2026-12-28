// Arzino widgets for Scriptable. Widget "Parameter": 1 to 6
const API = "https://api.arzino.workers.dev/live";
const SITE = "https://arzino-ir.github.io";
const NAVY = new Color("#14213d"), GOLD = new Color("#f2b84b"), WHITE = Color.white();
const ITEMS = {
  usd: ["دلار", "USD"], eur: ["یورو", "EUR"], aed: ["درهم", "AED"], usdt: ["تتر", "USDT"],
  gold: ["طلای ۱۸", "GOLD18"], coin: ["سکه امامی", "SEKE"], half: ["نیم سکه", "SEKEN"], quarter: ["ربع سکه", "SEKER"]
};

const fm = FileManager.local();
const cacheFile = fm.joinPath(fm.documentsDirectory(), "arzino-live.json");
let data;
try {
  const req = new Request(API);
  req.timeoutInterval = 15;
  data = await req.loadJSON();
  if (!data.p || !data.p["USD-IRT"]) throw new Error("empty");
  fm.writeString(cacheFile, JSON.stringify(data));
} catch (e) {
  data = fm.fileExists(cacheFile) ? JSON.parse(fm.readString(cacheFile)) : null;
}

const fa = n => Math.round(n).toLocaleString("fa-IR");
const price = k => { const v = data.p[ITEMS[k][1] + "-IRT"]; return v ? fa(v) : "—"; };
function change(k) {
  const code = ITEMS[k][1] + "-IRT", v = data.p[code], old = (data.y || {})[code];
  if (!v || !old) return {text: "", arrow: "", up: true};
  const c = (v / old - 1) * 100;
  if (Math.abs(c) < 0.05) return {text: "", arrow: "", up: true};
  const arrow = c > 0 ? "▲" : "▼";
  return {text: arrow + " " + Math.abs(c).toLocaleString("fa-IR", {maximumFractionDigits: 1}) + "٪", arrow, up: c > 0};
}
const tint = (c, dark) => new Color(c.up ? (dark ? "#4ade80" : "#15803d") : (dark ? "#ff8a8a" : "#c0262d"));

function text(box, value, size, color, bold) {
  const t = box.addText(value);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.5;
  return t;
}
function line(box) {
  const s = box.addStack();
  s.centerAlignContent();
  return s;
}
function header(w, title, color) {
  const h = line(w);
  const at = new Date(data.at);
  text(h, at.toLocaleTimeString("fa-IR", {hour: "2-digit", minute: "2-digit"}), 10, color, false).textOpacity = 0.6;
  h.addSpacer();
  text(h, title, 13, color, true);
  h.addSpacer(5);
  const icon = h.addImage(SFSymbol.named("chart.bar.fill").image);
  icon.imageSize = new Size(14, 14);
  icon.tintColor = color === WHITE ? GOLD : NAVY;
}
function single(w, key, title, note, bg, fg, dark) {
  w.backgroundColor = bg;
  header(w, title, fg);
  w.addSpacer();
  const a = line(w); a.addSpacer(); text(a, price(key), 27, fg, true); a.addSpacer();
  const b = line(w); b.addSpacer(); text(b, note, 11, fg, false).textOpacity = 0.7; b.addSpacer();
  w.addSpacer(5);
  const c = change(key);
  const d = line(w); d.addSpacer(); text(d, c.text || " ", 13, dark ? tint(c, true) : NAVY, true); d.addSpacer();
  w.addSpacer();
}
function list(w, keys, title, bg, fg, dark, size) {
  w.backgroundColor = bg;
  header(w, title, fg);
  for (const k of keys) {
    w.addSpacer();
    const r = line(w), c = change(k);
    text(r, price(k), size + 1, fg, true);
    r.addSpacer();
    text(r, c.text, size - 3, tint(c, dark), false);
    r.addSpacer();
    text(r, ITEMS[k][0], size, fg, false);
  }
}
function square(w) {
  w.backgroundColor = WHITE;
  w.setPadding(11, 11, 11, 11);
  header(w, "ارزینو", NAVY);
  for (const [k, name] of [["usd", "دلار"], ["eur", "یورو"], ["gold", "طلا"], ["coin", "سکه"]]) {
    w.addSpacer();
    const r = line(w), c = change(k);
    text(r, price(k), 13, NAVY, true);
    r.addSpacer();
    if (c.arrow) { text(r, c.arrow, 8, tint(c, false), false); r.addSpacer(3); }
    text(r, name, 11, NAVY, false);
  }
}
function lock(w) {
  for (const [k, name] of [["usd", "دلار"], ["gold", "طلا"]]) {
    const r = line(w);
    r.addSpacer();
    text(r, name + " " + price(k), 15, WHITE, k === "usd");
    r.addSpacer();
  }
}

const family = config.widgetFamily;
let kind = String(args.widgetParameter || "").trim().replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
if (family && family.startsWith("accessory")) kind = "5";
if (!config.runsInWidget) {
  const pick = new Alert();
  pick.title = "کدوم طرح رو ببینی؟";
  ["۱. دلار", "۲. طلا", "۳. چهار قیمت", "۴. همهٔ بازار", "۵. صفحهٔ قفل", "۶. چهارتایی کوچک"].forEach(t => pick.addAction(t));
  pick.addCancelAction("بستن");
  const i = await pick.presentSheet();
  kind = i < 0 ? "6" : String(i + 1);
}
if (!kind) kind = family === "large" ? "4" : family === "medium" ? "3" : "6";

const w = new ListWidget();
w.url = SITE;
w.refreshAfterDate = new Date(Date.now() + 5 * 60000);
if (!data) {
  w.backgroundColor = NAVY;
  text(w, "ارزینو: اینترنت وصل نیست", 13, WHITE, true);
} else if (kind === "1") single(w, "usd", "دلار", "تومان", NAVY, WHITE, true);
else if (kind === "2") single(w, "gold", "طلای ۱۸", "هر گرم، تومان", GOLD, NAVY, false);
else if (kind === "3") list(w, ["usd", "eur", "gold", "coin"], "ارزینو", WHITE, NAVY, false, 14);
else if (kind === "4") list(w, Object.keys(ITEMS), "بازار امروز", NAVY, WHITE, true, 14);
else if (kind === "5") lock(w);
else square(w);

Script.setWidget(w);
if (!config.runsInWidget) {
  if (kind === "3") await w.presentMedium();
  else if (kind === "4") await w.presentLarge();
  else if (kind === "5") await w.presentAccessoryRectangular();
  else await w.presentSmall();
}
Script.complete();
