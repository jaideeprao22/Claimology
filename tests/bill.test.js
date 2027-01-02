// Run: node tests/bill.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const B = require("../bill.js"), root = path.join(__dirname, "..");
const ITEMS = B.prepare(JSON.parse(fs.readFileSync(path.join(root, "data/bill_items.json"))));
const RULES = new Set([...JSON.parse(fs.readFileSync(path.join(root, "data/rules.json"))), ...JSON.parse(fs.readFileSync(path.join(root, "data/bill_rules.json")))].map(r => r.id));
const p = B.parseBill(fs.readFileSync(path.join(root, "samples/sample-bill.txt"), "utf8"));
assert.strictEqual(p.rows.length, 26, "rows read: " + p.rows.length);
assert.strictEqual(p.admit, "2026-11-12"); assert.strictEqual(p.discharge, "2026-11-15");
assert.strictEqual(p.statedTotal, 302730);
const a = B.audit(p.rows, { procedureDate: "2026-11-13", implantGst: 5, admit: p.admit, discharge: p.discharge, billTotal: p.statedTotal, roomLimit: 5000, dischargeDelay: true, pharmacyForced: true }, ITEMS);
const has = t => a.findings.find(f => f.title.includes(t));
const must = (t, amt) => { const f = has(t); assert.ok(f, "missing finding: " + t); if (amt != null) assert.ok(Math.abs(f.amount - amt) < 1, `${t}: ${f.amount} != ${amt}`); return f; };
must("More bed days billed", (32500 + 12000) / 6 * 2);          // 6 days billed, 3 nights -> 4 days at most
must("Coronary stent billed above", 58000 - 39186.03 * 1.05);
must("Quantity and rate do not give", 260 - 240);                // atorvastatin 10 x 24
must("Same line billed more than once", 3200);                   // 2D echo twice on one date
must("GST charged is more than 5%", 4875 - 32500 * 0.05);
must("part of the room charge", 1200 + 2750);                    // documentation + miscellaneous
must("part of the procedure charge", 90 + 140);                  // blade + cotton
must("part of the cost of treatment", 1500);                     // admission
must("Items the insurer usually does not pay", 6500 + 720 + 360); // kit, gloves, diaper
must("Lump-sum lines"); must("Medicines and consumables"); must("Discharge was held up"); must("room rent limit");
a.findings.forEach(f => f.rules.forEach(id => assert.ok(RULES.has(id), "unknown rule id " + id)));
assert.ok(!has("do not add up"), "sample totals should reconcile: " + (a.sum + a.taxSum));
// a clean bill gives no refund finding
const clean = B.parseBill("Admission Date: 01-Dec-2026\nDischarge Date: 03-Dec-2026\nRoom Rent General Ward 3 2000 6000\nConsultation 3 500 1500\nCBC 1 400 400\nTotal 7900");
const c = B.audit(clean.rows, { admit: clean.admit, discharge: clean.discharge, billTotal: clean.statedTotal }, ITEMS);
assert.strictEqual(c.findings.filter(f => f.sev === "refund").length, 0, JSON.stringify(c.findings));
assert.strictEqual(clean.rows.length, 3);
// words that must not trip the lists
["Cap Omeprazole 20 mg", "Tab Combiflam", "Spirometry test", "Inj Pantoprazole 40 mg", "MRI Brain", "Oxygen charges"].forEach(d => {
  const r = B.audit([{ desc: d, amount: 100, qty: 1, rate: 100, cat: B.categorise(d) }], {}, ITEMS);
  assert.ok(!r.findings.some(f => /part of|usually does not pay/.test(f.title)), "false list match: " + d);
});
// deductions
const d = B.auditDeductions([{ reason: "Non medical expenses", amount: 8000 }, { reason: "Proportionate deduction", amount: 21000 }, { reason: "xyz", amount: 500 }],
  { claimed: 300000, paid: 260000, intimated: "2026-11-16", submitted: "2026-11-20", paidOn: "2026-12-30", bankRate: 6 });
