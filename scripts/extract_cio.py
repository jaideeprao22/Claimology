"""Extract health awards from Insurance Ombudsman award compilations (PDF text) published by the
Council for Insurance Ombudsmen at cioins.co.in/GIC/...

Usage: python3 scripts/extract_cio.py out.json file1.txt [file2.txt ...]
       (make each .txt first with: pdftotext -layout file.pdf file.txt)

Only these fields are kept: year, centre, insurer, ground, outcome, conditions, complaint number.
The award text itself, and every complainant name, address, hospital and policy number, is discarded.
Ground and outcome are keyword tags; the summary is a sentence built from those tags."""
import json, re, sys, pathlib

DATA = pathlib.Path(__file__).resolve().parent.parent / "data"
CONDS = [(c["id"], re.compile(c["pattern"], re.I)) for c in json.load(open(DATA / "conditions.json"))]
CENTRES = {"AHD": "Ahmedabad", "BNG": "Bengaluru", "BHP": "Bhopal", "BHU": "Bhubaneswar", "CHD": "Chandigarh",
           "CHN": "Chennai", "DEL": "Delhi", "GUW": "Guwahati", "HYD": "Hyderabad", "JPR": "Jaipur", "KOC": "Kochi",
           "ERN": "Kochi", "KOL": "Kolkata", "LUC": "Lucknow", "MUM": "Mumbai", "NOI": "Noida", "PAT": "Patna",
           "PUN": "Pune", "PUNE": "Pune"}
