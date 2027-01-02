/* Claimology bill audit. MIT License. Copyright (c) 2026 Dr. Jaideep Rao M.
   Everything here runs in the browser. No bill text, file or photo is sent to a server. */
(function (root) {
"use strict";

/* NPPA orders read at nppa.gov.in. Prices exclude GST. Each applies only to a procedure dated from..to (both included).
   Add a row when NPPA issues a new order; never stretch "to" without one. Keep in step with data/bill_rules.json. */
const STENT_ORDERS = [
  { from: "2025-04-01", to: "2026-03-31", bms: 10692.69, des: 38933.14, order: "S.O. 1473(E) of 27 March 2025", rule: "bill_stent_cap_2025" },
  { from: "2026-04-01", to: "2027-03-31", bms: 10762.15, des: 39186.03, order: "S.O. 1587(E) of 25 March 2026", rule: "bill_stent_cap" },
];
const KNEE_ORDERS = [
  { from: "2025-11-16", to: "2026-11-15", order: "S.O. 5190(E) of 14 November 2025", rule: "bill_knee_cap_2025" },
  { from: "2026-11-16", to: "2027-01-15", order: "S.O. 6222(E) of 13 November 2026", rule: "bill_knee_cap" },
];
const CATS = [
  ["tax", "Tax", /\b[csi]?gst\b|\b(service|luxury) tax\b|\bvat\b/i],
  ["package", "Package", /\bpackage\b/i],
  ["icu", "ICU", /\b(icu|iccu|ccu|nicu|picu|hdu|micu|sicu)\b|intensive care|critical care/i],
  ["room", "Room", /\b(room|ward|bed)\s*(rent|charges?|tariff)\b|\b(general ward|semi[- ]?private|private room|deluxe|suite|twin sharing|single room|accommodation)\b/i],
  ["implant", "Implant or device", /\bstents?\b|\bimplants?\b|prosthe|pacemaker|\biol\b|intra ?ocular lens|\bmesh\b|\bbone (plate|screw)|\b(heart )?valve\b|\bgraft\b|\bballoon\b|guide ?wire/i],
  ["surgery", "Procedure", /surgeon|surgery|surgical fee|operation|\bprocedures?\b|\bo\.?t\.?\b|theatre|ana?esthe|procedure charge|assistant fee|cath ?lab|angioplast|\bptca\b|angiogra|\bcabg\b|delivery charge|dialysis/i],
  ["consult", "Doctor visits", /consult|visit(ing)?\s*(fee|charge)|doctor'?s?\s*(fee|visit|charge)|professional fee|physician|specialist (fee|visit)/i],
  ["nursing", "Nursing", /nursing|\brmo\b|duty (doctor|medical)/i],
  ["investigation", "Tests", /\blab\b|laborator|patholog|radiolog|x-?ray|\bscan\b|\bmri\b|\bct\b|ultraso|\busg\b|\becg\b|\becho\b|\b2d echo|\btest\b|\bcbc\b|hba1c|culture|profile|investigation|biopsy|\bserum\b|haemogram|hemogram|troponin|\blft\b|\brft\b|\bkft\b|electrolyte/i],
  ["pharmacy", "Medicines", /pharmacy|medicine|\bdrugs?\b|\btab\b|\btab\.|\bcap\b|\bcap\.|\binj\b|\binj\.|syrup|\biv fluid|tablet|capsule|injection|\b\d+ ?(mg|ml|mcg|iu)\b|\bns \d|\bdns\b|\brl \d/i],
  ["consumable", "Consumables", /consumable|disposable|syringe|cannula|catheter|\biv set\b|dressing|suture|needle|\bryle|\bfoley|\btube\b|\bdrape\b/i],
  ["admin", "Administrative", /admission|registration|\bfile\b|documentation|\badmin|medical record|\bmrd\b|service charge|surcharge|\bmisc|sundry|other charge|\bothers\b|biomedical waste|\bbmw\b/i],
];
const CAT_NAME = Object.fromEntries(CATS.map(c => [c[0], c[1]])); CAT_NAME.other = "Other";
const SKIP = /\b(sub ?-?total|grand total|gross total|net total|total|advance|deposit|balance|paid|received|refund|round(ing|ed)? ?off|amount in words|rupees .* only|discount|concession|payable|receipt)\b/i;
const MONTHS = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };
const DATE_RE = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b|\b(\d{1,2})[\/\-. ]([A-Za-z]{3,9})[\/\-. ,]+(\d{4})\b/;

const inr = n => "Rs " + (Math.round((+n || 0) * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function toNum(tok) {
  const t = String(tok).replace(/^(₹|rs\.?|inr)/i, "").replace(/\/-$/, "").replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
}
function parseDate(s) {
  const m = DATE_RE.exec(String(s || "")); if (!m) return null;
  let d = +(m[1] || m[4]), mo = m[2] ? +m[2] - 1 : MONTHS[m[5].slice(0, 3).toLowerCase()], y = +(m[3] || m[6]);
  if (mo == null || mo < 0 || mo > 11 || d < 1 || d > 31) return null;
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, mo, d));
  return isNaN(dt) ? null : dt.toISOString().slice(0, 10);
}
function categorise(desc, fallback) {
  for (const [id, , re] of CATS) if (re.test(desc)) return id;
  return fallback || "other";
}

/* Turn pasted or extracted bill text into rows. Each row: {desc, qty, rate, amount, cat, date, nums}. */
function parseBill(text) {
  const out = { rows: [], statedTotal: null, discount: 0, admit: null, discharge: null, gstLines: [] };
  let section = null, grand = null, anyTotal = null;
  for (const raw of String(text || "").split(/\r?\n/)) {
    let line = raw.replace(/ /g, " ").replace(/[|]+/g, " ").replace(/\t+/g, "  ").trim();
    if (!line) continue;
    const a = /admi\w*\s*(date|on|dt\.?)?\s*[:\-]?\s*(.+)/i.exec(line), d = /disch\w*\s*(date|on|dt\.?)?\s*[:\-]?\s*(.+)/i.exec(line);
    if (a && !out.admit && parseDate(a[2])) out.admit = parseDate(a[2]);
    if (d && !out.discharge && parseDate(d[2])) out.discharge = parseDate(d[2]);
    const toks = line.split(/\s+/), nums = [];
    while (toks.length) {
      const n = toNum(toks[toks.length - 1].replace(/^[x@=]/i, ""));
      if (n == null) { if (/^[x@=*]$/i.test(toks[toks.length - 1]) && nums.length) { toks.pop(); continue; } break; }
      nums.unshift(n); toks.pop();
    }
    let desc = toks.join(" ");
    if (!nums.length) { if (desc.length < 60 && !/[:]/.test(desc) && !/\b(qty|rate|amount|particulars)\b/i.test(desc)) { const c = categorise(desc); section = c === "other" ? null : c; } continue; }
    if (SKIP.test(desc) || /^total\b/i.test(desc)) {
      const v = nums[nums.length - 1];
      if (/discount|concession/i.test(desc)) out.discount += Math.abs(v);
      else if (/grand total|gross total|total bill|bill amount|total amount/i.test(desc)) grand = v;
      else if (/^(net )?total\b/i.test(desc) && !/sub/i.test(desc)) anyTotal = v;
      continue;
    }
    const date = parseDate(desc);
    if (date) desc = desc.replace(DATE_RE, " ");
    desc = desc.replace(/\s{2,}/g, " ").replace(/[:\-–]+\s*$/, "").trim();
    if (!desc || desc.length < 2 || /^(date|time|page|bill no|ip no|uhid|mrn|age|phone|pin|gstin)\b/i.test(desc)) continue;
    const row = { desc, date, qty: null, rate: null, amount: nums[nums.length - 1], nums, section };
    const n = nums.length, near = (x, y) => Math.abs(x - y) <= Math.max(1, 0.005 * Math.abs(y));
    if (n >= 3 && near(nums[n - 3] * nums[n - 2], nums[n - 1])) { row.qty = nums[n - 3]; row.rate = nums[n - 2]; row.fit = true; }
    else if (n >= 3 && nums[n - 3] > 0 && nums[n - 3] <= 500 && nums[n - 2] > 0) { row.qty = nums[n - 3]; row.rate = nums[n - 2]; row.misfit = true; }
    else if (n === 2 && nums[n - 2] > 0 && nums[n - 2] <= 60 && Number.isInteger(nums[n - 2]) && nums[n - 1] >= nums[n - 2]) { row.qty = nums[n - 2]; row.rate = Math.round(nums[n - 1] / nums[n - 2] * 100) / 100; row.loose = true; }
    out.rows.push(row);
  }
  const serial = out.rows.filter(r => /^\d{1,3}[.)]?\s+\S/.test(r.desc)).length;
  out.rows.forEach(r => {
    if (out.rows.length >= 3 && serial / out.rows.length >= 0.5) r.desc = r.desc.replace(/^\d{1,3}[.)]?\s+/, "");
    r.cat = categorise(r.desc, r.section); delete r.section;
    if (r.cat === "tax") out.gstLines.push(r);
  });
  out.statedTotal = grand != null ? grand : anyTotal;
  return out;
}

