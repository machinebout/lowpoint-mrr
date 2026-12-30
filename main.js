"use strict";
// Lowpoint MRR: a subscription revenue forecast (MRR, ARR, churn, LTV, CAC payback) from a ```mrr code block.
const obsidian = require("obsidian");

const SVGNS = "http://www.w3.org/2000/svg";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PCT_KEYS = ["churn", "expansion", "gross margin", "new growth"];
const AMT_KEYS = ["mrr", "customers", "new customers", "price", "cac"];
const ALIASES = { "monthly churn": "churn", "margin": "gross margin", "gm": "gross margin", "arpu": "price", "new": "new customers",
  "new per month": "new customers", "growth": "new growth", "new customer growth": "new growth", "net expansion": "expansion", "current mrr": "mrr" };

function num(v) { if (typeof v === "number") return isFinite(v) ? v : NaN; const x = parseFloat(String(v == null ? "" : v).replace(/[,\s%$]/g, "")); return isFinite(x) ? x : NaN; }
function key(k) { k = String(k).toLowerCase().trim().replace(/\s+/g, " "); return ALIASES[k] || k; }
function thisMonth() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
function monthLabel(start, i) { const m = /^(\d{4})-(\d{2})$/.exec(start); if (!m) return "M" + i; const t = (+m[2] - 1) + i; return MONTHS[((t % 12) + 12) % 12] + " " + (+m[1] + Math.floor(t / 12)); }

// Scenario change: "churn 2%" sets, "churn -1%" adds points; "price 89" sets, "price +10%" scales, "new customers +5" adds.
function parseChanges(txt) {
  const out = [], errs = [];
  String(txt).split(",").map((x) => x.trim()).filter(Boolean).forEach((part) => {
    const m = /^([a-z ]+?)\s+([+-]?)\s*([\d.,]+)\s*(%?)$/i.exec(part);
    if (!m) { errs.push(part); return; }
    const k = key(m[1]);
    if (PCT_KEYS.indexOf(k) < 0 && AMT_KEYS.indexOf(k) < 0) { errs.push(part); return; }
    out.push({ k: k, sign: m[2], v: num(m[3]), pct: m[4] === "%" });
  });
  return { changes: out, errs: errs };
}

function apply(s, changes) {
  const q = Object.assign({}, s);
  (changes || []).forEach((c) => {
    if (PCT_KEYS.indexOf(c.k) >= 0) { const v = c.v / 100; q[c.k] = c.sign === "+" ? q[c.k] + v : c.sign === "-" ? q[c.k] - v : v; q[c.k] = Math.max(c.k === "expansion" ? -1 : 0, q[c.k]); }
    else if (c.sign && c.pct) q[c.k] = q[c.k] * (1 + (c.sign === "-" ? -c.v : c.v) / 100);
    else q[c.k] = c.sign === "+" ? q[c.k] + c.v : c.sign === "-" ? q[c.k] - c.v : c.v;
    if (AMT_KEYS.indexOf(c.k) >= 0) q[c.k] = Math.max(0, q[c.k]);
  });
  if (q.churn > 1) q.churn = 1;
  return q;
}

