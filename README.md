# Claimology

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24946359.svg)](https://doi.org/10.5281/zenodo.24946359)

**India's first open-source clinical evidence base for health-insurance claim disputes. MIT License.**

Author: Dr. Jaideep Rao M., MBBS, MD Community Medicine

## What it does

When an Indian health insurer rejects a claim, Claimology gives the policyholder and the treating doctor six things in one place:

| Layer | What it holds |
|---|---|
| **Rejection-letter reader** | Paste the insurer's letter; the ground and the condition are found in the browser. Nothing is uploaded. |
| **Evidence cards** | 11 rejection grounds across 20 condition groups: clinical points, rules in force, records to attach, when the card will not help, and how past disputes ended. |
| **Appeal pack** | One Word file: grievance letter, Ombudsman complaint, treating doctor's certificate and records checklist. |
| **Awards explorer** | 5,186 Insurance Ombudsman health awards (2004 to 2017), searchable by ground, condition, insurer, year and outcome. |
| **Bill check** | Paste a hospital bill, or open the PDF or a photo; it is read in the browser. Each line is tested: arithmetic, repeated lines, bed days against the stay, items policies treat as part of the room or procedure charge, coronary stent ceiling prices, GST, lump sums. The insurer's deductions are checked against the rules, with late-payment interest. Also: the bill against the admission estimate, head by head; a before-you-pay checklist; a guide to PM-JAY, Vay Vandana, CGHS, ESI and State schemes; a check for money taken from a scheme patient; and a WhatsApp summary. One Word file: audit, checklist, letters to the hospital and insurer, scheme grievance, complaint to the health authority, draft consumer complaint, next steps. |
| **Rulebook** | 54 rules in force on claims and hospital bills, each with its source and, where the official text was read, the exact words. |

## Open data

All data is in `data/` under the MIT License. Appeal tools may load it directly; please credit "Dr. Jaideep Rao M." as the source.

- `data/cards.json` : grounds, arguments, records, certificate text, clinical points and their sources
- `data/awards.json` : the Ombudsman awards, without complainant names
- `data/rules.json` : rules in force with quotes and official links
- `data/conditions.json` : condition groups and match patterns
- `data/bill_rules.json` : rules on hospital bills and claim deductions, each with its source
- `data/bill_items.json` : the four item lists health policies use (146 items), with match patterns for bill lines

Rebuild the awards and rules files with `python3 scripts/build_data.py /path/to/bima-nyay`.

## Status of the clinical points

Clinical points are written per ground and condition and are marked "Draft" until reviewed. This release carries 44: pre-existing disease for ten condition groups, and non-disclosure for heart disease, hypertension and diabetes. Every other pair already shows its rules, records and past awards.

## Limits of the bill check

The bill check (`bill.js`) works on rules and patterns and can misread a line. A finding is a question for the hospital or insurer, with the rule behind it. The item lists come from the IRDAI standardisation circular of 22 July 2020, repealed in 2024; they apply where the policy document carries them. Stent ceiling prices are chosen by the date of the procedure, from NPPA orders covering 1 April 2025 to 31 March 2027, and need a new entry each April. If the procedure date, stent type or GST is not confirmed, the check asks for manual verification and gives no refund figure. Knee implant ceilings are flagged without a rupee figure, for procedures from 16 November 2025 to 15 January 2027. Run the tests with `node tests/bill.test.js`. Rebuild the item lists with `python3 scripts/build_bill_data.py /path/to/bima-nyay`.

## Limits of the awards data

The awards date from 2004 to 2017 and pre-date the 2024 regulations. For the 4,543 awards of 2004 to 2014, ground, outcome and summary labels were machine-written in the source dataset. The 643 awards of April 2015 to 2017 were read from the Council for Insurance Ombudsmen's published award compilations with `scripts/extract_cio.py`: ground and outcome are keyword tags (on hand-checked samples, outcome was right in about 19 of 20 awards and ground in about 17 of 20), and the summary is built from those tags. Complainant names, addresses and award text are not kept. Condition tags are keyword matches. Treat win rates as indicative.

## Credit

Each clinical card leads with an Indian source where one was found; all 44 have one. Awards and rule quotes come from the open [Bima Nyay](https://github.com/Sarcastic-Soul/bima-nyay) project by Anish Kumar (MIT License; see `THIRD-PARTY-LICENSE-bima-nyay.txt`).

## Using it

This is clinical and regulatory information. The doctor's certificate must state only what the hospital record supports, and the treating doctor signs it. For advice on a specific dispute, consult a lawyer or the Insurance Ombudsman's office.

## Licence

MIT License. Copyright (c) 2026 Dr. Jaideep Rao M.

## Cite

Jaideep Rao M. *Claimology: India's first open-source clinical evidence base for health-insurance claim disputes.* Zenodo; 2026. https://doi.org/10.5281/zenodo.24946359 (all versions). Version 1.0.0: https://doi.org/10.5281/zenodo.24946360