assert.deepStrictEqual(d.list.map(x => x.type), ["nonmedical", "room", "unknown"]);
assert.strictEqual(d.gap, 300000 - 260000 - 29500); assert.strictEqual(d.interest.late, 25); assert.strictEqual(d.interest.days, 44);
d.list.forEach(x => x.rules.forEach(id => assert.ok(RULES.has(id), "unknown rule id " + id)));
console.log("all bill tests pass;", a.findings.length, "findings on the sample; refund", B.inr(a.refund), "ask", B.inr(a.ask));
// estimate, scheme, coverage, share
{
  const e = B.audit(p.rows, { admit: p.admit, discharge: p.discharge, billTotal: p.statedTotal, estimate: { total: 250000, heads: { procedure: 150000, medicines: 15000 } } }, ITEMS);
  const f = e.findings.find(x => x.title.includes("above the estimate"));
  assert.ok(f && Math.abs(f.amount - 52730) < 1, "estimate finding " + (f && f.amount));
  assert.strictEqual(e.estimate.rows.length, 2);
  assert.strictEqual(e.estimate.rows[0].billed, 18000 + 95000 + 25000 + 6500);
  assert.ok(!B.audit(p.rows, { estimate: { total: 400000 } }, ITEMS).findings.some(x => x.title.includes("above the estimate")));
  const s = B.schemeAdvice({ scheme: "pmjay", paid: 12000, paidFor: "medicines", receipt: false, refused: true });
  assert.deepStrictEqual(s.map(x => x.title), ["Money taken from a scheme patient", "Hospital refused treatment under the scheme"]);
  assert.strictEqual(B.schemeAdvice({ scheme: "none", paid: 100 }).length, 0);
  [...s, ...B.schemeAdvice({ scheme: "cghs", paid: 5 }), ...B.schemeAdvice({ scheme: "state", paid: 5 })].forEach(x => x.rules.forEach(id => assert.ok(RULES.has(id), "unknown rule id " + id)));
  const g = B.coverageGuide({ age70: true, listed: "unknown", cghs: true, esi: true, state: true, privatePolicy: true });
  assert.strictEqual(g.length, 7); g.forEach(x => x.rules.forEach(id => assert.ok(RULES.has(id), "unknown rule id " + id)));
  assert.strictEqual(B.coverageGuide({ listed: "no" }).length, 1);
  const t = B.shareText(e, "https://example.org", s);
  assert.ok(t.includes("Bill: Rs 3,02,730") && t.includes("Money taken from a scheme patient") && t.length < 1500, t);
  [...e.findings].forEach(x => x.rules.forEach(id => assert.ok(RULES.has(id), "unknown rule id " + id)));
  console.log("estimate, scheme, coverage and share tests pass");
}
// NPPA ceilings by procedure date (fictional bills)
{
  const data = JSON.parse(fs.readFileSync(path.join(root, "data/bill_rules.json")));
  B.STENT_ORDERS.forEach(o => { const r = data.find(x => x.id === o.rule); assert.deepStrictEqual([r.valid_from, r.valid_to], [o.from, o.to]); [o.bms, o.des].forEach(n => assert.ok(r.summary.includes(B.inr(n)), o.rule + " " + n)); });
  B.KNEE_ORDERS.forEach(o => { const r = data.find(x => x.id === o.rule); assert.deepStrictEqual([r.valid_from, r.valid_to], [o.from, o.to]); });
  const run = (desc, ctx, amount = 45000) => B.audit([{ desc, qty: 1, rate: amount, amount, cat: "implant" }], { implantGst: 5, ...ctx }, ITEMS);
  const DES = "Drug Eluting Stent";
  const refund = (a, amt, cap) => { const f = a.findings.find(x => x.title.includes("billed above")); assert.ok(f, JSON.stringify(a.findings)); assert.strictEqual(f.amount, amt); assert.strictEqual(a.refund, amt); assert.ok(f.detail.includes(B.inr(cap))); const s = B.shareText(a); assert.ok(s.includes("refund: " + B.inr(amt))); };
  const manual = (a, why) => { const f = a.findings.find(x => /manual verification/.test(x.title)); assert.ok(f && f.detail.includes(why), why + ": " + JSON.stringify(a.findings)); assert.strictEqual(a.refund, 0); assert.ok(a.findings.every(x => x.amount === 0 && x.sev !== "refund")); const s = B.shareText(a); assert.ok(s.includes("refund: Rs 0") && s.includes("manual verification")); };
  refund(run(DES, { procedureDate: "2026-03-31" }), 4120.20, 38933.14);
  refund(run(DES, { procedureDate: "2026-04-01" }), 3854.67, 39186.03);
  refund(run("Bare Metal Stent", { procedureDate: "2025-04-01" }, 20000), 8772.68, 10692.69);
  refund(run("Coronary stent BMS", { procedureDate: "2027-03-31" }, 20000), 8699.74, 10762.15);
  refund(run(DES, { procedureDate: "2026-04-01", implantGst: 0 }), 5813.97, 39186.03);
  manual(run(DES, {}), "date of the procedure is not entered");
  manual(run(DES, { admit: "2026-04-01", discharge: "2026-04-03" }), "date of the procedure is not entered");   // admission date is not borrowed
  ["2025-03-31", "2027-04-01"].forEach(d => manual(run(DES, { procedureDate: d }), "covers a procedure on " + d));
  manual(run(DES, { procedureDate: "2026-02-30" }), "not entered");
  manual(run(DES, { procedureDate: "2026-04-01", admit: "2026-05-01" }), "outside the stay");
  manual(run(DES, { procedureDate: "2026-04-01", implantGst: null }), "GST on the stent is not confirmed");
  ["Coronary Stent", "Stent DES/BMS", "Non drug eluting stent", "PTCA with DES stent", "Peripheral drug eluting stent"].forEach(x => manual(run(x, { procedureDate: "2026-04-01" }), "does not settle"));
  assert.ok(run(DES, { procedureDate: "2026-04-01" }, 41145.33).findings.some(x => x.title.includes("within the ceiling")));
  assert.ok(!run("DJ Stent", { procedureDate: "2026-04-01" }).findings.some(x => /Coronary/.test(x.title)));
  const KNEE = "Knee implant femoral component";
  [["2025-11-16", "bill_knee_cap_2025"], ["2026-11-15", "bill_knee_cap_2025"], ["2026-11-16", "bill_knee_cap"], ["2027-01-15", "bill_knee_cap"]].forEach(([d, id]) => { const f = run(KNEE, { procedureDate: d }).findings.find(x => /Knee/.test(x.title)); assert.ok(f.title.includes("have ceiling prices") && f.rules.includes(id), d); });
  ["2027-01-16", "2025-11-15", ""].forEach(d => { const a = run(KNEE, { procedureDate: d }); manual(a, d ? "covers a procedure on " + d : "not entered"); assert.ok(!a.findings.some(x => x.rules.some(r => /knee_cap/.test(r)))); });
  console.log("stent and knee date tests pass");
}