function matchLists(desc, ITEMS) {
  for (const l of ITEMS.lists) for (const it of l.items) { if (it._re.test(desc)) return { list: l.id, item: it.name }; }
  return null;
}
function nights(a, b) { if (!a || !b) return null; const n = Math.round((new Date(b) - new Date(a)) / 864e5); return n >= 0 ? n : null; }

const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && !isNaN(new Date(d)) && new Date(d).toISOString().slice(0, 10) === d;
const orderOn = (orders, d) => isDate(d) ? orders.find(o => d >= o.from && d <= o.to) || null : null;
/* Why the procedure date cannot be used, or "" when it can. The admission date is never used in its place. */
function dateDoubt(ctx, orders, what) {
  const d = ctx.procedureDate;
  if (!isDate(d)) return "the date of the procedure is not entered";
  if ((isDate(ctx.admit) && d < ctx.admit) || (isDate(ctx.discharge) && d > ctx.discharge)) return `the procedure date ${d} falls outside the stay`;
  return orderOn(orders, d) ? "" : `no ${what} price order checked by Claimology covers a procedure on ${d}`;
}
/* "bms", "des", or null when the line does not settle it */
function stentType(desc) {
  if (/\b(ptca|angioplast\w*|package|procedure|surgery|implantation|deployment|balloon|graft|peripheral|carotid|renal|iliac|femoral|aortic|venous|intracranial)\b|\bnon[- ]?(drug|des)|\bdrug[- ]?coated|\bdcs\b/i.test(desc)) return null;
  const bms = /\b(bms|bare[- ]?metal)\b/i.test(desc), des = /\bdes\b|\bdrug[- ]?elut|\b(siro|evero|zotaro|bio)limus|\bbvs\b|\bbio-?(resorb|degrad)/i.test(desc);
  return bms === des ? null : bms ? "bms" : "des";
}