function parseBlock(src) {
  const s = { currency: "", start: thisMonth(), months: 24, mrr: 0, customers: 0, "new customers": 0, "new growth": 0, churn: 0, expansion: 0,
    price: NaN, cac: NaN, "gross margin": 1, goal: NaN, scen: [] }, errors = [];
  let priceSet = false;
  String(src).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, "").trim();
    if (!line || line.charAt(0) === "#" || line.indexOf("//") === 0) return;
    const parts = line.split("|").map((x) => x.trim());
    if (/^scenario$/i.test(parts[0])) {
      if (parts.length < 3) { errors.push((i + 1) + ": expected scenario | name | churn 2%, price +10%"); return; }
      const p = parseChanges(parts.slice(2).join(","));
      if (p.errs.length) errors.push((i + 1) + ": not understood in scenario: " + p.errs.join(", ").slice(0, 60));
      s.scen.push({ name: parts[1] || "Scenario", changes: p.changes });
      return;
    }
    const m = /^([a-z ]+?)\s*:\s*(.+)$/i.exec(line);
    if (!m) { errors.push((i + 1) + ": not understood: " + line.slice(0, 60)); return; }
    const k = key(m[1]), v = m[2].trim();
    if (k === "currency") { s.currency = v.slice(0, 6); return; }
    if (k === "start") { if (/^\d{4}-\d{2}$/.test(v)) s.start = v; else errors.push((i + 1) + ": start must look like 2027-01"); return; }
    const n = num(v);
    if (isNaN(n)) { errors.push((i + 1) + ": expected a number for " + k); return; }
    if (k === "months") { s.months = Math.max(1, Math.min(120, Math.round(n))); return; }
    if (k === "goal") { s.goal = n; return; }
    if (PCT_KEYS.indexOf(k) >= 0) { s[k] = /%/.test(v) || n > 1 ? n / 100 : n; if (k === "churn") s.churn = Math.min(1, Math.max(0, s.churn)); return; }
    if (AMT_KEYS.indexOf(k) >= 0) { s[k] = Math.max(0, n); if (k === "price") priceSet = true; return; }
    errors.push((i + 1) + ": unknown setting: " + m[1].slice(0, 30));
  });
  if (!priceSet) s.price = s.customers > 0 ? s.mrr / s.customers : NaN;
  if (!s.mrr && !s["new customers"]) errors.push("add at least mrr: or new customers:");
  return { state: s, errors: errors };
}

function calc(s0, changes) {
  const s = apply(s0, changes), rows = [];
  let cust = s.customers, mrr = s.mrr, goalMonth = null;
  const price = isNaN(s.price) ? 0 : s.price;
  for (let i = 1; i <= s.months; i++) {
    const nw = s["new customers"] * Math.pow(1 + s["new growth"], i - 1);
    const lostC = cust * s.churn, lostM = mrr * s.churn, exp = (mrr - lostM) * s.expansion, newM = nw * price;
    cust = cust - lostC + nw; mrr = mrr - lostM + exp + newM;
    rows.push({ i: i, label: monthLabel(s.start, i), customers: cust, newC: nw, lostC: lostC, newM: newM, lostM: lostM, exp: exp, mrr: mrr, arr: mrr * 12 });
    if (goalMonth === null && !isNaN(s.goal) && mrr >= s.goal && s.goal > 0) goalMonth = i;
  }
  if (!isNaN(s.goal) && s.goal > 0 && s.mrr >= s.goal) goalMonth = 0;
  const arpu = price > 0 ? price : (s.customers > 0 ? s.mrr / s.customers : 0);
  const gm = s["gross margin"];
  const ltv = s.churn > 0 && arpu > 0 ? arpu * gm / s.churn : null;
  const cac = isNaN(s.cac) ? null : s.cac;
  const payback = cac !== null && arpu * gm > 0 ? cac / (arpu * gm) : null;
  const r1 = rows[0];
  const quick = r1 && r1.lostM > 0 ? (r1.newM + Math.max(0, r1.exp)) / (r1.lostM + Math.max(0, -r1.exp)) : null;
  const steady = s.churn > 0 && s["new growth"] === 0 ? s["new customers"] / s.churn : null;
  const end = rows[rows.length - 1];
  return { s: s, rows: rows, end: end, goalMonth: goalMonth, arpu: arpu, ltv: ltv, ltvCac: ltv !== null && cac ? ltv / cac : null, payback: payback, quick: quick,
    steadyCustomers: steady, steadyMrr: steady !== null ? steady * price : null };
}

function fmt(n, d) { if (n === null || n === undefined || !isFinite(n)) return "n/a"; d = d || 0; const p = Math.pow(10, d), v = Math.round(Math.abs(n) * p) / p;
  const t = v.toFixed(d).split("."); return (n < 0 && v !== 0 ? "-" : "") + t[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (t[1] ? "." + t[1] : ""); }
function pc(x) { return x === null || x === undefined || !isFinite(x) ? "n/a" : fmt(x * 100, 1) + "%"; }
function goalText(r) { return r.goalMonth === null ? "not reached" : r.goalMonth === 0 ? "already" : monthLabel(r.s.start, r.goalMonth); }

function svg(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); Object.keys(attrs).forEach((k) => e.setAttribute(k, String(attrs[k]))); if (parent) parent.appendChild(e); return e; }

