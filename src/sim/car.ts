import { SCENARIO_BY_ID, type Scenario, type ScenarioId } from "./scenarios";

/**
 * A rough physical model of a 2009 Ford Edge (3.5L V6, 6-speed automatic)
 * driving a repeating loop: idle, city, highway, slow down, idle.
 * Numbers are plausible, not measured from a real Edge.
 */

/** Small seeded random generator so runs are repeatable in tests. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Drive loop, seconds -> target speed km/h. Linear between points. */
const DRIVE_LOOP: [number, number][] = [
  [0, 0],
  [12, 0],
  [22, 50],
  [40, 50],
  [50, 100],
  [70, 100],
  [82, 0],
  [90, 0],
];
const LOOP_SECONDS = 90;

/** rpm per km/h in each gear, and the speed where we shift up. Rough guesses. */
const GEARS = [
  { upAt: 18, k: 120 },
  { upAt: 32, k: 72 },
  { upAt: 52, k: 42 },
  { upAt: 72, k: 28 },
  { upAt: 92, k: 21 },
  { upAt: Infinity, k: 17.5 },
];

export interface CarState {
  rpm: number;
  speedKmh: number;
  coolantC: number;
  oilC: number;
  intakeC: number;
  ambientC: number;
  loadPct: number;
  throttlePct: number;
  pedalPct: number;
  mafGs: number;
  timingDeg: number;
  stft: [number, number];
  ltft: [number, number];
  fuelPct: number;
  baroKpa: number;
  voltage: number;
  runTimeS: number;
  distSinceClearKm: number;
  distWithMilKm: number;
  lambdaCmd: number;
  /** O2 sensor volts: [bank 1 sensor 1, bank 1 sensor 2, bank 2 sensor 1, bank 2 sensor 2]. */
  o2: [number, number, number, number];
}

export interface FreezeFrame {
  dtc: string;
  state: CarState;
}

export class SimulatedCar {
  scenario: Scenario;
  stored: string[];
  pending: string[];
  freezeFrame: FreezeFrame | null = null;
  state: CarState;
  /** Simulation runs this many times faster than real time for warm-up (so you see it move). */
  warmupSpeedup = 6;
  private startedAt: number;
  private lastUpdate: number;
  private rand: () => number;

  constructor(scenarioId: ScenarioId = "healthy", now = Date.now(), seed = 2009) {
    this.rand = mulberry32(seed);
    this.startedAt = now;
    this.lastUpdate = now;
    this.scenario = SCENARIO_BY_ID[scenarioId];
    this.stored = [...this.scenario.stored];
    this.pending = [...this.scenario.pending];
    this.state = this.initialState();
    this.captureFreezeFrame();
  }

  get ecuAwake() {
    return this.scenario.ecuAwake;
  }

  get milOn() {
    return this.stored.length > 0;
  }

  setScenario(id: ScenarioId, now = Date.now()) {
    this.scenario = SCENARIO_BY_ID[id];
    this.stored = [...this.scenario.stored];
    this.pending = [...this.scenario.pending];
    this.startedAt = now;
    this.lastUpdate = now;
    this.state = this.initialState();
    this.captureFreezeFrame();
  }

  /** Mode 04: clear codes, freeze frame and reset the "since cleared" counters. */
  clearCodes() {
    this.stored = [];
    this.pending = [];
    this.freezeFrame = null;
    this.state.distSinceClearKm = 0;
    this.state.distWithMilKm = 0;
    // Like a real car, the fault itself is still there: trims stay off, and the
    // computer would set the code again after enough driving. We don't model that yet.
  }

  private initialState(): CarState {
    const running = this.scenario.engineRunning;
    return {
      rpm: running ? 1100 : 0, // cold start fast idle
      speedKmh: 0,
      coolantC: 15,
      oilC: 14,
      intakeC: 16,
      ambientC: 12,
      loadPct: running ? 25 : 0,
      throttlePct: running ? 13 : 11,
      pedalPct: 0,
      mafGs: running ? 6 : 0,
      timingDeg: running ? 12 : 0,
      stft: [0, 0],
      ltft: [1.6, -0.8],
      fuelPct: 62,
      baroKpa: 99,
      voltage: running ? 14.3 : 12.4,
      runTimeS: 0,
      distSinceClearKm: 1243,
      distWithMilKm: this.scenario.stored.length ? 87 : 0,
      lambdaCmd: 1,
      o2: [0.45, 0.45, 0.45, 0.45], // cold sensors sit near 0.45 V
    };
  }

  private captureFreezeFrame() {
    this.freezeFrame = this.stored.length ? { dtc: this.stored[0], state: this.symptomState({ ...this.state, coolantC: 88, rpm: 690, loadPct: 21, speedKmh: 0 }) } : null;
  }

  private symptomState(s: CarState): CarState {
    const bias = this.scenario.leanBias ?? 0;
    if (bias) {
      s.ltft = [s.ltft[0] + bias, s.ltft[1] + bias];
      s.stft = [s.stft[0] + 4, s.stft[1] + 4];
    }
    return s;
  }