/* The audit. ctx: {procedureDate, implantGst (5, 0, or null when unconfirmed), admit, discharge, roomLimit, billTotal, dischargeDelay, pharmacyForced} */
function audit(rows, ctx, ITEMS) {
  const F = [], add = (sev, title, detail, amount, rules, idx) => F.push({ sev, title, detail, amount: amount || 0, rules: rules || [], rows: idx || [] });
  const live = rows.map((r, i) => ({ ...r, i })).filter(r => r.desc && isFinite(r.amount));
  const items = live.filter(r => r.cat !== "tax");
  const sum = items.reduce((s, r) => s + r.amount, 0), taxSum = live.filter(r => r.cat === "tax").reduce((s, r) => s + r.amount, 0);

  // 1. arithmetic, only when the bill clearly has quantity, rate and amount columns, or the row was typed in
  const three = items.filter(r => r.nums && r.nums.length >= 3), structured = three.length >= 4 && three.filter(r => r.fit).length / three.length >= 0.6;
  items.filter(r => r.qty && r.rate && (r.manual || (structured && r.misfit))).forEach(r => {
    const exp = Math.round(r.qty * r.rate * 100) / 100;
    if (Math.abs(exp - r.amount) <= Math.max(1, 0.005 * r.amount)) return;
    if (exp < r.amount) add("refund", "Quantity and rate do not give the amount", `"${r.desc}": ${r.qty} x ${inr(r.rate)} is ${inr(exp)}, but ${inr(r.amount)} is billed.`, r.amount - exp, ["bill_itemised_right"], [r.i]);
    else add("ask", "Quantity and rate do not give the amount", `"${r.desc}": ${r.qty} x ${inr(r.rate)} is ${inr(exp)}, but ${inr(r.amount)} is shown. Ask which figure is right.`, 0, ["bill_itemised_right"], [r.i]);
  });

  // 2. total
  const stated = +ctx.billTotal || null;
  if (stated && Math.abs(stated - (sum + taxSum)) > Math.max(2, 0.002 * stated)) {
    const diff = stated - (sum + taxSum);
    add(diff > 0 ? "ask" : "info", "The lines do not add up to the bill total", diff > 0
      ? `The lines read here add up to ${inr(sum + taxSum)}. The bill total is ${inr(stated)}. Ask the hospital to show the items behind the remaining ${inr(diff)}, or add the missing lines to the table.`
      : `The lines read here add up to ${inr(sum + taxSum)}, which is more than the bill total of ${inr(stated)}. A discount or a line read twice may explain it. Check the table.`, diff > 0 ? diff : 0, ["bill_itemised_right"]);
  }

  // 3. duplicates
  const seen = {};
  items.forEach(r => { if (["room", "icu", "nursing", "consult"].includes(r.cat)) return; const k = [norm(r.desc), r.amount, r.date || "", r.qty || ""].join("|"); (seen[k] = seen[k] || []).push(r); });
  Object.values(seen).filter(g => g.length > 1).forEach(g => {
    const med = g[0].cat === "pharmacy" || g[0].cat === "consumable";
    if (med && !g[0].date) return;
    add("ask", "Same line billed more than once", `"${g[0].desc}" at ${inr(g[0].amount)} appears ${g.length} times${g[0].date ? " on " + g[0].date : ""}. Ask the hospital to confirm from the case sheet that it was done or given ${g.length} times.`, g[0].amount * (g.length - 1), ["bill_itemised_right"], g.map(r => r.i));
  });

  // 4. days billed against the stay
  const n = nights(ctx.admit, ctx.discharge), bed = items.filter(r => r.cat === "room" || r.cat === "icu"), days = bed.reduce((s, r) => s + (r.qty || 1), 0);
  if (n != null && bed.length && days > n + 1) {
    const perDay = bed.reduce((s, r) => s + r.amount, 0) / days;
    add("refund", "More bed days billed than the stay", `Room and ICU lines add up to ${days} days. Admission ${ctx.admit} to discharge ${ctx.discharge} is ${n} night${n === 1 ? "" : "s"}, which spans ${n + 1} calendar days at most. Ask for the ${days - n - 1} extra day${days - n - 1 === 1 ? "" : "s"} to be removed.`, perDay * (days - n - 1), ["bill_itemised_right"], bed.map(r => r.i));
  }
  const visits = items.filter(r => r.cat === "consult").reduce((s, r) => s + (r.qty || 1), 0);
  if (n != null && visits > 0) add("info", "Doctor visits billed", `${visits} doctor visit${visits === 1 ? "" : "s"} billed over a stay of ${n} night${n === 1 ? "" : "s"}. Match the count with the doctor's notes in the case sheet.`, 0, ["bill_itemised_right"]);

  // 5. the four lists
  const by = { I: [], II: [], III: [], IV: [] };
  items.forEach(r => { if (["room", "icu", "surgery", "consult", "package", "implant"].includes(categorise(r.desc)) || /^\W*(tab|cap|inj|syp|syr|susp|oint)\b/i.test(r.desc)) return; const m = matchLists(r.desc, ITEMS); if (m) { r.list = m; by[m.list].push(r); } });
  const names = g => g.map(r => `"${r.desc}" ${inr(r.amount)}`).join("; "), tot = g => g.reduce((s, r) => s + r.amount, 0);
  const sub = { II: "the room charge", III: "the procedure charge", IV: "the cost of treatment" };
  ["II", "III", "IV"].forEach(k => { if (by[k].length) add("ask", `Billed separately, though usually part of ${sub[k]}`, `${names(by[k])}. Health policies commonly list these as items to be subsumed into ${sub[k]}, so the insurer is likely to refuse them and the hospital may recover them from you. Ask the hospital why they are billed separately and ask for them to be removed.`, tot(by[k]), ["bill_irdai_lists_2020", "bill_rates_display"], by[k].map(r => r.i)); });
  if (by.I.length) add("insurer", "Items the insurer usually does not pay", `${names(by.I)}. These are optional items in the standard list health policies use. Check the list of excluded items in your policy; if your policy or a consumables add-on covers them, the insurer cannot deduct them.`, tot(by.I), ["bill_no_other_deductions", "bill_irdai_lists_2020"], by.I.map(r => r.i));

  // 6. unexplained and lump-sum lines
  const vague = items.filter(r => !r.list && /\b(misc\w*|sundry|other charges?|others|incidental|service charges?|surcharge|facility fee|hospital charges?)\b/i.test(r.desc));
  if (vague.length) add("ask", "Charges with no explanation", `${names(vague)}. Ask what each covers and which displayed rate it is charged under.`, tot(vague), ["bill_itemised_right", "bill_rates_display"], vague.map(r => r.i));
  const lump = items.filter(r => ["pharmacy", "consumable", "investigation"].includes(r.cat) && r.qty == null && r.amount >= 1000 && /\b(pharmacy|medicines?|drugs?|consumables?|disposables?|lab(oratory)?|investigations?|tests?)\b.{0,12}$/i.test(r.desc));
  if (lump.length) add("format", "Lump-sum lines without a break-up", `${names(lump)}. Ask for the item-wise break-up: each medicine with batch number, quantity and MRP, and each test with its rate.`, 0, ["bill_itemised_right", "bill_format_is19493"], lump.map(r => r.i));
  const noQty = items.filter(r => r.qty == null).length;
  if (items.length >= 5 && noQty / items.length > 0.5 && !lump.length) add("format", "Most lines show no quantity or unit price", `${noQty} of ${items.length} lines show only an amount. Ask for a detailed bill with quantity, unit price and total for each line.`, 0, ["bill_itemised_right", "bill_format_is19493"]);

  // 7. stents and knee implants
  items.filter(r => /\bstents?\b/i.test(r.desc) && !/\b(ureter|biliar|oesophag|esophag|dj|double j|urethra|pancrea|colon|trache)/i.test(r.desc)).forEach(r => {
    const unit = r.rate || r.amount / (r.qty || 1), o = orderOn(STENT_ORDERS, ctx.procedureDate), type = stentType(r.desc);
    const gst = ctx.implantGst === 5 || ctx.implantGst === 0 ? ctx.implantGst : null;
    const doubt = [dateDoubt(ctx, STENT_ORDERS, "stent"), type ? "" : "the line does not settle whether it is one bare metal or drug eluting coronary stent", gst == null ? "the GST on the stent is not confirmed" : ""].filter(Boolean);
    if (doubt.length) {
      add("ask", "Coronary stent price: manual verification needed", `"${r.desc}" is billed at ${inr(unit)} each. No excess is worked out because ${doubt.join("; ")}. Ask the hospital for the procedure date, the stent type on the implant sticker, and the invoice showing the GST. Then compare the price with the NPPA ceiling in force on that date (nppa.gov.in). If the line is a stent of another kind, ignore this.`, 0, o ? [o.rule] : ["bill_itemised_right"], [r.i]);
      return;
    }
    const cap = o[type], max = Math.round(cap * (100 + gst)) / 100, kind = type === "bms" ? "bare metal" : "drug eluting";
    const basis = `The ceiling for a ${kind} coronary stent on the procedure date, ${ctx.procedureDate}, is ${inr(cap)} excluding GST (NPPA order ${o.order})${gst ? `, or ${inr(max)} with 5% GST` : ""}.`;
    if (unit > max + 1) add("refund", "Coronary stent billed above the ceiling price", `"${r.desc}" is billed at ${inr(unit)} each. ${basis} Ask for a refund of the excess. If the line is a stent of another kind, ignore this.`, Math.round((unit - max) * (r.qty || 1) * 100) / 100, [o.rule, "bill_care_at_prescribed_rates"], [r.i]);
    else add("info", "Coronary stent is within the ceiling price", `"${r.desc}" is billed at ${inr(unit)} each. ${basis} Check that the number of stents billed matches the angioplasty report and that the stent sticker is in the file.`, 0, [o.rule], [r.i]);
  });
  const knee = items.filter(r => /\b(knee|tkr|femoral component|tibial (tray|component|insert)|patella)\b/i.test(r.desc) && r.cat === "implant" || /\b(femoral component|tibial (tray|component|insert)|patellar? (component|button))\b/i.test(r.desc));
  if (knee.length) {
    const doubt = dateDoubt(ctx, KNEE_ORDERS, "knee implant"), o = orderOn(KNEE_ORDERS, ctx.procedureDate);
    if (doubt) add("ask", "Knee implant price: manual verification needed", `${names(knee)}. Whether an NPPA ceiling applied is not settled because ${doubt}. Ask the hospital for the procedure date, the implant stickers and the invoice, and check nppa.gov.in for the knee implant order in force on that date.`, 0, ["bill_itemised_right"], knee.map(r => r.i));
    else add("ask", "Knee implant components have ceiling prices", `${names(knee)}. On the procedure date, ${ctx.procedureDate}, every knee implant component had an NPPA ceiling price (order ${o.order}). Ask the hospital for the component-wise price list it must follow, the implant stickers and the invoice, and compare each component.`, 0, [o.rule, "bill_care_at_prescribed_rates"], knee.map(r => r.i));
  }

  // 8. GST
  const roomRows = items.filter(r => r.cat === "room"), icuRows = items.filter(r => r.cat === "icu");
  const taxed = live.filter(r => r.cat === "tax");
  if (taxed.length) {
    const eligible = roomRows.filter(r => (r.rate || r.amount / (r.qty || 1)) > 5000).reduce((s, r) => s + r.amount, 0), allowed = eligible * 0.05;
    if (taxSum > allowed + 2) add("refund", allowed ? "GST charged is more than 5% of the room charge" : "GST charged where none applies", `GST lines add up to ${inr(taxSum)}. GST applies only at 5% on a non-ICU room charged above Rs 5,000 a day${allowed ? `, which comes to ${inr(allowed)} on this bill` : "; no room on this bill is charged above Rs 5,000 a day"}. ICU charges and treatment carry no GST. Ask what the GST is charged on.${roomRows.length ? "" : " No room line was recognised, so check the table first."}`, taxSum - allowed, ["bill_gst_room"], taxed.map(r => r.i));
  }
  if (icuRows.some(r => /gst/i.test(r.desc))) add("refund", "GST shown on an ICU line", "ICU, CCU, ICCU and NICU charges carry no GST whatever the amount.", 0, ["bill_gst_room"], icuRows.filter(r => /gst/i.test(r.desc)).map(r => r.i));

  // 9. package
  const pk = items.filter(r => r.cat === "package");
  if (pk.length) {
    const beside = items.filter(r => ["surgery", "room", "icu", "nursing"].includes(r.cat));
    add("ask", "Package billed along with separate charges", `${names(pk)}${beside.length ? `. Billed beside it: ${names(beside.slice(0, 8))}` : ""}. Ask for the written list of what the package includes. Anything inside the package cannot be billed again outside it.`, 0, ["bill_itemised_right", "bill_schedule_states_limits"], pk.concat(beside).map(r => r.i));
  }

  // 10. medicines
  const med = items.filter(r => r.cat === "pharmacy" || r.cat === "consumable"), medTot = tot(med);
  if (medTot > 0) add("ask", "Medicines and consumables: check MRP and returns", `Medicines and consumables add up to ${inr(medTot)}${sum ? ` (${Math.round(100 * medTot / sum)}% of the bill)` : ""}. Ask for the pharmacy bill with batch number and MRP for each item. Nothing can be charged above the printed MRP. Check that unused medicines returned to the pharmacy were credited.${ctx.pharmacyForced ? " You were told to buy only from the hospital pharmacy; you have the right to buy from outside." : ""}`, 0, ctx.pharmacyForced ? ["bill_mrp", "bill_choose_pharmacy", "bill_sc_pharmacy_2025"] : ["bill_mrp", "bill_choose_pharmacy"], med.map(r => r.i));

  // 11. discharge delay
  if (ctx.dischargeDelay) add("ask", "Discharge was held up for the insurer's approval", "The insurer must give final authorisation within three hours of the hospital's discharge request. Any extra charge caused by a longer wait is the insurer's to pay, so ask the hospital to remove an extra room day from your share and bill the insurer.", 0, ["discharge_auth_3h", "discharge_delay_insurer_pays"]);

  // 12. room rent limit
  const proportion = roomProportion(items, +ctx.roomLimit || 0);
  if (proportion) add("insurer", "Your room costs more than the policy's room rent limit", `The room is billed at ${inr(proportion.rate)} a day against a policy limit of ${inr(proportion.limit)}. The room rent difference is ${inr(proportion.roomExcess)}. If the policy has a proportionate deduction clause, the insurer will also pay only ${Math.round(proportion.ratio * 100)}% of the charges that clause names. On this bill that is a further cut of about ${inr(proportion.narrow)} if the clause leaves out medicines, consumables, implants and tests, and about ${inr(proportion.wide)} if it covers every head. The policy schedule must state the clause. Read it before accepting the deduction.`, 0, ["bill_schedule_states_limits", "bill_no_other_deductions"]);

  // 13. estimate given at admission
  const est = ctx.estimate ? compareEstimate(items, sum + taxSum, ctx.estimate, +ctx.billTotal || 0) : null;
  if (est && est.over > 1) add("ask", "Bill is above the estimate given at admission", `The estimate was ${inr(est.totalEst)} and the bill is ${inr(est.totalBilled)}, ${inr(est.over)} (${est.pct}%) more.${est.rows.filter(r => r.diff > 1).length ? " Heads above the estimate: " + est.rows.filter(r => r.diff > 1).map(r => `${r.name} ${inr(r.est)} estimated, ${inr(r.billed)} billed`).join("; ") + "." : ""} Ask the hospital to explain in writing what changed after the estimate, and whether you were told before the extra cost was incurred.`, est.over, ["bill_expected_costs", "bill_itemised_right"]);

  const order = { refund: 0, ask: 1, insurer: 2, format: 3, info: 4 };
  F.sort((a, b) => order[a.sev] - order[b.sev] || b.amount - a.amount);
  const cats = {}; items.forEach(r => cats[r.cat] = (cats[r.cat] || 0) + r.amount);
  return { findings: F, sum, taxSum, cats, nights: n, estimate: est,
    refund: F.filter(f => f.sev === "refund").reduce((s, f) => s + f.amount, 0),
    ask: F.filter(f => f.sev === "ask").reduce((s, f) => s + f.amount, 0),
    insurer: F.filter(f => f.sev === "insurer").reduce((s, f) => s + f.amount, 0) };
}