INSURERS = [  # (pattern, canonical name as used in the existing data)
    (r"new\s*india", "New India Assurance"), (r"united\s*india", "United India Insurance"),
    (r"national\s*(?:india\s*)?ins", "National Insurance"), (r"oriental", "Oriental Insurance"),
    (r"star\s*health", "Star Health & Allied Insurance"), (r"icici", "ICICI Lombard General Insurance"),
    (r"bajaj", "Bajaj Allianz General Insurance"), (r"hdfc", "HDFC ERGO General Insurance"),
    (r"apollo\s*munich", "Apollo Munich Health Insurance"), (r"max\s*bupa", "Max Bupa Health Insurance"),
    (r"religare|care\s*health", "Religare Health Insurance"), (r"cigna|ttk", "Cigna TTK Health Insurance"),
    (r"reliance", "Reliance General Insurance"), (r"royal\s*sundaram", "Royal Sundaram General Insurance"),
    (r"chola", "Cholamandalam MS General Insurance"), (r"iffco", "IFFCO Tokio General Insurance"),
    (r"tata\s*aig", "Tata AIG General Insurance"), (r"future\s*generali", "Future Generali India Insurance"),
    (r"sbi\s*gen", "SBI General Insurance"), (r"l\s*&\s*t|l&t", "L&T General Insurance"),
    (r"universal\s*sompo", "Universal Sompo General Insurance"), (r"bharti", "Bharti AXA General Insurance"),
    (r"liberty", "Liberty General Insurance"), (r"magma", "Magma HDI General Insurance"),
    (r"shriram", "Shriram General Insurance"), (r"raheja|qbe", "Raheja QBE General Insurance"),
]
GROUNDS = [  # checked in this order; first match wins
    ("room_rent", r"room\s*rent|room\s*category|proportionate\s*deduction"),
    ("non_disclosure", r"non[-\s]?disclosure|suppression|concealment|mis-?representation|did not disclose|not disclosed"),
    ("ped", r"pre[-\s]?exist|\bPED\b"),
    ("waiting_period", r"waiting\s*period|first\s*(?:two|2|three|3|four|4)\s*years|first\s*30\s*days|first\s*year\s*of\s*(?:the\s*)?polic|exclusion\s*(?:clause\s*)?4\.3"),
    ("lapsed", r"break\s*in\s*(?:the\s*)?(?:policy|insurance|cover)|policy\s*(?:had\s*)?lapsed|not\s*in\s*force|gap\s*(?:in|of|between)\s*(?:the\s*)?(?:policy|renewal|cover)"),
    ("documents", r"late\s*intimation|delay(?:ed)?\s*in\s*(?:intimation|submission|submitting|filing)|time[-\s]?barred|non[-\s]?submission|documents\s*(?:were\s*)?not\s*(?:submitted|furnished)"),
    ("not_necessary", r"(?:not|no)\s*(?:\w+\s*){0,3}(?:required|necessary|warranted)\W+(?:\w+\W+){0,4}hospitali[sz]|hospitali[sz]\w*\s*(?:\w+\s*){0,4}(?:not|no)\s*(?:\w+\s*){0,2}(?:required|necessary|warranted)|\bOPD\b|out[-\s]?patient|for\s*(?:the\s*)?purpose\s*of\s*(?:investigation|evaluation|diagnosis)|observation\s*only|domiciliary|required\s*no\s*hospitali|confinement\s*(?:is\s*|was\s*)?not\s*(?:required|necessary)|investigation\s*purpose|minimum\s*(?:period\s*of\s*)?hospitali|(?:less\s*than|more\s*than|minimum\s*of)\s*24\s*hours"),
    ("cashless_denied", r"cashless\W+(?:\w+\W+){0,4}(?:denied|rejected|refused|declined)"),
    ("non_payable", r"reasonable\s*(?:and|&)\s*customary|partial(?:ly)?\s*(?:settle|repudiat|paid)|deduct|non[-\s]?payable|disallow|balance\s*(?:amount|claim)|short\s*settle|sub[-\s]?limit|less\s*amount|inadequate\s*amount|lesser\s*amount"),
    ("exclusion", r"exclu|alcohol|intoxicat|cosmetic|self[-\s]?inflicted"),
]
GROUNDS = [(g, re.compile(p, re.I)) for g, p in GROUNDS]
OUT_SETTLED = re.compile(r"(?:agreed|ready|willing)\s*to\s*(?:pay|settle|reconsider)|(?:complaint|grievance)\s*(?:is|was|has\s*been)?\s*(?:withdrawn|resolved)|full\s*and\s*final\s*settlement|mutually\s*agreed", re.I)
OUT_PARTLY = re.compile(r"part(?:ly|ially)\s*(?:allowed|admitted|succeed|accepted|sustain)|admitted\s*partially|allowed\s*in\s*part|in\s*addition\s*to\s*the\s*amount\s*already|ex[-\s]?gratia|partly\s*in\s*favour", re.I)
OUT_DISMISSED = re.compile(r"dismiss|no\s*relief|not\s*sustainable|fails\s*to\s*succeed|(?:repudiation|decision|rejection)\s*(?:of\s*the\s*\w+\s*)?(?:is|was|stands)\s*(?:hereby\s*)?(?:upheld|justified|in\s*order|correct)|does\s*not\s*(?:call|warrant)\s*(?:for\s*)?(?:any\s*)?interference|no\s*merit|stands\s*closed|not\s*tenable|devoid\s*of\s*merit|(?:is|are|was)\s*(?:hereby\s*)?upheld|needs\s*no\s*intervention|(?:is|was)\s*justified|not\s*entitled|found\s*to\s*be\s*in\s*order|decision\s*:\s*(?:dismiss|no\s*relief)", re.I)
OUT_ALLOWED = re.compile(r"direct\w*\s*(?:the\s*)?(?:respondent|insurer|insurance\s*company|company)?\s*to\s*(?:pay|settle|reimburse|admit)|(?:award|recommendation)\s*is\s*(?:hereby\s*)?passed|liable\s*to\s*(?:pay|settle)|complaint\s*is\s*(?:hereby\s*)?(?:allowed|admitted)|in\s*favour\s*of\s*the\s*complainant|claim\s*is\s*(?:payable|admissible)|stands\s*allowed|complaint\s*(?:was|is|stands)\s*(?:hereby\s*)?(?:allowed|admitted)|decision\s*:\s*pay|amount\s*payable", re.I)
LABEL = {"ped": "pre-existing disease", "non_disclosure": "non-disclosure", "not_necessary": "admission judged unnecessary",
         "waiting_period": "a waiting period", "exclusion": "a policy exclusion", "non_payable": "deductions or non-payable items",
         "room_rent": "the room rent limit", "documents": "documents or late intimation", "lapsed": "a break in cover",
         "cashless_denied": "cashless refusal", "other": "another ground"}
