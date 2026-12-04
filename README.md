# Edge Reader

A browser dashboard for a **2009 Ford Edge SEL**: connect to the car through a
Bluetooth LE OBD-II adapter, see live engine data, and read trouble codes. A
built-in **simulator** fakes the car so everything can be tried without it.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + simulator tests
npm run build      # static site in dist/ (works from any sub-folder, e.g. GitHub Pages)
```

Web Bluetooth needs **https or localhost** and **Chrome or Edge** on Android,
Windows, macOS, Linux or ChromeOS. It does not work on iPhone/iPad or in Safari.
The simulator works in any browser.

## What adapter to buy

An ELM327-compatible adapter that speaks **Bluetooth Low Energy** (often sold as
"BLE", "Bluetooth 4.0" or "works with iPhone"). Classic Bluetooth adapters that
pair with a PIN can't be reached from a browser. The app knows the common BLE
layouts (FFF0, FFE0, 18F0, Vgate iCar Pro) and falls back to auto-detection.

## In the car

1. Plug the adapter into the OBD port under the dash, left of the steering column.
2. Turn the key to ON or start the engine.
3. Open the app in Chrome, tap **Connect to car (Bluetooth)**, pick the adapter.

## How it's built

| Folder | What |
| --- | --- |
| `src/obd/transport.ts` | `Transport` interface, a text pipe to an ELM327 |
| `src/obd/ble.ts` | Web Bluetooth transport |
| `src/obd/elm327.ts` | command queue, waits for the `>` prompt, timeouts |
| `src/obd/parse.ts` | cleans answers, detects errors, reassembles multi-frame |
| `src/obd/connection.ts` | `ObdConnection`: init, `sendCommand`, `query`, VIN, supported PIDs, check engine status |
| `src/obd/pids.ts` | mode 01 PID decoders (metric) and US unit conversion |
| `src/obd/live.ts` | `LiveDataSource`: polls PIDs, emits `{ pid, value, unit, t }` |
| `src/obd/ObdProvider.tsx` | React context: `useObd()` |
| `src/sim/` | fake ELM327 + fake Edge with scenarios (healthy, lean P0171/P0174, misfire, worn converter P0420, EVAP, key on, ignition off) |
| `src/dashboard/` | gauge dashboard (separate work) |
| `src/dtc/` | trouble code screen (separate work) |

After connecting, the adapter is set to echo off, no spaces, no headers, protocol
6 (ISO 15765-4 CAN 11-bit 500k, what 2008+ Fords use). If the car doesn't answer
on protocol 6 the app lets the adapter search automatically.

### Using the connection from a screen

```tsx
const { connection, live } = useObd();
const text = await connection.sendCommand("03");   // "430201710174\n4300"
const msgs = await connection.query("010C");       // [[0x41, 0x0C, 0x1A, 0xF8]]
live.setPids(["010C", "010D"]);
const stop = live.subscribe((s) => console.log(s.pid, s.value, s.unit));
```

## Guesses to check on the real car

- Which PIDs the Edge's computer actually supports (the simulator's list is a guess; the app reads the real list at connect).
- Whether the transmission computer also answers (the simulator assumes it does).
- BLE service layouts for the specific adapter you buy.
- Simulator numbers (fuel trims, warm-up, rpm per gear) are plausible, not measured.

## In-dash screen mode

Tap **In-dash screen mode** (or open the app with `?headunit`) for a full-screen, landscape layout meant for a screen mounted in the dash: Home, Media, Phone (CarPlay / Android Auto), Climate, Car and Wheel. Code is in `src/headunit/`.

- The app never sends commands to the car. Climate controls are a simulator preview only; use the dash knobs.
- CarPlay and Android Auto can't run in a browser. The Phone screen opens the head unit's own phone-link app on Android.
- Steering wheel buttons arrive as Android media keys once the head unit's steering-wheel setup has learned them.

## 3D car and Customize

The 3D Edge on the in-dash Home screen and at the top of the phone layout comes
from an OBJ model Ace supplied (a 2008 Edge, same body as 2009). It's converted
into a 275 KB GLB (meshopt-compressed, down from 1.6 MB) with:

```bash
node scripts/build-car-model.mjs path/to/26993_Ford_Edge_2008.obj   # writes public/models/edge.glb
```

The OBJ's parts are only numbered, so the script's part map (wheels, doors,
liftgate, blinker lenses, materials) was worked out from each part's position.
Matched to photos of real 2009 Edge SELs: body-colour handles and mirrors, black
lower cladding, chrome three-bar grille and twin exhaust tips, gunmetal 18"
wheels, dark tinted glass over a dark cabin (the model has no interior), amber
front signals in the outer corner of the headlamps, and red rear signals in the
tail lamps (North American spec). Brake lights come on when the speed drops
fast. Guesses: hinge positions and which piece of each lamp is the signal.
"Sharp" quality adds real-time shadows; "Battery saver" drops the clear-coat paint.

**Customize** (in-dash: Style; phone: Customize tab) saves to this browser:
light / dark / night / auto mode, accent colour, paint colour, camera view,
slow auto-turn, road on/off, speed gauge style (digits, dial, bar), units,
in-dash car side and size, show the car on the phone layout, and 3D quality
(battery saver draws 30 fps at lower resolution).