function roomProportion(items, limit) {
  const room = items.filter(r => r.cat === "room"); if (!limit || !room.length) return null;
  const days = room.reduce((s, r) => s + (r.qty || 1), 0), amt = room.reduce((s, r) => s + r.amount, 0), rate = amt / days;
  if (rate <= limit + 1) return null;
  const ratio = limit / rate, cut = 1 - ratio, t = c => items.filter(r => c.includes(r.cat)).reduce((s, r) => s + r.amount, 0);
  const linked = t(["surgery", "consult", "nursing", "package", "other", "admin"]), rest = t(["pharmacy", "consumable", "implant", "investigation"]);
  return { rate, limit, ratio, roomExcess: amt - limit * days, narrow: linked * cut, wide: (linked + rest) * cut };
}

/* Insurer deductions. Each: {reason, amount}. */
const DEDUCT = [
  ["ped", /pre-?exist|\bped\b|waiting period|exclusion/i, "Pre-existing disease, waiting period or exclusion", "Ask for the exact policy clause and the document that shows it applies. Open the matching evidence card on the Evidence cards tab.", ["rejection_reasons_in_writing", "bill_no_other_deductions"]],
  ["room", /proportion|room rent|room categor|eligib|entitle|higher room|room upgrade/i, "Room rent limit or proportionate deduction", "Ask which policy section allows it and which heads it was applied to. The policy must state its proportionate deduction clause. Read the clause to see which heads it names. If it leaves out medicines, consumables, implants or tests and the cut was applied to them, contest it.", ["bill_schedule_states_limits", "rejection_reasons_in_writing"]],
  ["copay", /co-?pay/i, "Co-payment", "Check the percentage against your policy schedule. It should be applied once, on the admissible amount.", ["bill_schedule_states_limits"]],
  ["sublimit", /sub-?limit|capping|capped|disease limit|ailment limit|package limit/i, "Sub-limit", "Check the limit against your policy schedule. A limit that is not in the policy document cannot be applied.", ["bill_schedule_states_limits", "bill_no_other_deductions"]],
  ["deductible", /deductible/i, "Deductible", "Check the amount against your policy schedule.", ["bill_schedule_states_limits"]],
  ["customary", /reasonable|customary|r ?& ?c\b|tariff|\bppn\b|gipsa|package rate|agreed rate|over ?charg|excess (of|charged)|soc\b/i, "Reasonable and customary charges, or hospital tariff", "Ask the insurer for the rate it compared with and the policy clause it relies on. In a cashless claim, ask the hospital whether its agreement with the insurer lets it recover this difference from you.", ["rejection_reasons_in_writing", "bill_no_other_deductions"]],
  ["nonmedical", /non[- ]?medical|non[- ]?payable|not payable|\bnme\b|consumable|disposable|non[- ]?admissible|inadmissible/i, "Non-medical or non-payable items", "Ask for the item-wise list and the policy clause for each item. An item your policy does not exclude cannot be deducted. If you hold a consumables add-on, say so.", ["bill_no_other_deductions", "rejection_reasons_in_writing"]],
  ["documents", /document|bill not|not submitted|prescription|report not|original|not available|missing|break ?up/i, "Documents not submitted", "A claim cannot be rejected or closed for want of documents. The insurer or TPA collects them from the hospital. Send what you hold and state this rule.", ["no_rejection_for_delay_or_documents", "insurer_collects_documents_from_hospital", "documents_asked_in_one_go"]],
  ["discount", /discount|\bmou\b/i, "Hospital discount", "A discount the hospital gives the insurer is between those two. Ask the hospital to confirm in writing that it will not recover this amount from you.", ["rejection_reasons_in_writing"]],
  ["unrelated", /not related|unrelated|not justified|not required|evaluation|investigation|not indicated|medical necessity/i, "Treatment or tests called unrelated or unnecessary", "Ask for the medical opinion relied on. Get a short note from the treating doctor on why each item was needed.", ["rejection_reasons_in_writing", "repudiation_needs_claims_review_committee"]],
];
function auditDeductions(list, m) {
  const out = list.filter(d => d.reason || d.amount).map(d => {
    const hit = DEDUCT.find(x => x[1].test(d.reason || ""));
    return hit ? { ...d, type: hit[0], label: hit[2], advice: hit[3], rules: hit[4] }
      : { ...d, type: "unknown", label: "Reason not clear", advice: "Ask the insurer to state the reason and the specific policy term for this deduction in writing.", rules: ["rejection_reasons_in_writing", "bill_no_other_deductions"] };
  });
  const total = out.reduce((s, d) => s + (+d.amount || 0), 0), claimed = +m.claimed || 0, paid = +m.paid || 0;
  const gap = claimed && paid ? claimed - paid - total : 0;
  let interest = null;
  if (m.intimated && m.paidOn && paid) {
    const days = nights(m.intimated, m.paidOn), sub = m.submitted ? nights(m.submitted, m.paidOn) : null;
    if (sub != null && sub > 15 && days > 0) interest = { days, late: sub - 15, rate: m.bankRate ? +m.bankRate + 2 : null, amount: m.bankRate ? paid * (+m.bankRate + 2) / 100 * days / 365 : null };
  }
  return { list: out, total, gap, interest };
}