  /** Advance the model to `now`. Safe to call often. */
  update(now = Date.now()) {
    const dt = Math.max(0, Math.min(5, (now - this.lastUpdate) / 1000));
    this.lastUpdate = now;
    const s = this.state;
    const r = () => this.rand() * 2 - 1; // -1..1
    const running = this.scenario.engineRunning;

    if (!running) {
      Object.assign(s, { rpm: 0, speedKmh: 0, loadPct: 0, mafGs: 0, timingDeg: 0, pedalPct: 0, throttlePct: 11 + r() * 0.3 });
      s.voltage = 12.4 + r() * 0.03;
      s.stft = [0, 0];
      s.o2 = [0.45, 0.45, 0.45, 0.45].map((v) => v + r() * 0.01) as CarState["o2"];
      return;
    }

    const elapsed = (now - this.startedAt) / 1000;
    s.runTimeS = Math.floor(elapsed);

    // Target speed from the drive loop, and whether we're speeding up.
    const tLoop = elapsed % LOOP_SECONDS;
    const target = interpolate(DRIVE_LOOP, tLoop);
    const ahead = interpolate(DRIVE_LOOP, (tLoop + 1) % LOOP_SECONDS);
    const accel = ahead - target; // km/h per second
    s.speedKmh = Math.max(0, target + r() * 0.6);

    // Warm-up: coolant heads to ~92 °C, oil lags behind.
    const warm = 1 - Math.exp((-dt * this.warmupSpeedup) / 240);
    s.coolantC += (92 + r() * 0.5 - s.coolantC) * warm;
    s.oilC += (98 - s.oilC) * warm * 0.6;
    s.intakeC += (s.ambientC + 10 + s.speedKmh * -0.05 - s.intakeC) * Math.min(1, dt / 20);

    // Engine speed from gear, with idle floor (fast idle while cold).
    const idle = 650 + Math.max(0, 50 - s.coolantC) * 9;
    let rpm = idle;
    if (s.speedKmh > 3) {
      const gear = GEARS.find((g) => s.speedKmh < g.upAt) ?? GEARS[GEARS.length - 1];
      rpm = Math.max(idle, s.speedKmh * gear.k + (accel > 0 ? 350 : 0));
    }
    const rough = this.scenario.roughIdle ?? 0;
    rpm += r() * (s.speedKmh < 3 ? 12 + rough : 25);
    s.rpm = Math.max(0, rpm);

    // Load, throttle and air flow.
    const cruiseLoad = 18 + s.speedKmh * 0.2;
    const load = accel > 0.5 ? 55 + accel * 4 : accel < -0.5 ? 12 : s.speedKmh < 3 ? 22 : cruiseLoad;
    s.loadPct = clamp(load + r() * 2, 0, 100);
    s.pedalPct = clamp(accel > 0.5 ? 25 + accel * 5 : s.speedKmh > 3 && accel >= -0.5 ? 12 + s.speedKmh * 0.08 : 0, 0, 100);
    s.throttlePct = clamp(12 + s.pedalPct * 0.7 + r() * 0.4, 0, 100);
    s.mafGs = Math.max(0, (s.rpm / 120) * 3.5 * 1.2 * (s.loadPct / 100) + r() * 0.2);
    s.timingDeg = s.speedKmh < 3 ? 14 + r() * 2 : accel > 0.5 ? 18 + r() * 2 : 28 + r() * 3;
    s.lambdaCmd = accel > 3 ? 0.9 : 1;

    // Fuel trims: small wander when healthy, high when a lean fault is active.
    const bias = this.scenario.leanBias ?? 0;
    const biasNow = bias * (s.speedKmh < 3 ? 1 : 0.45); // vacuum leaks matter most at idle
    s.ltft = [1.6 + biasNow * 0.8, -0.8 + biasNow * 0.8];
    s.stft = [r() * 3 + biasNow * 0.25, r() * 3 + biasNow * 0.25];

    // Oxygen sensors. Warm and in closed loop, the front sensors flip between
    // rich (~0.8 V) and lean (~0.1 V) about once a second; the rear ones sit
    // steady because a healthy converter evens things out. Rough model.
    const closedLoop = s.coolantC > 60 && accel >= -2 && accel <= 3;
    const fuelCut = accel < -2;
    const front = (phaseOffset: number) => {
      if (fuelCut) return 0.04 + this.rand() * 0.03;
      if (!closedLoop) return accel > 3 ? 0.85 + r() * 0.03 : 0.45 + r() * 0.02;
      const wave = Math.sin(2 * Math.PI * (elapsed * 1.0 + phaseOffset));
      const leanShift = bias ? 0.65 : 0; // lean fault: mostly reads lean
      return wave > leanShift ? 0.78 + r() * 0.08 : 0.12 + r() * 0.06;
    };
    const b1s1 = front(0);
    const b2s1 = front(0.37);
    const rear = () => (fuelCut ? 0.1 + this.rand() * 0.05 : closedLoop ? 0.68 + r() * 0.05 : 0.45 + r() * 0.02);
    const b1s2 = this.scenario.catWornBank1 && closedLoop ? b1s1 * 0.92 + r() * 0.03 : rear();
    s.o2 = [b1s1, b1s2, b2s1, rear()];

    s.voltage = 14.25 + r() * 0.08;
    s.fuelPct = Math.max(3, s.fuelPct - dt * 0.002);
    const km = (s.speedKmh * dt) / 3600;
    s.distSinceClearKm += km;
    if (this.milOn) s.distWithMilKm += km;
  }
}

function interpolate(points: [number, number][], t: number): number {
  for (let i = 1; i < points.length; i++) {
    const [t1, v1] = points[i];
    const [t0, v0] = points[i - 1];
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0 || 1);
  }
  return points[points.length - 1][1];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