VERDICT = {"allowed": "the Ombudsman ruled for the policyholder", "partly_allowed": "the Ombudsman allowed part of the claim",
           "dismissed": "the Ombudsman upheld the insurer", "settled": "the insurer agreed to settle", "other": "the outcome is unclear from the text"}

SPLIT = re.compile(r"^\s*(?:Complaint|Case)\s*(?:Ref\.?\s*)?(?:No|Number)\.?\s*[:.\-]?\s*([A-Z]{3,4}[-/ ]?[A-Z]?[-/ ]?\d{1,3}[-/ ]?\d{4}[-/ ]?\d+(?:[ \t]*(?:,|and)[ \t]*\d+)*|\d[\d.\-/]+[\w./\-]*)", re.I | re.M)
CODE = re.compile(r"\b(AHD|BNG|BHP|BHU|CHD|CHN|DEL|GUW|HYD|JPR|KOC|ERN|KOL|LUC|MUM|NOI|PAT|PUNE?)\b", re.I)
DATE = re.compile(r"(?:award|dated|date)\D{0,30}?(\d{1,2})(?:st|nd|rd|th)?[\s./\-]*(?:([01]?\d)|([A-Za-z]{3,9}))[\s.,/\-]*((?:20)?1[4-9])\b", re.I)
SEP = re.compile(r"\${4,}|\*{6,}|_{6,}|={6,}|#{4,}")
HDR = re.compile(r"In the matter of|Award\s*No|Complainant\s*[:\-–]|Case of", re.I)
RESP = re.compile(r"(?:Respondent|V\s*/?\s*s\.?|Vs\.?|versus)\s*[-–:]?\s*(.{0,90})", re.I)

PARTIAL = re.compile(r"partial(?:ly)?\s*(?:settle|repudiat|paid)|short\s*settle|deduct", re.I)
EXCL = re.compile(r"exclu", re.I)

def classify(text):
    ground = next((g for g, p in GROUNDS if p.search(text)), "other")
    if ground == "non_payable" and EXCL.search(text) and not PARTIAL.search(text[:int(len(text) * 0.5)]):
        ground = "exclusion"  # a full repudiation under an exclusion clause, not a deduction
    tail = text[int(len(text) * 0.55):]
    head = text[:600]
    if re.search(r"[-–]\s*upheld\b", head, re.I): return ground, "dismissed"
    if re.search(r"[-–]\s*(?:allowed|set\s*aside|partly\s*allowed)\b", head, re.I):
        return ground, "partly_allowed" if re.search(r"partly", head, re.I) else "allowed"
    if OUT_PARTLY.search(tail): outcome = "partly_allowed"
    elif OUT_DISMISSED.search(tail): outcome = "dismissed"
    elif OUT_ALLOWED.search(tail): outcome = "allowed"
    elif OUT_SETTLED.search(text): outcome = "settled"
    else: outcome = "other"
    return ground, outcome

