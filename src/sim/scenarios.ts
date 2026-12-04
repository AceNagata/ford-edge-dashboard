/**
 * Simulated situations for testing the app without the car.
 * The trouble codes here are standard generic codes that show up on Edges with
 * the 3.5L V6; the "symptom" numbers (fuel trims, rpm wobble) are rough guesses
 * at what those faults look like, good enough for testing the screens.
 */

export type ScenarioId = "healthy" | "lean" | "misfire" | "cat" | "evap" | "keyOn" | "ignitionOff";

export interface Scenario {
  id: ScenarioId;
  label: string;
  description: string;
  /** Codes stored in the computer (mode 03). Setting any turns the check engine light on. */
  stored: string[];
  /** Codes seen once but not confirmed yet (mode 07). */
  pending: string[];
  engineRunning: boolean;
  /** Car computer answers at all (false = key off, bus asleep). */
  ecuAwake: boolean;
  /** Extra long-term fuel trim in %, per bank. */
  leanBias?: number;
  /** RPM wobble at idle, in rpm. */
  roughIdle?: number;
  /** Catalytic converter worn out on bank 1: the downstream O2 sensor copies the upstream one. */
  catWornBank1?: boolean;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "healthy",
    label: "Healthy, driving around",
    description: "No trouble codes. Engine warms up and the car loops through idle, city and highway speeds.",
    stored: [],
    pending: [],
    engineRunning: true,
    ecuAwake: true,
  },
  {
    id: "lean",
    label: "Running lean, both banks (P0171, P0174)",
    description: "Check engine light on. Fuel trims run high, worst at idle, like a vacuum leak at the intake.",
    stored: ["P0171", "P0174"],
    pending: [],
    engineRunning: true,
    ecuAwake: true,
    leanBias: 18,
  },
  {
    id: "misfire",
    label: "Misfire (P0300, P0302)",
    description: "Check engine light on. Random misfire plus cylinder 2, rough idle.",
    stored: ["P0300", "P0302"],
    pending: ["P0302"],
    engineRunning: true,
    ecuAwake: true,
    roughIdle: 90,
  },
  {
    id: "cat",
    label: "Worn catalytic converter (P0420)",
    description: "Check engine light on. Bank 1's rear oxygen sensor switches like the front one, a sign the converter no longer stores oxygen.",
    stored: ["P0420"],
    pending: [],
    engineRunning: true,
    ecuAwake: true,
    catWornBank1: true,
  },
  {
    id: "evap",
    label: "Small EVAP leak, pending (P0456)",
    description: "Light off. A pending code for a very small fuel vapor leak, often a loose gas cap.",
    stored: [],
    pending: ["P0456"],
    engineRunning: true,
    ecuAwake: true,
  },
  {
    id: "keyOn",
    label: "Key on, engine off",
    description: "The computer answers but the engine is stopped: 0 rpm, battery around 12.4 V.",
    stored: [],
    pending: [],
    engineRunning: false,
    ecuAwake: true,
  },
  {
    id: "ignitionOff",
    label: "Ignition off (car not answering)",
    description: "The adapter works but the car is asleep, to test the 'turn the key on' message.",
    stored: [],
    pending: [],
    engineRunning: false,
    ecuAwake: false,
  },
];

export const SCENARIO_BY_ID = Object.fromEntries(SCENARIOS.map((s) => [s.id, s])) as Record<ScenarioId, Scenario>;