function drawChart(el, cases, goal) {
  const w = 640, h = 200, pad = 10, n = cases[0][1].rows.length;
  let max = 0; cases.forEach((c) => c[1].rows.forEach((r) => { if (r.mrr > max) max = r.mrr; })); if (goal > max) max = goal; max = max || 1;
  const x = (i) => pad + (w - 2 * pad) * (n > 1 ? i / (n - 1) : 0), y = (v) => h - pad - (h - 2 * pad) * (v / max);
  const g = svg("svg", { viewBox: "0 0 " + w + " " + h, class: "lm-chart", role: "img", "aria-label": "MRR by month" }, el);
  svg("line", { x1: pad, x2: w - pad, y1: y(0), y2: y(0), class: "lm-zero" }, g);
  if (goal > 0) svg("line", { x1: pad, x2: w - pad, y1: y(goal), y2: y(goal), class: "lm-goal" }, g);
  cases.forEach((c, k) => {
    const pts = c[1].rows.map((r, i) => x(i).toFixed(1) + "," + y(r.mrr).toFixed(1)).join(" ");
    svg("polyline", { points: pts, class: "lm-line lm-c" + (k % 5), fill: "none" }, g);
  });
}

function render(src, el, ctx, plugin) {
  const p = parseBlock(src), s = p.state, cur = s.currency ? s.currency + " " : "";
  const base = calc(s), cases = [["Base", base]].concat(s.scen.map((x) => [x.name, calc(s, x.changes)]));
  const box = el.createDiv({ cls: "lm-box" });
  const head = box.createDiv({ cls: "lm-head" });
  head.createDiv({ cls: "lm-big", text: "MRR in " + base.end.label + ": " + cur + fmt(base.end.mrr) + " (ARR " + cur + fmt(base.end.arr) + ")" });
  const bits = [];
  if (!isNaN(s.goal) && s.goal > 0) bits.push("Goal " + cur + fmt(s.goal) + " MRR: " + (base.goalMonth === null ? "not reached in " + s.months + " months" : base.goalMonth === 0 ? "already reached" : "reached in " + goalText(base)) + ".");
  bits.push("Customers " + fmt(s.customers) + " now, " + fmt(base.end.customers) + " at the end. Monthly churn " + pc(base.s.churn) + ".");
  bits.push("LTV " + cur + fmt(base.ltv) + (base.ltvCac !== null ? ", LTV:CAC " + fmt(base.ltvCac, 1) : "") + (base.payback !== null ? ", CAC payback " + fmt(base.payback, 1) + " months" : "") + (base.quick !== null ? ", quick ratio " + fmt(base.quick, 1) : "") + ".");
  if (base.steadyCustomers !== null) bits.push("At this churn, growth stalls near " + fmt(base.steadyCustomers) + " customers (" + cur + fmt(base.steadyMrr) + " MRR).");
  head.createDiv({ cls: "lm-lines", text: bits.join(" ") });
  drawChart(box, cases, s.goal);
  if (cases.length > 1) { const lg = box.createDiv({ cls: "lm-legend" }); cases.forEach((c, k) => lg.createSpan({ cls: "lm-key lm-k" + (k % 5), text: c[0] })); }
  const tblHead = ["Case", "MRR end", "ARR end", "Customers end", "Goal reached", "LTV", "LTV:CAC", "Payback (months)"];
  const tblRows = cases.map((c) => [c[0], fmt(c[1].end.mrr), fmt(c[1].end.arr), fmt(c[1].end.customers), goalText(c[1]), fmt(c[1].ltv), fmt(c[1].ltvCac, 1), fmt(c[1].payback, 1)]);
  const t = box.createEl("table", { cls: "lm-table" });
  const hr = t.createEl("thead").createEl("tr"); tblHead.forEach((x) => hr.createEl("th", { text: x }));
  const tb = t.createEl("tbody"); tblRows.forEach((row, k) => { const tr = tb.createEl("tr", { cls: k === 0 ? "lm-base" : "" }); row.forEach((x) => tr.createEl("td", { text: x })); });
  const det = box.createEl("details"); det.createEl("summary", { text: "Month by month (base case)" });
  const mt = det.createEl("table", { cls: "lm-table" }); const mh = mt.createEl("thead").createEl("tr");
  const mHead = ["Month", "New", "Churned", "Customers", "New MRR", "Churned MRR", "Expansion", "MRR", "ARR"];
  mHead.forEach((x) => mh.createEl("th", { text: x }));
  const mb = mt.createEl("tbody");
  base.rows.forEach((r) => { const tr = mb.createEl("tr"); [r.label, fmt(r.newC, 1), fmt(r.lostC, 1), fmt(r.customers), fmt(r.newM), fmt(r.lostM), fmt(r.exp), fmt(r.mrr), fmt(r.arr)].forEach((x) => tr.createEl("td", { text: x })); });
  proBar(plugin, box, ctx, "mrr", () => "**" + head.firstChild.textContent + "**\n\n" + bits.join(" ") + "\n\n" + mdTable(tblHead, tblRows) + "\n",
    () => csvText(["Month", "New customers", "Churned customers", "Customers", "New MRR", "Churned MRR", "Expansion MRR", "MRR", "ARR"],
      base.rows.map((r) => [r.label, Math.round(r.newC * 10) / 10, Math.round(r.lostC * 10) / 10, Math.round(r.customers), Math.round(r.newM), Math.round(r.lostM), Math.round(r.exp), Math.round(r.mrr), Math.round(r.arr)])));
  box.createDiv({ cls: "lm-note", text: "Each month: churn removes a share of customers and MRR, expansion grows the MRR that stays, new customers join at the price. LTV = price x gross margin / churn. Payback = CAC / (price x gross margin)." });
  if (p.errors.length) { const er = box.createDiv({ cls: "lm-errors" }); er.createEl("strong", { text: "Lines skipped" }); p.errors.forEach((x) => er.createDiv({ text: "Line " + x })); }
}