/* Estimate given at admission, by head. est: {total, heads: {room: n, ...}} */
const EST_HEADS = [["room", "Room and nursing", ["room", "nursing"]], ["icu", "ICU", ["icu"]], ["procedure", "Procedure or package", ["surgery", "package"]],
  ["consult", "Doctor visits", ["consult"]], ["tests", "Tests", ["investigation"]], ["medicines", "Medicines and consumables", ["pharmacy", "consumable"]],
  ["implant", "Implant or device", ["implant"]], ["other", "Other charges and tax", ["admin", "other", "tax"]]];
function compareEstimate(items, linesTotal, est, billTotal) {
  const heads = est.heads || {}, by = c => items.filter(r => c.includes(r.cat)).reduce((s, r) => s + r.amount, 0);
  const tax = Math.max(0, linesTotal - items.reduce((s, r) => s + r.amount, 0));
  const rows = EST_HEADS.filter(h => +heads[h[0]] > 0).map(([id, name, cats]) => {
    const billed = by(cats) + (id === "other" ? tax : 0), e = +heads[id];
    return { id, name, est: e, billed, diff: billed - e, pct: Math.round(100 * (billed - e) / e) };
  });
  const totalEst = +est.total || rows.reduce((s, r) => s + r.est, 0), totalBilled = Math.max(billTotal || 0, linesTotal);
  if (!totalEst) return null;
  return { rows, totalEst, totalBilled, over: totalBilled - totalEst, pct: Math.round(100 * (totalBilled - totalEst) / totalEst) };
}