CODES = {"003": "Apollo Munich Health Insurance", "005": "Bajaj Allianz General Insurance", "012": "Cholamandalam MS General Insurance",
         "016": "Future Generali India Insurance", "018": "HDFC ERGO General Insurance", "020": "ICICI Lombard General Insurance",
         "023": "IFFCO Tokio General Insurance", "031": "Max Bupa Health Insurance", "038": "Royal Sundaram General Insurance",
         "044": "Star Health & Allied Insurance", "048": "National Insurance", "049": "New India Assurance",
         "050": "Oriental Insurance", "051": "United India Insurance", "052": "Universal Sompo General Insurance",
         "053": "Cigna TTK Health Insurance", "035": "Reliance General Insurance", "037": "Religare Health Insurance",
         "040": "SBI General Insurance", "047": "Tata AIG General Insurance"}  # insurer codes in complaint numbers, each matched to awards that name the insurer

def insurer_from_case(case):
    m = re.search(r"-G-(\d{2,3})-", case) or re.match(r"(\d{3})-1\d{3}-", case)
    return CODES.get(m.group(1).zfill(3)) if m else None  # preferred: the text often also names an earlier insurer

def insurer(text):
    for m in RESP.finditer(text[:1500]):
        for p, name in INSURERS:
            if re.search(p, m.group(1), re.I): return name
    for p, name in INSURERS:
        if re.search(p, text[:1500], re.I): return name
    return "Unknown"

ADATE = re.compile(r"(?:date\s*of\s*(?:the\s*)?award|award\s*(?:date|dated|passed\s*on)|order\s*dated|award\s*no\.?[^\n]{0,40}?d(?:a)?t(?:ed)?\.?)\s*[:\-–]?\s*(\d{1,2})(?:st|nd|rd|th)?[\s./\-]*(?:day\s*of\s*)?(?:([01]?\d)|([A-Za-z]{3,9}))[\s.,/\-]*((?:20)?1[4-9])\b", re.I)

def year_of(text, case):
    m = ADATE.search(text) or DATE.search(text[:2500])
    if m:
        y = int(m.group(4)); return y + 2000 if y < 100 else y
    m = re.search(r"\b(1[4-9])(1[5-9])\b", case)  # financial-year code such as 1516
    return 2000 + int(m.group(1)) if m else None

def extract(path, default_year):
    t = open(path, encoding="utf-8", errors="ignore").read()
    hits = list(SPLIT.finditer(t)); rows = []; seen = set()
    starts = []
    for i, m in enumerate(hits):
        lo = max(hits[i - 1].end() if i else 0, m.start() - 700)
        win = t[lo:m.start()]
        seps = [x.end() for x in SEP.finditer(win)]
        hdr = HDR.search(win)
        starts.append(lo + seps[-1] if seps else lo + hdr.start() if hdr else m.start())
    for i, m in enumerate(hits):
        start = starts[i]
        end = starts[i + 1] if i + 1 < len(hits) else len(t)
        block = t[start:end]
        case = re.sub(r"\s+", " ", m.group(1)).strip(" ,.")
        key = re.sub(r"\W", "", case).upper()
        if key in seen or len(block) < 400: continue  # skip repeats and index lines
        seen.add(key)
        code = CODE.search(case) or CODE.search(block[:600])
        g, o = classify(block)
        y = max(year_of(block, case) or default_year, 2015)  # every source file starts in April 2015 or later
        facts = block[:max(600, int(len(block) * 0.5))]  # the facts part, before the reasoning and the policy wording
        conds = [cid for cid, p in CONDS if p.search(facts)]
        summary = f"Claim rejected or cut on {LABEL[g]}; {VERDICT[o]}."
        rows.append([None, y, CENTRES.get(code.group(1).upper(), "") if code else "", insurer_from_case(case) or insurer(block), g, o, summary, conds, case])
    return rows

if __name__ == "__main__":
    out = sys.argv[1]; rows = []
    for f in sys.argv[2:]:
        m = re.search(r"(20\d\d)", pathlib.Path(f).name)
        rows += extract(f, int(m.group(1)) if m else None)
    for n, r in enumerate(rows, 1): r[0] = f"cio-{n:04d}"
    json.dump(rows, open(out, "w"), ensure_ascii=False)
    print(len(rows), "awards")