// ---- Lowpoint Pro (optional, paid): license check + Copy as Markdown + Export CSV ----
const PRO_PRODUCT_ID = "SwUTTnDUFGDDcmzZxdZ3Jw==";
const PRO_URL = "https://machinebout.gumroad.com/l/lowpoint-pro-obsidian";
const PRO_DEFAULTS = { licenseKey: "", pro: false };

async function verifyLicense(key) {
  const k = String(key || "").trim();
  if (!k) return { ok: false, msg: "Paste the license key from your receipt first." };
  try {
    const r = await obsidian.requestUrl({
      url: "https://api.gumroad.com/v2/licenses/verify",
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body: "product_id=" + encodeURIComponent(PRO_PRODUCT_ID) + "&license_key=" + encodeURIComponent(k) + "&increment_uses_count=false",
      throw: false
    });
    let j = null;
    try { j = r.json; } catch (e) { j = null; }
    const p = j && j.purchase;
    if (j && j.success && p && !p.refunded && !p.chargebacked && !p.disputed) return { ok: true, msg: "Pro is on. Thank you!" };
    return { ok: false, msg: "This key was not accepted. Check it against your receipt email." };
  } catch (e) {
    return { ok: false, msg: "Could not reach the license check. Are you online?" };
  }
}

function mdTable(head, rows) {
  const esc = (v) => String(v).replace(/\|/g, "\\|");
  return ["| " + head.map(esc).join(" | ") + " |", "|" + head.map(() => " --- |").join(""), ...rows.map((r) => "| " + r.map(esc).join(" | ") + " |")].join("\n");
}

function csvText(head, rows) {
  const q = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [head, ...rows].map((r) => r.map(q).join(",")).join("\n") + "\n";
}

class ProModal extends obsidian.Modal {
  constructor(app, plugin) { super(app); this.plugin = plugin; }
  onOpen() {
    const c = this.contentEl;
    c.createEl("h3", { text: "Lowpoint Pro" });
    c.createEl("p", { text: "Pro adds Copy as Markdown (summary and tables ready to paste into an update, email or review note) and Export CSV (opens in Excel or Google Sheets) under every Lowpoint block, plus 6 ready money notes. One license key, paid once, works in Lowpoint MRR, Runway, Break Even and Cash Flow." });
    const a = c.createEl("a", { text: "Get a license key (paid, US$12)", href: PRO_URL });
    a.setAttr("target", "_blank");
    c.createEl("p", { text: "Already have a key? Paste it here. It is checked once with Gumroad's license service; nothing else is sent." });
    const inp = c.createEl("input", { type: "text", placeholder: "License key" });
    inp.style.width = "100%";
    const msg = c.createDiv();
    const b = c.createEl("button", { text: "Verify", cls: "mod-cta" });
    b.onclick = async () => {
      msg.setText("Checking...");
      const r = await this.plugin.setLicense(inp.value);
      msg.setText(r.msg);
      if (r.ok) setTimeout(() => this.close(), 900);
    };
  }
  onClose() { this.contentEl.empty(); }
}