/* Government scheme: money taken from a scheme patient, or treatment refused. s: {scheme, paid, paidFor, receipt, refused} */
const SCHEMES = { pmjay: "Ayushman Bharat PM-JAY", vayvandana: "Ayushman Vay Vandana (PM-JAY for people aged 70 or above)", state: "a State government health scheme", cghs: "CGHS", none: "" };
function schemeAdvice(s) {
  const F = [], central = s.scheme === "pmjay" || s.scheme === "vayvandana", paid = +s.paid || 0;
  if (!s.scheme || s.scheme === "none") return F;
  const where = central ? "Register a grievance on cgrms.pmjay.gov.in or call the toll-free number 14555." : s.scheme === "state" ? "Complain to your State's scheme helpline or the State Health Agency. Where the State scheme runs together with PM-JAY, the number 14555 and cgrms.pmjay.gov.in also take the grievance." : "Write to the CGHS wellness centre and the Additional Director, CGHS, of your city.";
  if (paid > 0) F.push({ sev: "refund", title: "Money taken from a scheme patient", amount: paid,
    detail: `You were treated under ${SCHEMES[s.scheme]} and paid ${inr(paid)}${s.paidFor ? " for " + s.paidFor : ""}.${central ? " Treatment under PM-JAY at an empanelled hospital is free and cashless, and the cover includes tests and medicines for 3 days before and 15 days after the stay." : s.scheme === "cghs" ? " A CGHS-empanelled hospital must charge CGHS package rates." : ""} Ask the hospital for a written reason and a refund. ${where} If the treatment was outside the scheme's packages, or the year's cover was used up, the hospital may charge; ask it to say so in writing.${s.receipt ? "" : " Ask for a receipt for every payment, and keep UPI or card records as proof."}`,
    rules: central ? ["pmjay_cashless_free", "pmjay_cover", "pmjay_grievance"] : s.scheme === "cghs" ? ["cghs_rates"] : ["bill_care_at_prescribed_rates"] });
  if (s.refused) F.push({ sev: "refund", title: "Hospital refused treatment under the scheme", amount: 0,
    detail: `An empanelled hospital cannot deny treatment to an eligible beneficiary. ${where} Note the date, time and the name of the person who refused.`, rules: central ? ["pmjay_no_denial", "pmjay_grievance"] : ["pmjay_no_denial"] });
  return F;
}

