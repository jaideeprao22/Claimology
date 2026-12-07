"""Build data/bill_items.json: the four item lists of Annexure I of the IRDAI Master Circular on
Standardization of Health Insurance Products (22 Jul 2020, repealed by the 2024 Master Circular),
each item with a match pattern for hospital bill lines.
Usage: python3 scripts/build_bill_data.py /path/to/bima-nyay"""
import json, re, sys, pathlib

src = pathlib.Path(sys.argv[1]) / "sources/irdai-master-circular-standardization-health-2020.txt"
out = pathlib.Path(__file__).resolve().parent.parent / "data"
L = src.read_text().split("\n")[1038:1250]
lists, cur, last = {}, None, False
for ln in L:
    s = ln.strip()
    m = re.match(r"List (I{1,3}|IV)\s+[–-]\s+(.*)", s)
    if m and "Items" in s:
        cur = m.group(1); lists[cur] = []; last = False; continue
    if re.match(r"^2\. Where the costs", s): cur = None; continue
    if cur is None or not s or s.startswith("Page ") or s.startswith("Sl") or s in ("No", "No."): continue
    m = re.match(r"^(\d+)\s+(.*)", s)
    if m: lists[cur].append(m.group(2).strip()); last = True
    elif last and not s.startswith("Annexure"): lists[cur][-1] += " " + s
assert [len(lists[k]) for k in ("I", "II", "III", "IV")] == [68, 37, 23, 18], "list lengths changed"

