"""Build Claimology data files from the open Bima Nyay dataset (MIT License).
Usage: python3 scripts/build_data.py /path/to/bima-nyay
Writes data/awards.json and data/rules.json. Complainant names are left out."""
import json, re, sys, collections, pathlib

src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / "data"
CONDITIONS = json.load(open(out / "conditions.json"))
pats = [(c["id"], re.compile(c["pattern"], re.I)) for c in CONDITIONS]

def insurer(s):
    s = re.sub(r"\b(the|co\.?|company|ltd\.?|limited|pvt\.?|private)\b", " ", s or "", flags=re.I)
    s = re.sub(r"[.,]", " ", s); s = re.sub(r"\s+", " ", s).strip().title()
    s = re.sub(r"\bGen\b", "General", s).replace(" And ", " & ")
    s = re.sub(r"\b(Icici|Hdfc|Sbi|Ms|Iffco|Ergo)\b", lambda m: m.group(1).upper(), s)
    if s == "Royal Sundaram Alliance": s += " Insurance"
    return s or "Unknown"

NOTE = "5,186 Insurance Ombudsman health awards. 4,543 date from 2004 to 2014 and come from the open Bima Nyay dataset (MIT License, copyright Anish Kumar), where ground, outcome and summary were machine-written. 643 date from April 2015 to 2017 and were read from the award compilations published by the Council for Insurance Ombudsmen (cioins.co.in); their ground and outcome are keyword tags, checked by hand on samples, and their summary is a sentence built from those tags. Complainant names are left out. Condition tags are keyword matches."
awards = {}
for l in open(src / "data/processed/gic-awards.jsonl"):
    a = json.loads(l); awards[a["id"]] = a
rows = []
for l in open(src / "data/processed/gic-labels.jsonl"):
    x = json.loads(l)
    if not x.get("is_health_claim"): continue
    a = awards.get(x["id"], {})
    text = x.get("facts") or ""
    conds = [cid for cid, p in pats if p.search(text)]
    rows.append([x["id"], a.get("year"), (a.get("centre") or "").title(), insurer(x.get("insurer")),
                 x["reason"], x["outcome"], x.get("facts") or "", conds, a.get("case_no") or ""])
cio = out / "awards_cio_2015_2017.json"  # made by scripts/extract_cio.py
if cio.exists(): rows += json.load(open(cio))
json.dump({"note": NOTE,
           "fields": ["id", "year", "centre", "insurer", "ground", "outcome", "summary", "conditions", "case_no"],
           "rows": rows}, open(out / "awards.json", "w"), ensure_ascii=False, separators=(",", ":"))
rules = [r for r in json.load(open(src / "sources/rules.json")) if r["status"] == "in_force"]
json.dump(rules, open(out / "rules.json", "w"), ensure_ascii=False, indent=1)
won = {"allowed", "partly_allowed", "settled"}
print(len(rows), "awards;", len(rules), "rules; won %.1f%%" % (100 * sum(r[5] in won for r in rows) / len(rows)))
c = collections.Counter((r[4], k) for r in rows for k in r[7])
for (g, k), n in c.most_common(12):
    w = sum(1 for r in rows if r[4] == g and k in r[7] and r[5] in won)
    print(g, k, n, "%.1f" % (100 * w / n))
print(collections.Counter(r[3] for r in rows).most_common(12))