/* Am I covered: a guide, not a decision. a: {age70, listed, cghs, esi, state, privatePolicy} */
function coverageGuide(a) {
  const out = [];
  if (a.age70) out.push({ title: "Ayushman Vay Vandana card", detail: "Every Indian citizen aged 70 or above qualifies for PM-JAY cover up to Rs 5 lakh a year, whatever the income, on a separate card. Apply at beneficiary.nha.gov.in or in the Ayushman app; Aadhaar is needed.", link: "https://beneficiary.nha.gov.in/", rules: ["pmjay_70plus"] });
  if (a.listed !== "no") out.push({ title: "Ayushman Bharat PM-JAY", detail: "Check whether your family is listed: open beneficiary.nha.gov.in, choose 'Am I eligible', and search by ration card or Aadhaar. Listed families get up to Rs 5 lakh a year of free, cashless treatment at empanelled hospitals, including tests and medicines for 3 days before and 15 days after the stay.", link: "https://beneficiary.nha.gov.in/", rules: ["pmjay_cover", "pmjay_cashless_free"] });
  if (a.cghs) out.push({ title: "CGHS", detail: "Show the CGHS card at an empanelled hospital. Empanelled hospitals must charge CGHS package rates, so a higher rate on the bill is a question to raise.", link: "https://cghs.mohfw.gov.in/", rules: ["cghs_rates"] });
  if (a.esi) out.push({ title: "ESI", detail: "If you are an insured employee under ESIC, ask your ESI dispensary or hospital for treatment or a referral before going to a private hospital.", link: "https://www.esic.gov.in/", rules: [] });
  if (a.state) out.push({ title: "Your State's scheme", detail: "Many States run their own health scheme, often together with PM-JAY. Check your State Health Agency's website for the hospital list and packages, or call 14555.", link: "https://pmjay.gov.in/", rules: ["pmjay_grievance"] });
  if (a.privatePolicy) out.push({ title: "Your own or employer's policy", detail: "Use 'Check the insurer's deductions' below, and the Evidence cards tab if the claim was rejected.", link: "", rules: [] });
  out.push({ title: "What to carry to the hospital", detail: "The scheme or insurance card, Aadhaar, the ration card if your family was identified through it, and any referral letter. At an empanelled hospital, ask for the Ayushman (Arogya Mitra) desk before admission.", link: "", rules: [] });
  return out;
}