class ProSettingTab extends obsidian.PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const c = this.containerEl;
    c.empty();
    c.createEl("p", { text: "The calculator is free and complete. Lowpoint Pro (optional, paid once) adds Copy as Markdown and Export CSV buttons under each block. Verifying a key sends it once to Gumroad's license service (api.gumroad.com); nothing else leaves your vault." });
    let val = this.plugin.settings.licenseKey;
    const st = new obsidian.Setting(c).setName("License key").setDesc(this.plugin.settings.pro ? "Pro is on." : "Not verified yet.")
      .addText((t) => t.setPlaceholder("License key").setValue(val).onChange((v) => { val = v; }))
      .addButton((b) => b.setButtonText("Verify").setCta().onClick(async () => {
        st.setDesc("Checking...");
        const r = await this.plugin.setLicense(val);
        st.setDesc(r.msg);
      }));
    new obsidian.Setting(c).setName("Get Lowpoint Pro").setDesc("US$12, one time, includes 6 ready money notes.")
      .addButton((b) => b.setButtonText("Open the page").onClick(() => window.open(PRO_URL)));
  }
}

function proBar(plugin, box, ctx, kind, getMd, getCsv) {
  if (!plugin) return;
  const bar = box.createDiv({ cls: "lp-pro-bar" });
  const tag = plugin.settings.pro ? "" : " (Pro)";
  const b1 = bar.createEl("button", { text: "Copy as Markdown" + tag });
  const b2 = bar.createEl("button", { text: "Export CSV" + tag });
  b1.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    await navigator.clipboard.writeText(getMd());
    new obsidian.Notice("Copied as Markdown.");
  };
  b2.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    const src = (ctx && ctx.sourcePath) || "Lowpoint.md";
    const base = src.replace(/\.md$/i, "");
    const d = new Date(), day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const path = obsidian.normalizePath(base + " " + kind + " " + day + ".csv");
    const ex = plugin.app.vault.getAbstractFileByPath(path);
    if (ex instanceof obsidian.TFile) await plugin.app.vault.modify(ex, getCsv()); else await plugin.app.vault.create(path, getCsv());
    new obsidian.Notice("Saved " + path);
  };
}
// ---- end Lowpoint Pro ----

const TEMPLATE = [
  "```mrr",
  "currency: USD",
  "start: START",
  "months: 24",
  "mrr: 4200            # monthly recurring revenue today",
  "customers: 60",
  "new customers: 12    # per month",
  "new growth: 4%       # new customers grow each month",
  "churn: 3%            # customers lost each month",
  "expansion: 0.5%      # upgrades minus downgrades",
  "price: 70            # monthly price for new customers",
  "cac: 350             # cost to win one customer",
  "gross margin: 80%",
  "goal: 10000",
  "scenario | Lower churn | churn 2%",
  "scenario | Price up | price 89, new customers -10%",
  "```",
  ""
].join("\n");

function template() { return TEMPLATE.replace("START", thisMonth()); }

class LowpointMrr extends obsidian.Plugin {
  async onload() {
    this.settings = Object.assign({}, PRO_DEFAULTS, await this.loadData());
    this.addSettingTab(new ProSettingTab(this.app, this));
    this.registerMarkdownCodeBlockProcessor("mrr", (src, el, ctx) => render(src, el, ctx, this));
    this.addCommand({ id: "insert-mrr-forecast", name: "Insert an MRR forecast", editorCallback: (editor) => editor.replaceSelection(template()) });
  }
  async setLicense(key) {
    const r = await verifyLicense(key);
    this.settings.licenseKey = String(key || "").trim();
    this.settings.pro = r.ok;
    await this.saveData(this.settings);
    return r;
  }
}

module.exports = LowpointMrr;
module.exports._test = { mdTable: mdTable, csvText: csvText, verifyLicense: verifyLicense, parseBlock: parseBlock, calc: calc, template: template, parseChanges: parseChanges };
