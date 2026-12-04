# 2009 Ford Edge SEL AWD (Canada): vehicle reference

Research pass done 2026-12-04 so later work doesn't have to ask again. It covers the car
we're building for: **Canadian 2009 Ford Edge SEL, AWD, 3.5L Duratec V6, 6F50 6-speed
automatic, Dual Automatic Temperature Control (the panel shows temperature numbers), not Sony
audio**.

Every fact has a tag:

- **[Confirmed]**: from Ford's own 2009 Edge documents (owner guide page given), a government
  recall page, or a manufacturer install sheet that names this car.
- **[Reported]**: from third-party sites, forums or retailers. Probably right, not checked on
  this car.
- **[Guess]**: our inference or a common Ford convention. Treat it as a hypothesis to test in
  the car.

"OG p.N" means the [2009 Edge Owner's Guide, 3rd printing](https://www.fordservicecontent.com/Ford_Content/catalog/owner_guides/09edgog3e.pdf),
PDF page N (same as the printed page). The extracted manual data is in `src/manual/` (see
`docs/manual/README.md`).

---

## 1. Safety first: open recalls (check this car's VIN)

The most important finding. Check the VIN at
[Transport Canada's recall database](https://tc.canada.ca/en/recall-safety) or with a Ford
dealer (Ford customer service 1-866-436-7332), because several of these may never have been done
on a 17-year-old car.

| Issue | Canada (Transport Canada) | USA (NHTSA) / Ford | Remedy | Tag |
| --- | --- | --- | --- | --- |
| **Driver front airbag inflator (Takata) may rupture and throw metal fragments** | [2021029](https://recalls-rappels.canada.ca/en/alert-recall/transport-canada-recall-2021029) | 21V158000, 21V081000 | Replace inflator | [Confirmed] |
| **Passenger front airbag inflator (Takata) may rupture** | [2019005](https://recalls-rappels.canada.ca/en/alert-recall/transport-canada-recall-2019005) | [18V046000](https://auto-recalls.justia.com/ford/edge/2009/18v046000) (Ford 19S01), 17V024000, 16V384000 | Replace inflator | [Confirmed] |
| **Transport Canada "Do Not Drive" alert** lists the **2007-2010 Ford Edge** until the Takata inflators are replaced | [Takata recalls in Canada](https://tc.canada.ca/en/road-transportation/defects-recalls-vehicles-tires-child-car-seats/takata-recalls-canada) | | Don't drive until repaired | [Confirmed] |
| Fuel tank can rust through at the weld seam under the mounting brackets in road-salt regions (Ontario, Quebec, Atlantic provinces); leak, fire risk. 18,187 Edge/MKX affected in Canada | [2015509](https://recalls-rappels.canada.ca/en/alert-recall/transport-canada-recall-2015509-ford) (expands 2014-482) | [15V712000](https://auto-recalls.justia.com/ford/edge/2009/15v712000) (Ford 15S31) | Inspect, treat or replace tank | [Confirmed]; count from [auto123](https://www.auto123.com/en/news/amp/ford-edge-lincoln-mkx-recall/61392/) |
| Wheel may not mount securely on hub | not checked | 17E053000 (equipment recall, 4,284 units) | n/a | [Reported] [carcomplaints](https://www.carcomplaints.com/Ford/Edge/2009/recalls/) |

---

## 2. What this car has (and doesn't)

| Item | Finding | Tag / source |
| --- | --- | --- |
| Engine | 3.5L Duratec V6 (265 hp), port injection | [Confirmed] OG specs, see `src/manual/data/engine-specs.json` |
| Transmission | 6F50 6-speed automatic | [Confirmed] OG; ATF MERCON LV or V per dipstick |
| AWD | Full-time "intelligent" AWD: power transfer unit (PTU) on the transaxle, driveshaft, electronically controlled on-demand coupler at the rear drive unit. Sealed for life, no owner maintenance | [Confirmed] OG p.235; coupler detail [Reported] [Ford 2009 press text](https://www.conceptcarz.com/vehicle/z15682/Ford-Edge.aspx) |
| Climate | **Dual Automatic Temperature Control (DATC)**: AUTO, DUAL, separate driver/passenger temps, EXT shows outside temp, F/C switch in the message center, heated seat buttons on the same panel if equipped | [Confirmed] OG p.51-53, matches Ace's description. The base SE has manual climate (OG p.49) |
| Heated front seats | Very likely, since the DATC panel carries the heated seat buttons. Optional on SEL in the US | [Guess]; [Reported] [TrueDelta](https://www.truedelta.com/Ford-Edge/features-728-2009) |
| Audio | SEL standard: AM/FM, in-dash 6-CD/MP3, aux jack, Sirius-ready, 4 speakers. Optional 9-speaker "Audiophile" with subwoofer amp (fuse 38 in our data). Sony audio is a 2011+ Edge thing | [Confirmed] OG p.24, p.32; Canadian list [Reported] [auto123](https://www.auto123.com/en/new-cars/technical-specs/ford/edge/2009/awd/sel) |
| SYNC | Optional on SEL (standard on Limited/Sport). If the radio's phone button shows "NO PHONE", the car has no SYNC | [Confirmed] OG p.25 (NO PHONE behaviour); option status [Reported] |
| Steering wheel controls | MEDIA, seek up/down, VOL +/-; plus voice/phone/arrow/OK if SYNC | [Confirmed] OG p.77-78 |
| Message center / trip computer | Yes (in the cluster, with compass) | [Confirmed] OG message center chapter |
| Reverse sensing (rear parking sensors) | Standard on SEL per Canadian and US lists | [Reported] auto123, TrueDelta; OG p.85 "if equipped" |
| Backup camera | Not standard on SEL; came with navigation | [Guess] |
| Navigation | Optional; uses a different radio (touchscreen) | [Reported] TrueDelta |
| Power liftgate | Optional | [Reported] auto123, TrueDelta |
| Power steering | **Hydraulic** (power steering pump and fluid), not electric | [Confirmed] OG fluids table (PS fluid) |
| TPMS | See section 5: warning lamp only, no per-tire numbers on the dash | [Confirmed] OG p.198-201 |
| Tires | P245/60R18 (US sources); auto123 says P235/60R18. Read the door-jamb label | [Reported], conflicting |
| Power points | Up to three 12 V points, 180 W max each | [Confirmed] OG p.69 |
| Accessory delay | Radio and windows work up to 10 min after key-off or until a front door opens | [Confirmed] OG p.24 |

**Canadian vs US differences**

- Built in Oakville, Ontario (all 2007-2014 Edges). [Reported] Ford press text.
- Daytime running lamps are mandatory in Canada. [Reported], general Canadian rule.
- Salt-belt corrosion: the fuel tank recall (2015509) targets exactly the provinces where this
  car lives. Also expect brake line, subframe and exhaust rust. [Reported]
- Engine block heater is common on Canadian cars. Not checked for this one. [Guess]
- Cluster reads km/h and km first; the owner guide is the US printing (miles). The French guide
  is `09edgog1f.pdf`. [Confirmed] for the guide; the cluster units are [Guess].
- Canadian SEL price was $35,999 for the AWD in 2009. [Reported] auto123.

---

## 3. Vehicle networks

### OBD-II connector (under the dash, driver side)

| Pin | Use | Tag |
| --- | --- | --- |
| 6 / 14 | **HS-CAN** high/low, **500 kbit/s**, 11-bit IDs. This is the legal OBD-II bus | [Confirmed] (OBD-II standard; the app already uses ATSP6) |
| 3 / 11 | **MS-CAN** high/low, **125 kbit/s**. Ford-specific "comfort" bus | [Reported] [ford-trucks DIY MS-CAN writeup](https://www.ford-trucks.com/forums/1256374-accessing-advanced-ford-pids-with-a-scan-tool.html); speed [Reported] (standard Ford MS-CAN; OBDLink protocol STP53) |
| 4 / 5 | Chassis / signal ground | [Confirmed] (OBD-II standard) |
| 16 | Battery +12 V, always live (passenger panel fuse 20, 15 A) | [Confirmed] OG fuse table |

On 2015+ Fords pins 3/11 carry a second high-speed bus ("HS2") instead of MS-CAN, which is why
some forum pinouts disagree. A 2009 car predates that.
[Reported] [FORScan forum](https://forum.forscan.org/viewtopic.php?p=15634)

The **OBDLink MX+** can switch to MS-CAN (STN chip). A plain ELM327 can't without a hardware
mod. [Reported]

### Which module is on which bus

Ford's generic module split for this era (2007-2010 CD3/D-platform cars), from the
[ford-trucks writeup](https://www.ford-trucks.com/forums/1256374-accessing-advanced-ford-pids-with-a-scan-tool.html)
and our own reading. The exact list for this car needs a FORScan or OBDLink network scan.

| Module | What it does | Bus | Diagnostic address (request → reply) | Tag |
| --- | --- | --- | --- | --- |
| PCM | Engine and (we believe) the 6F50 transmission | HS | 7E0 → 7E8 | address [Confirmed] (OBD-II standard); trans-in-PCM [Guess] |
| ABS | Brakes, AdvanceTrac/RSC stability, wheel speeds | HS | 760 → 768 | bus [Reported]; address [Guess] (common Ford) |
| RCM | Airbags | HS | 737 → 73F | [Guess] |
| IPC | Instrument cluster, message center | HS (often also MS on Ford) | 720 → 728 | [Guess] |
| AWD | Rear coupler control (may be inside ABS/PCM on this car) | HS | 703 → 70B? | [Guess] |
| OCSM | Passenger seat occupant sensor | HS | 765 → 76D | [Guess] |
| SJB (Smart Junction Box, the body computer/BCM) | Lights, locks, wipers, door switches, TPMS receiver, alarm | MS | 726 → 72E | bus [Reported]; address and TPMS role [Guess] |
| HVAC / DATC | The climate panel (control head is the module) | MS | 733 → 73B | bus [Reported]; address [Guess] |
| ACM | Audio control module (the radio) | MS | 727 → 72F | bus [Reported]; address [Guess] |
| APIM | SYNC (if fitted) | MS | 7D0 → 7D8 | [Guess] |
| PAM | Parking aid (reverse sensing) | MS on this era | 736 → 73E | [Guess] |
| DDM / DSM / FCIM / SDARS / GPSM | Door, seat memory, front controls, satellite radio, GPS (only if fitted) | MS | various | [Reported] list; addresses unknown |

The power steering is hydraulic, so there's no PSCM on this car. [Confirmed]

**Rule for the app (already in `src/comfort/`):** never write to HS-CAN, never send to IDs
0x700-0x7FF (diagnostic) except read-only mode 01/03/07/22 requests through the adapter, no
module programming.

### Publicly known MS-CAN / HS-CAN broadcast IDs

**No public CAN message list for the 2007-2010 Edge was found.** What exists is for other Fords
(2011+ Focus/Fiesta/Mustang/Explorer, Mazda3 on the related bus design) and doesn't carry over
reliably. See section 4.

---

## 4. CAN message IDs (broadcast, not diagnostic)

**Bottom line: nobody has published a CAN ID list for the 2007-2010 Edge/MKX.** Everything
below was observed on *other* Fords. Ford reused some IDs across many models, so these are
**starting points to test**, every one of them a [Guess] for our car. Our own learn mode
(`src/comfort/`) is the way to confirm them.

Candidates that recur across several Fords and are worth checking first:

| ID | What it carried on other Fords | Seen on | Tag for our Edge |
| --- | --- | --- | --- |
| 0x3B3 | Headlamps, turn/hazard, fog lights (b6 0x40 left turn, b7 right turn); also door open bits in one DBC | Mustang S550 (HS); Ford 2011 body DBC | [Guess] |
| 0x3B5 | **Tire pressures** b1 FL, b3 FR, b5 RR, b7 RL in kPa | Mustang S550 (HS) | [Guess], worth checking first for the 3D car |
| 0x433 | Doors (b1 0x80 FL, 0x40 FR, 0x08 trunk), reverse (b4 0x02), lock state (b6) | Fiesta Mk5 2006+ (MS) | [Guess] |
| 0x265 | Turn arrows (b1 0x20 left, 0x40 right) | Fiesta Mk5 (MS) | [Guess] |
| 0x286 | Parking/low beam 0x80, high beam 0x40, handbrake 0x10 (b1) | Fiesta Mk5 (MS) | [Guess] |
| 0x2D5 | Radio mode / seek buttons | Fiesta Mk5 (MS) | [Guess] |
| 0x420 | Coolant temp (b1 − 40 °C), brake pedal (b6) | Fiesta Mk5 (MS) | [Guess] |
| 0x428 | Battery voltage (b2 / 10) | Fiesta Mk5 (MS) | [Guess] |
| 0x201 / 0x202 | Engine rpm, vehicle speed | Fiesta Mk5 (MS); Mustang; Ford DBCs | [Guess] |
| 0x083 | Steering wheel/column stalks, turn signals (b0 bit4 left, bit5 right) | Mustang; Ford 2011 DBC | [Guess] |
| 0x156 | Coolant (b0 − 60 °C), oil temp | Mustang (HS) | [Guess] |
| 0x171 / 0x230 | Gear selector; 0x230 b4 trans fluid temp − 60 °C | Mustang 6R80 (HS) | [Guess] |
| 0x217 | Four wheel speeds | Mustang; Ford DBCs | [Guess] |
| 0x355 / 0x357 / 0x35E / 0x388 | Climate status, setpoints, blower, recirc/defrost soft buttons | Ford 2011 body DBC (MS) | [Guess] |
| 0x2E0 | Front control panel button press | Ford 2011 body DBC (MS) | [Guess] |

Sources: [roncapat Fiesta Mk5 MS-CAN](https://github.com/roncapat/Ford-Fiesta-MK5-MS-CAN-bus/blob/master/README.md),
[v-ivanyshyn Mustang CAN IDs](https://github.com/v-ivanyshyn/parse_can_logs/blob/master/Ford%20CAN%20IDs%20Summary.md),
[Softechpro Ford DBC summary](https://www.softechpro-solutions.com/can/ford.html) (all [Reported]
for those cars). Two Edge threads ([2013 Edge sniffing](https://www.electro-tech-online.com/threads/trying-to-spy-can-bus-in-ford-edge-2013.165647/),
[TalkFord MS-CAN](https://www.talkford.com/threads/ms-can-pid-decoding.388405/)) couldn't be
read from here.

**Climate writes:** no public source shows the 2007-2010 DATC accepting commands over MS-CAN.
The panel is the climate computer itself, so its buttons may never appear on the bus. This
stays unknown until we record it in the car (see `src/comfort/`). [Guess]

---

## 5. Tire pressure monitoring (TPMS)

- **Warning only.** The cluster shows a low-pressure lamp (solid = low, flashing ~1 min then
  solid = system fault). There is **no per-tire pressure display** on the dash. [Confirmed] OG
  p.198-201
- **But the car does receive each tire's pressure.** "The Tire Pressure Monitoring System
  measures pressure in your four road tires and sends the tire pressure readings to your vehicle."
  [Confirmed] OG p.200. So per-tire numbers are probably readable from the receiving module with
  a Ford mode 22 request. Which module and which PIDs is [Guess] (likely the SJB).
- **Sensor type: banded (strapped) to the inside of the rim, 180° opposite the valve stem**,
  not a valve-stem sensor. Warn tire shops: they can break it when mounting tires. [Confirmed] OG p.199
- Four road tires only; the compact spare has no sensor and the lamp stays on while it's
  fitted. [Confirmed] OG p.200
- Messages: LOW TIRE PRESSURE, TIRE PRESSURE MONITOR FAULT, TIRE PRESSURE SENSOR FAULT.
  [Confirmed] OG message center
- Lamp goes out after up to 2 min of driving over 32 km/h once inflated. [Confirmed] (2007-08
  OG, [manualslib](https://www.manualslib.com/manual/609659/Ford-Edge.html?page=195)); training
  procedure is in `src/manual/data/procedures.json`
- TSB 11-5-16: TPMS lamp from slow leaks due to bead-seat corrosion on 2009-2011 Edge/MKX.
  [Reported] [TrueDelta](https://www.truedelta.com/Ford-Edge-tsbs-728,2009)
- Radio frequency: 315 MHz is standard for Ford North America of this era. [Guess]

**For the app:** the 3D car's per-tire numbers need a mode 22 PID we haven't found. Until then,
show TPMS as one "OK / LOW / FAULT" state, which we can get from DTCs and later from MS-CAN.

---

## 6. Ford mode 22 PIDs (manufacturer data)

Public Ford mode 22 lists are thin and mostly for newer cars. What we have:

| Data | Module / header | Request | Formula | Tag |
| --- | --- | --- | --- | --- |
| Transmission fluid temperature | PCM (7E0) | `22 1E1C` | `((signed(A)*256)+B) * 9/8 + 320) / 10` → °F (OBDLink's Ford entry, tested on 2013 Escape) | [Reported] [OBDLink](https://support.obdlink.com/support/solutions/articles/43000708843-display-transmission-temperature-gauge); not tested on the 6F50 |
| Trans temp, alternative | | `22 1674` | `(A*256+B)*5/72 - 18` °C | [Reported] but listed under **Mazda**, not Ford. Try only if 1E1C fails |
| TPMS pressures, oil life, fuel level %, odometer, gear | probably SJB / IPC / PCM | unknown | unknown | not found. Discover with FORScan's PID list or by sniffing a scan tool |

How to fill the gaps safely: run FORScan (free, Windows/Android) with the OBDLink MX+ once,
note which modules answer and which PIDs it shows, then add those to `src/obd/`. All mode 22
reads are read-only. [Guess] (method)

---

## 7. Radio replacement / head unit fitment

The factory radio is a double-DIN-size unit with its own trim; the **DATC climate panel is a
separate module below it and stays in the car**. [Confirmed] (DATC is its own module per OG
p.51; kit fitment below) / stays-in-place [Reported]

| Part | Number | Notes | Tag |
| --- | --- | --- | --- |
| Dash kit (double-DIN) | **Metra 95-5812** (Ford/Lincoln/Mercury multi-kit 2004-up) | Install sheet lists "Ford Edge 2007-2010" with its own disassembly steps | [Confirmed] [Metra INST95-5812](https://cdn.shopify.com/s/files/1/2593/9010/files/INST95-5812_web.pdf) |
| Dash kit (single/double-DIN) | Metra 99-5815 | Same family; Edge listing not verified | [Reported] |
| Data interface with steering wheel controls | **Axxess AX-FD1-SWC** (Ford 2007-up) | Install sheet lists "Edge 2007-2010". Retains steering wheel buttons and (per retailer) chimes and SYNC. Satellite radio is lost | [Confirmed] for Edge listing [Metra manual](https://bilradiospes.no/media/multicase/documents/metra/ax-fd1-swc%20installasjonsmanual.pdf); chimes/SYNC [Reported] |
| Newer equivalent | Axxess AXTC-FD1 (Ford 2007-2022, data interface with SWC, excludes Sony/THX) | Fine for a non-Sony car | [Reported] [Metra](https://www.metraonline.com/part/AXTC-FD1) |
| Harness (if not using an interface) | Metra 70-5520 (non-amp) / 70-5521 (amplified Audiophile) | | [Reported], from the 95-5812 sheet's "sold separately" list |
| Antenna adapter | Ford 2005+ uses a Motorola-style plug with an adapter. Exact part not confirmed | | [Guess] |
| Wrong parts to avoid | Metra 99-5863HG, 99-5829CH, 99-5848CH | These are for the **2011-2014** Edge | [Confirmed] Metra pages |

**Vehicle-specific 9" Android units** sold "for Ford Edge 2007-2010" come with their own frame,
harness and a CAN decoder box for steering wheel buttons. They're a cheaper alternative to
95-5812 + AX-FD1-SWC. Quality varies a lot. [Reported], eBay/marketplace listings.

**Wiring (factory radio plug)** from
[modifiedlife](https://www.modifiedlife.com/2007-2010-ford-edge-radio-wiring-diagram-1st-gen-u387-cd3/),
marked "not yet verified" by that site: constant 12 V Gray/Red, ground Black/Blue, antenna
trigger Black. No factory accessory (switched) wire at the radio plug: the radio is woken over
the network, which is why a data interface (AX-FD1-SWC) is the clean way to get an accessory
signal. [Reported]; the "woken over the network" part is [Guess]

Speaker colours conflict between sources, so use a meter.

**Steering wheel controls wiring:** one site calls them resistance-based; Metra treats the Edge
as a data-interface car. Either way the AX-FD1-SWC handles it. [Reported], conflicting

---

## 8. Power for the head unit and OBD adapter

| Need | Use | Tag |
| --- | --- | --- |
| Head unit constant 12 V | Radio feed, passenger panel fuse 39 (20 A, "Radio") | [Confirmed] fuse table |
| Head unit accessory 12 V | Ideally from the data interface's accessory output, or fuse 41 (15 A "Delayed accessory": radio, lock switch lights, ambient lights). That keeps Ford's "radio on 10 min after key-off until a door opens" behaviour | fuse [Confirmed]; using it [Guess] |
| Radio 5 A circuit | Fuse 28 (5 A "Radio"), likely the radio's signal/start feed | [Confirmed] exists; role [Guess] |
| Satellite radio | Fuse 13 (5 A) | [Confirmed] |
| SYNC | Fuse 3 (15 A) | [Confirmed] |
| Climate control | Fuses 15 and 37 (10 A each) | [Confirmed] |
| Audiophile sub amp | Fuse 38 (20 A) | [Confirmed] |
| OBD port | Pin 16, fuse 20 (15 A), **always live**. An adapter left plugged in drains the battery unless it sleeps. The OBDLink MX+ has a low-power sleep mode, so leave it on and check that sleep is enabled | fuse [Confirmed]; MX+ sleep [Reported] |
| 12 V sockets | Up to 3 points, 180 W max; the engine should run for full load | [Confirmed] OG p.69 |

Fuse numbers are passenger-compartment panel unless noted, from `src/manual/data/fuses.json`.

---

## 9. Sensors present vs absent (for the dashboard)

| Sensor / data | Status | Tag |
| --- | --- | --- |
| Coolant temp, intake air temp, MAF, throttle, RPM, speed, fuel trims, O2 sensors, catalyst monitors, timing advance, engine load | Present, standard mode 01 | [Confirmed] (OBD-II requirement) |
| Fuel level | Probably in mode 01 PID 2F; else IPC mode 22 | [Guess] |
| Oil pressure | Switch only (cluster lamp), no gauge sender | [Guess] |
| Oil temperature | Not reported over OBD on this engine | [Guess] |
| Transmission fluid temp | PCM, mode 22 (see section 6) | [Reported] |
| Upstream O2 type | Not checked yet (narrowband vs wideband); the app keeps it as a guess | open |
| Per-tire pressure | Measured, not shown on dash; mode 22 unknown | [Confirmed] measured / PID open |
| Outside air temp | Shown on DATC panel (EXT) and mode 01 PID 46 if supported | [Confirmed] panel; PID [Guess] |
| Cabin temp sensor | In the DATC system (automatic mode needs it) | [Guess] |
| Rain sensor, blind-spot, adaptive cruise, lane keeping, push-button start | Absent on 2009 Edge | [Reported] (none in the 2009 OG) |
| Parking sensors | Rear only (PAM) | [Confirmed] OG p.85 "Reverse sensing" |

---

## 10. Common faults and service bulletins

Ordered by how much they matter for this car. Mileage/cost are owner reports.

| Problem | Symptoms / codes | Notes | Tag |
| --- | --- | --- | --- |
| **AWD power transfer unit (PTU) failure** | Burnt gear-oil smell, black thick fluid behind engine, whine; can send metal into the transmission | Typical failure ~80-100k mi (130-160k km), ~$1,000-2,800. No drain plug. Change PTU fluid early as prevention. SSM 46412 (driveline tick), ASI-44649 (PTU leak job aid) | [Reported] [Samarins](https://www.samarins.com/edge.html), [CarComplaints](https://m.carcomplaints.com/Ford/Edge/2007/transmission/ptu_failure.shtml), [TrueDelta](https://www.truedelta.com/2009-Ford-Edge/transmission-problems-728) |
| **Internal water pump (3.5L)** | Coolant loss with no outside leak, milky oil, overheating | Pump is behind the timing cover, driven by the timing chain. Failure leaks coolant into the oil and can ruin the engine. ~12 h labour. Watch coolant level and the oil dipstick | [Reported] Samarins, [CarComplaints](https://www.carcomplaints.com/Ford/Edge/2009/cooling_system/water_pump_failed.shtml) |
| **Transmission range sensor** (TSB 10-21-02 / 13-5-27) | Starts in 5th, slips into neutral, PRNDL display error, backup camera on in Drive, cruise drops out | Sensor replacement | [Reported] Samarins, TrueDelta |
| 6F50 harsh shifts / hesitation | Harsh bump rolling to a stop (TSB 11-5-6), hesitation/surge (AS-21769) | PCM reflash | [Reported] TrueDelta |
| EVAP / purge valve | P0456, P0455, P2196, rough start after fuelling | Purge valve behind air filter box | [Reported] [1A Auto](https://blog.1aauto.com/1st-gen-ford-edge-problems/) |
| Door ajar lamp stays on | Interior lights stay on, battery drain | Switch is inside the latch, driver front most common | [Reported] 1A Auto |
| Power steering hose leak | Buzzing pump, red/brown drips | TSB ASI-44308: leak at the banjo fitting | [Reported] |
| Headlights out, high-beam indicator on | P0193 reported | Try fuse 23 reset, then dealer | [Reported] 1A Auto |
| Rear growl/howl | Rear wheel area, AWD | TSB SB-20725, 14-0098 | [Reported] TrueDelta |
| Fuel odour (AWD) | Propane/natural gas smell at idle | SSM 47230 | [Reported] TrueDelta |
| Airbag light flashing | Stored RCM code | SIS-21841 software (2009-2011) | [Reported] |
| Coil / plug | Misfires P0300-P0306; old plugs can damage coils | Plugs at the service interval | [Reported] Samarins |
| A/C blend door actuator | Clicking behind dash, wrong temperature one side | Common on DATC cars | [Reported] Samarins |
| Hard brake pedal | Booster | Bulletin 13N02 is 2010-2013 only | [Reported] |

Top complaint categories for the 2009 Edge (NHTSA, via
[CarComplaints](https://www.carcomplaints.com/Ford/Edge/2009/)): airbags 130 (Takata), brakes
44, fuel system 24, engine 20, drivetrain 18, electrical 16.

---

## 11. Open questions to check in the car

1. Run one FORScan or OBDLink network scan: list of modules, which bus each is on, PCM supported
   PIDs, whether the TCM is separate. Fills sections 3 and 6.
2. Read the door-jamb label: tire size and pressure (P245 vs P235).
3. Check the radio: SYNC (press the phone button: "NO PHONE" means none), 4 or 9 speakers.
4. Check for a block heater cord in the grille.
5. Check the VIN for open recalls (section 1).
6. With the MX+ on MS-CAN, record 30 s of idle traffic while pressing door, blinker, lights and
   climate buttons (learn mode in `src/comfort/`). That starts our own CAN ID table.