/* Short plain-text summary for WhatsApp */
function shareText(a, url, scheme) {
  if (!a) return "";
  const top = a.findings.filter(f => f.sev === "refund" || f.sev === "ask").slice(0, 5);
  const L = ["Hospital bill check (Claimology)", `Bill: ${inr(a.sum + a.taxSum)}`, `To ask back as a refund: ${inr(a.refund)}`, `To question with the hospital: ${inr(a.ask)}`];
  if (a.insurer) L.push(`Insurer may not pay: ${inr(a.insurer)}`);
  if (a.estimate && a.estimate.over > 1) L.push(`Above the admission estimate by ${inr(a.estimate.over)} (${a.estimate.pct}%)`);
  (scheme || []).forEach(f => L.push(`${f.title}${f.amount ? ": " + inr(f.amount) : ""}`));
  if (top.length) { L.push("", "Main points:"); top.forEach((f, i) => L.push(`${i + 1}. ${f.title}${f.amount ? " - " + inr(f.amount) : ""}`)); }
  L.push("", "These are questions for the hospital, to check against the records.");
  if (url) L.push("Check a bill free: " + url);
  return L.join("\n");
}

const api = { parseBill, compareEstimate, schemeAdvice, coverageGuide, shareText, EST_HEADS, SCHEMES, audit, auditDeductions, categorise, parseDate, toNum, nights, inr, CAT_NAME, STENT_ORDERS, KNEE_ORDERS, stentType, roomProportion,
  prepare(ITEMS) { ITEMS.lists.forEach(l => l.items.forEach(it => { it._re = new RegExp(it.pattern, "i"); })); return ITEMS; } };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Bill = api;
})(typeof window !== "undefined" ? window : globalThis);
