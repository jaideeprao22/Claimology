// Run: node tests/bill.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const B = require("../bill.js"), root = path.join(__dirname, "..");
const ITEMS = B.prepare(JSON.parse(fs.readFileSync(path.join(root, "data/bill_items.json"))));
const RULES = new Set([...JSON.parse(fs.readFileSync(path.join(root, "data/rules.json"))), ...JSON.parse(fs.readFileSync(path.join(root, "data/bill_rules.json")))].map(r => r.id));
const p = B.parseBill(fs.readFileSync(path.join(root, "samples/sample-bill.txt"), "utf8"));
assert.strictEqual(p.rows.length, 26, "rows read: " + p.rows.length);
assert.strictEqual(p.admit, "2026-11-12"); assert.strictEqual(p.discharge, "2026-11-15");
assert.strictEqual(p.statedTotal, 302730);
const a = B.audit(p.rows, { admit: p.admit, discharge: p.discharge, billTotal: p.statedTotal, roomLimit: 5000, dischargeDelay: true, pharmacyForced: true }, ITEMS);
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
