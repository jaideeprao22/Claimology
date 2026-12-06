# Claimology

**India's first open-source clinical evidence base for health-insurance claim disputes. MIT License.**

Author: Dr. Jaideep Rao M., MBBS, MD Community Medicine

## What it does

When an Indian health insurer rejects a claim, Claimology gives the policyholder and the treating doctor five things in one place:

| Layer | What it holds |
|---|---|
| **Rejection-letter reader** | Paste the insurer's letter; the ground and the condition are found in the browser. Nothing is uploaded. |
| **Evidence cards** | 11 rejection grounds across 20 condition groups: clinical points, rules in force, records to attach, when the card will not help, and how past disputes ended. |
| **Appeal pack** | One Word file: grievance letter, Ombudsman complaint, treating doctor's certificate and records checklist. |
| **Awards explorer** | 4,543 Insurance Ombudsman health awards, searchable by ground, condition, insurer, year and outcome. |
| **Rulebook** | 40 rules in force, each with the exact words and the official source. |

## Open data

All data is in `data/` under the MIT License. Appeal tools may load it directly; please credit "Dr. Jaideep Rao M." as the source.

- `data/cards.json` : grounds, arguments, records, certificate text, clinical points and their sources
- `data/awards.json` : the Ombudsman awards, without complainant names
- `data/rules.json` : rules in force with quotes and official links
- `data/conditions.json` : condition groups and match patterns

Rebuild the awards and rules files with `python3 scripts/build_data.py /path/to/bima-nyay`.

## Status of the clinical points

Clinical points are written per ground and condition and are marked "Draft" until reviewed. This release carries 13: pre-existing disease for ten condition groups, and non-disclosure for heart disease, hypertension and diabetes. Every other pair already shows its rules, records and past awards.

## Limits of the awards data

The awards date from 2004 to 2014 and pre-date the 2024 regulations. Ground, outcome and summary labels were machine-written in the source dataset, and condition tags are keyword matches. Treat win rates as indicative.

## Credit

Each clinical card leads with an Indian source where one was found; ten of the 13 have one. Awards and rule quotes come from the open [Bima Nyay](https://github.com/Sarcastic-Soul/bima-nyay) project by Anish Kumar (MIT License; see `THIRD-PARTY-LICENSE-bima-nyay.txt`).

## Using it

This is clinical and regulatory information. The doctor's certificate must state only what the hospital record supports, and the treating doctor signs it. For advice on a specific dispute, consult a lawyer or the Insurance Ombudsman's office.

## Licence

MIT License. Copyright (c) 2026 Dr. Jaideep Rao M.
