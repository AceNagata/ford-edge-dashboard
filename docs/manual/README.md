# 2009 Ford Edge manual reference

Structured reference data taken from Ford's official 2009 Edge manuals, for the dashboard's
trouble-code explanations, gauges, maintenance and troubleshooting screens.

- **Data:** `src/manual/data/*.json` (import through `src/manual/index.ts`)
- **Rule:** every fact has `sources: [{ doc, page }]`. `doc` is an id from `sources.json`;
  `page` is the PDF page, which matches the printed page number. `citeUrl()` builds a link
  that opens the Ford PDF on that page.
- **Supplementary facts** (not in the Ford manuals) live only in `supplementary.json`, each with
  its own URL and a confidence level. Everything else comes from Ford.

## Source documents

These are the documents listed on
[ford.ca 2009 Edge owner manuals](https://www.ford.ca/support/owner-manuals-details/edge/2009).
That page loads its list with JavaScript and refuses cloud servers, so the PDFs were downloaded
from Ford's own content server, which hosts the same files.

| id | Document | Used for |
| --- | --- | --- |
| `owner-guide` | [2009 Edge Owner's Guide, 3rd Printing](https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/09edgog3e.pdf) (324 pp) | Primary source: lights, gauges, fluids, specs, fuses, procedures |
| `maintenance-guide` | [2009 Scheduled Maintenance Guide, 2nd Printing](https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/09frdmg2e.pdf) (49 pp) | Service schedule ("Normal Schedule Cars & CUVs", pp 29–41) |
| `quick-reference` | [2009 Edge Quick Reference Guide](https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/09edgqg1e.pdf) (2 pp) | Nothing new; duplicates the Owner's Guide |
| `owner-guide-fr` | [2009 Edge Guide du propriétaire (French)](https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/09edgog1f.pdf) | Not extracted (same content) |
| `warranty-guide` | [2009 Warranty Guide, 2nd Printing](https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/09frdwa2e.pdf) | Not extracted; every 2009 coverage has expired |
| `navigation-supplement` | [2009 Navigation Supplement](https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/09navog2e.pdf) | Not extracted; only for factory navigation |

## What's in each file

| File | Contents |
| --- | --- |
| `warning-lights.json` | 19 dash lights (meaning, what to do, severity, colour, OBD link), chimes, gauge notes |
| `message-center.json` | Message center warnings, when each comes back after reset, system-check order |
| `fluids-and-parts.json` | Oil, coolant, ATF, PS, brake, AWD diff/PTU, washer, fuel: capacity, spec, Motorcraft product; filter/battery part numbers |
| `engine-specs.json` | 3.5L V6 data (firing order, plug gap, compression), 6F50 transmission, lug torque, towing limits, flat towing rules |
| `fuses.json` | Every fuse and relay in both boxes, colour codes, symptom → fuse tips (e.g. OBD port = fuse 20) |
| `maintenance.json` | 7,500-mile service intervals to 150,000 mi with km, oil/coolant rules, owner checks, severe-use schedule |
| `procedures.json` | 16 diagnostic/how-to notes: temporary check-engine causes, emissions readiness drive cycle, fail-safe cooling, battery relearn, fluid checks, no-start, jump start, TPMS reset |
| `supplementary.json` | Tyre size/pressure for SEL, bolt pattern, typical scan-tool coolant temps (marked low/medium confidence) |

## Things the manuals don't say (or disagree on)

- **Coolant type.** The maintenance guide talks about Motorcraft *Premium Gold*; the Edge Owner's
  Guide (p.312) specifies Motorcraft *Specialty Green* (VC-10-A, WSS-M97B55-A). The Owner's Guide is
  vehicle-specific, so the data uses Specialty Green and flags the conflict. Don't mix types; check
  the reservoir colour.
- **Tyre pressure** is not printed in the Owner's Guide; it points to the label on the driver's door
  edge/B-pillar. 35 psi for the SEL's P245/60R18 comes from a third-party site.
- **Normal idle rpm, thermostat opening and normal coolant temperature numbers** are not in the
  owner manuals. The gauge thread should keep those as labelled guesses (supplementary.json has
  owner-reported scan-tool ranges, low confidence).
- **ATF type** may be MERCON V or MERCON LV. The manual says to read the dipstick.
- The manuals are written for the USA market (miles); km values in `maintenance.json` are converted.

## Useful for other parts of the app

- **Trouble codes:** `warningLights` explains the MIL (solid vs blinking), the wrench light, fuel cap
  light, and `procedures` covers temporary causes (`obd_temporary_faults`), readiness
  (`im_readiness`) and overheating (`fail_safe_cooling`). Fuel cap codes (P0455/P0457 family) map to
  `check_fuel_cap`.
- **Connection:** if the adapter gets no power, `fuses.diagnostic_tips` points to passenger fuse 20
  (15A Datalink).
- **Gauges:** the coolant gauge "normal band" and the overheat behaviour are from the manual; numbers
  for normal ranges are supplementary.