# Match patterns, keyed by the official item text. Word boundaries keep "caps" off "capsule" and so on.
P = {
 # List I
 "BABY FOOD": r"\bbaby food\b", "BABY UTILITIES CHARGES": r"\bbaby (utilit|kit)", "BEAUTY SERVICES": r"\b(beauty|salon|barber|hair ?cut)\b",
 "BELTS/ BRACES": r"\b(belt|brace)s?\b", "BUDS": r"\b(ear |cotton )?buds\b", "COLD PACK/HOT PACK": r"\b(cold|hot|ice) ?pack\b",
 "CARRY BAGS": r"\bcarry ?bag", "EMAIL / INTERNET CHARGES": r"\b(e-?mail|internet|wi-?fi)\b",
 "FOOD CHARGES (OTHER THAN PATIENT's DIET PROVIDED BY HOSPITAL)": r"\b(attendant|visitor|guest|bystander)s? (food|meal|diet)|\bfood charges?\b|\bcanteen\b|\bcafeteria\b",
 "LEGGINGS": r"\bleggings?\b", "LAUNDRY CHARGES": r"\blaundry\b", "MINERAL WATER": r"\b(mineral|drinking|packaged) water\b|\bwater bottle\b",
 "SANITARY PAD": r"\bsanitary (pad|napkin)", "TELEPHONE CHARGES": r"\b(telephone|phone) ?(call|charge)", "GUEST SERVICES": r"\bguest (service|charge)",
 "CREPE BANDAGE": r"\bcrepe\b", "DIAPER OF ANY TYPE": r"\b(diaper|nappy|under ?pad)s?\b", "EYELET COLLAR": r"\beyelet\b", "SLINGS": r"\bslings?\b",
 "BLOOD GROUPING AND CROSS MATCHING OF DONORS SAMPLES": r"\bdonor.*(group|cross)|\b(group|cross).*donor",
 "SERVICE CHARGES WHERE NURSING CHARGE ALSO CHARGED": r"\bservice (charge|fee)s?\b", "Television Charges": r"\b(television|tv|cable)\b",
 "SURCHARGES": r"\bsurcharges?\b", "ATTENDANT CHARGES": r"\battend[ae]nt (charge|fee|bed|pass)|\bbystander (charge|bed)",
 "EXTRA DIET OF PATIENT (OTHER THAN THAT WHICH FORMS PART OF BED CHARGE)": r"\bextra diet\b|\bspecial diet\b",
 "BIRTH CERTIFICATE": r"\bbirth certificate\b", "CERTIFICATE CHARGES": r"\bcertificate (charge|fee)", "COURIER CHARGES": r"\bcourier\b",
 "CONVEYANCE CHARGES": r"\bconveyance\b", "MEDICAL CERTIFICATE": r"\b(medical|fitness) certificate\b", "MEDICAL RECORDS": r"\bmedical records?\b|\bmrd\b",
 "PHOTOCOPIES CHARGES": r"\b(photo ?cop|xerox)", "MORTUARY CHARGES": r"\bmortuary\b", "WALKING AIDS CHARGES": r"\b(walker|walking (aid|stick)|crutch)",
 "OXYGEN CYLINDER (FOR USAGE OUTSIDE THE HOSPITAL)": r"\boxygen cylinder\b", "SPACER": r"\bspacer\b", "SPIROMETRE": r"\bspiromet(re|er)\b(?! test)",
 "NEBULIZER KIT": r"\bnebuli[sz]er (kit|mask|chamber)", "STEAM INHALER": r"\b(steam inhaler|vapori[sz]er)\b", "ARMSLING": r"\barm ?(sling|pouch)",
 "THERMOMETER": r"\bthermometer\b", "CERVICAL COLLAR": r"\bcervical collar\b", "SPLINT": r"\bsplints?\b", "DIABETIC FOOT WEAR": r"\bdiabetic (foot ?wear|shoe|sandal)",
 "KNEE BRACES (LONG/ SHORT/ HINGED)": r"\bknee (brace|cap|support)", "KNEE IMMOBILIZER/SHOULDER IMMOBILIZER": r"\bimmobili[sz]er\b",
 "LUMBO SACRAL BELT": r"\b(lumbo|l\.?s\.?) ?(sacral )?belt\b", "NIMBUS BED OR WATER OR AIR BED CHARGES": r"\b(nimbus|water|air|alpha) ?(bed|mattress)\b",
 "AMBULANCE COLLAR": r"\bambulance collar\b", "AMBULANCE EQUIPMENT": r"\bambulance equipment\b", "ABDOMINAL BINDER": r"\babdominal (binder|belt)",
 "PRIVATE NURSES CHARGES- SPECIAL NURSING CHARGES": r"\b(private|special) nurs", "SUGAR FREE Tablets": r"\bsugar ?free\b",
 "CREAMS POWDERS LOTIONS (Toiletries are not payable, only prescribed medical pharmaceuticals payable)": r"\b(toiletr|talc|body lotion|moisturi[sz]er|soap|shampoo|baby (oil|powder|lotion))",
 "ECG ELECTRODES": r"\b(ecg )?electrodes?\b", "GLOVES": r"\bgloves?\b", "NEBULISATION KIT": r"\bnebuli[sz]ation (kit|mask)",
 "ANY KIT WITH NO DETAILS MENTIONED [DELIVERY KIT, ORTHOKIT, RECOVERY KIT, ETC]": r"\b(delivery|ortho|recovery|surgical|ot|procedure|patient|general|welcome|hygiene|caesar\w*|lscs|icu|cath|angio\w*|dialysis|ppe|safety) ?kit\b|^\W*kit\b",
 "KIDNEY TRAY": r"\bkidney tray\b", "MASK": r"\b(surgical |n-?95 |3 ?ply )mask\b|^\W*masks?\b", "OUNCE GLASS": r"\bounce glass\b",
 "OXYGEN MASK": r"\b(oxygen|o2|nrbm|venturi) mask\b", "PELVIC TRACTION BELT": r"\b(pelvic )?traction belt\b", "PAN CAN": r"\bpan can\b",
 "TROLLY COVER": r"\btroll(y|ey) cover\b", "UROMETER, URINE JUG": r"\buro ?meter\b|\burine jug\b", "AMBULANCE": r"\bambulance\b(?! (collar|equipment))",
 "VASOFIX SAFETY": r"\bvasofix\b",
 # List II
 "BABY CHARGES (UNLESS SPECIFIED/INDICATED)": r"\bbaby charges?\b", "HAND WASH": r"\bhand ?(wash|rub|saniti[sz]er)\b", "SHOE COVER": r"\bshoe covers?\b",
 "CAPS": r"\b(surgeon|surgical|head|ot|bouffant|disposable) caps?\b|^\W*caps?\W*$", "CRADLE CHARGES": r"\bcradle\b", "COMB": r"\bcomb\b",
 "EAU-DE-COLOGNE / ROOM FRESHNERS": r"\b(cologne|room freshe?ner)\b", "FOOT COVER": r"\bfoot covers?\b", "GOWN": r"\bgowns?\b", "SLIPPERS": r"\bslippers?\b",
 "TISSUE PAPER": r"\btissue (paper|roll|box)|\btissues\b", "TOOTH PASTE": r"\btooth ?paste\b", "TOOTH BRUSH": r"\btooth ?brush\b", "BED PAN": r"\bbed ?pan\b",
 "FACE MASK": r"\bface ?masks?\b", "FLEXI MASK": r"\bflexi ?mask\b", "HAND HOLDER": r"\bhand holder\b", "SPUTUM CUP": r"\bsputum (cup|mug|container)",
 "DISINFECTANT LOTIONS": r"\bdisinfectant lotion", "LUXURY TAX": r"\bluxury tax\b", "HVAC": r"\bhvac\b",
 "HOUSE KEEPING CHARGES": r"\bhouse ?keeping\b", "AIR CONDITIONER CHARGES": r"\b(air ?condition\w*|a\.?c\.?) charges?\b",
 "IM IV INJECTION CHARGES": r"\b(i\.?m\.?|i\.?v\.?|im ?/ ?iv) (injection|inj\.?|push) (charge|fee|administration)|\binjection (charges?|administration)\b",
 "CLEAN SHEET": r"\b(clean|bed|draw) ?sheet\b|\blinen\b", "BLANKET/WARMER BLANKET": r"\bblanket\b", "ADMISSION KIT": r"\badmission kit\b",
 "DIABETIC CHART CHARGES": r"\bdiabetic chart\b", "DOCUMENTATION CHARGES / ADMINISTRATIVE EXPENSES": r"\bdocumentation\b|\badmin(istrat\w+)? (charge|fee|expense)",
 "DISCHARGE PROCEDURE CHARGES": r"\bdischarge (procedure|process|charge|fee)", "DAILY CHART CHARGES": r"\bdaily chart\b",
 "ENTRANCE PASS / VISITORS PASS CHARGES": r"\b(entrance|visitor'?s?|gate) pass\b", "EXPENSES RELATED TO PRESCRIPTION ON DISCHARGE": r"\bdischarge (prescription|medicine|medication)",
 "FILE OPENING CHARGES": r"\bfile (opening|charge)|\bcase (sheet|file) charge", "INCIDENTAL EXPENSES / MISC. CHARGES (NOT EXPLAINED)": r"\b(incidental|misc\w*|sundry|other charges?|others)\b",
 "PATIENT IDENTIFICATION BAND / NAME TAG": r"\b(id(entification)?|wrist|name) ?(band|tag)\b", "PULSEOXYMETER CHARGES": r"\bpulse ?ox[iy]met",
 # List III
 "HAIR REMOVAL CREAM": r"\bhair remov", "DISPOSABLES RAZORS CHARGES (for site preparations)": r"\brazors?\b|\bsite prep", "EYE PAD": r"\beye pads?\b",
 "EYE SHEILD": r"\beye sh(ei|ie)ld\b", "CAMERA COVER": r"\bcamera (cover|sleeve|drape)", "DVD, CD CHARGES": r"\b(dvd|cd) (charge|recording|copy)|\b(dvd|cd)s?$",
 "GAUSE SOFT": r"\b(gau[sz]e|gamjee) soft\b", "GAUZE": r"\bgau[sz]e\b", "WARD AND THEATRE BOOKING CHARGES": r"\b(ward|theatre|ot) booking\b",
 "ARTHROSCOPY AND ENDOSCOPY INSTRUMENTS": r"\b(arthroscop\w+|endoscop\w+|laparoscop\w+) (instrument|equipment)", "MICROSCOPE COVER": r"\bmicroscope (cover|drape)",
 "SURGICAL BLADES, HARMONICSCALPEL,SHAVER": r"\b(surgical|bp) blades?\b|\bharmonic\b|\bshaver\b|\bscalpel\b", "SURGICAL DRILL": r"\b(surgical )?drill (bit|charge)|\bsurgical drill\b",
 "EYE KIT": r"\beye kit\b", "EYE DRAPE": r"\beye drape\b", "X-RAY FILM": r"\bx-?ray films?\b", "BOYLES APPARATUS CHARGES": r"\bboyle'?s?\b",
 "COTTON": r"\bcotton\b(?! bandage)", "COTTON BANDAGE": r"\bcotton bandage\b|\broller bandage\b", "SURGICAL TAPE": r"\b(surgical|micropore|adhesive) tape\b|\bmicropore\b",
 "APRON": r"\baprons?\b", "TORNIQUET": r"\btou?rniquet\b", "ORTHOBUNDLE, GYNAEC BUNDLE": r"\b(ortho|gyna?ec?) ?bundle\b",
 # List IV
 "ADMISSION/REGISTRATION CHARGES": r"\b(admission|registration) (charge|fee)s?\b|^\W*(admission|registration)\W*$",
 "HOSPITALISATION FOR EVALUATION/ DIAGNOSTIC PURPOSE": r"(?!)", "URINE CONTAINER": r"\b(urine|sample|stool) container\b",
 "BLOOD RESERVATION CHARGES AND ANTE NATAL BOOKING CHARGES": r"\bblood reservation\b|\bante ?natal booking\b", "BIPAP MACHINE": r"\bbi-?pap\b",
 "CPAP/ CAPD EQUIPMENTS": r"\b(cpap|capd)\b", "INFUSION PUMP– COST": r"\b(infusion|syringe) pump\b", "HYDROGEN PEROXIDE\\SPIRIT\\ DISINFECTANTS ETC": r"\b(hydrogen peroxide|spirit|disinfectant|betadine|savlon|dettol)\b",
 "NUTRITION PLANNING CHARGES - DIETICIAN CHARGES- DIET CHARGES": r"\b(diet(ic|it)ian|nutrition(ist)?|diet) (charge|fee|counsel|consult|planning)|\bdiet charges?\b",
 "HIV KIT": r"\b(hiv|universal precaution) kit\b", "ANTISEPTIC MOUTHWASH": r"\bmouth ?wash\b", "LOZENGES": r"\blozenges?\b", "MOUTH PAINT": r"\bmouth paint\b",
 "VACCINATION CHARGES": r"\bvaccin", "ALCOHOL SWABES": r"\b(alcohol|spirit) swabs?\b", "SCRUB SOLUTION/STERILLIUM": r"\bscrub solution\b|\bsterill?ium\b",
 "Glucometer & Strips": r"\bglucometer\b|\b(gluco|sugar|grbs) strips?\b", "URINE BAG": r"\b(urine|uro) ?bags?\b",
}
TITLES = {"I": "Optional items: the insurer need not cover these unless the policy says so",
          "II": "Items to be subsumed into room charges", "III": "Items to be subsumed into procedure charges",
          "IV": "Items to be subsumed into costs of treatment"}
data = {"note": "Lists I to IV of Annexure I, IRDAI Master Circular on Standardization of Health Insurance Products, Ref IRDAI/HLT/REG/CIR/193/07/2020 dated 22 July 2020. The 2024 Master Circular on Health Insurance Business repealed that circular, so the lists bind an insurer only where the policy document itself carries them. Many policies still print the same lists as an annexure. Match patterns are by Dr. Jaideep Rao M.",
        "licence": "MIT", "lists": []}
for k in ("I", "II", "III", "IV"):
    items = []
    for i, name in enumerate(lists[k], 1):
        assert name in P, name
        re.compile(P[name])
        items.append({"no": i, "name": name, "pattern": P[name]})
    data["lists"].append({"id": k, "title": TITLES[k], "items": items})
json.dump(data, open(out / "bill_items.json", "w"), ensure_ascii=False, indent=1)
print("bill_items.json:", sum(len(l["items"]) for l in data["lists"]), "items")
