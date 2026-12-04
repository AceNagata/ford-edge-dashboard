import { useEffect, useMemo, useRef, useState } from 'react';
import './dashboard.css';
import type { LiveDataSource } from './types';
import { useObd } from '../obd/ObdProvider';
import { SampleBuffer } from './buffer';
import { DASHBOARD_PIDS, PIDS, toDisplay, type UnitSystem } from './pids';
import { Gauge, type Zone } from './Gauge';
import { LineChart, type Series } from './LineChart';
import { analyze, type Finding } from './health';
import { useSettings } from '../settings/SettingsProvider';
import { Icon } from '../components/Icon';

const WINDOW_MS = 60_000;
const FRAME_MS = 100;

/** Live tab: the dashboard fed by the app's current connection (car or simulator). */
export function LiveDashboard() {
  const { live, sim, snapshot } = useObd();
  const responding = snapshot.state === 'connected' && !!snapshot.info?.carResponding;
  // Keep showing the last readings after a dropped link, marked as old (see the stale banner).
  if (!live || (!responding && snapshot.state !== 'error')) {
    const waiting = snapshot.state === 'connected' || snapshot.state === 'connecting';
    return (
      <div className="dash">
        <section className="card dash-empty">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
            <path d="M4 17a8 8 0 1 1 16 0 M12 17l4-5" />
          </svg>
          <h3>{waiting ? 'Waiting for the car' : 'No live data yet'}</h3>
          <p className="muted">
            {waiting
              ? 'Gauges appear as soon as the engine computer answers. Turn the key to ON if you haven\'t.'
              : 'Connect the adapter above, or try the simulator, to see engine speed, temperatures, fuel trims and oxygen sensors live.'}
          </p>
        </section>
      </div>
    );
  }
  return <Dashboard source={live} simulated={!!sim} />;
}

interface Props {
  source: LiveDataSource;
  /** Show the "simulated data" banner. */
  simulated?: boolean;
}

export function Dashboard({ source, simulated }: Props) {
  const buf = useMemo(() => new SampleBuffer(WINDOW_MS), []);
  const [now, setNow] = useState(Date.now());
  // Units live in Customize so every screen agrees; the toggle here changes the same setting.
  const { settings, update } = useSettings();
  const units: UnitSystem = settings.units;
  const setUnits = (u: UnitSystem) => update({ units: u });
  const { snapshot } = useObd();
  const lost = snapshot.state !== 'connected';
  const [supported, setSupported] = useState<Set<string> | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  useEffect(() => {
    let alive = true;
    buf.clear();
    setSupported(null);
    source.getSupportedPids()
      .then((p) => { if (alive && p.length) setSupported(new Set(p.map((x) => x.toUpperCase()))); })
      .catch(() => { /* unknown: show everything */ });
    source.setPids(DASHBOARD_PIDS);
    const off = source.subscribe((s) => { if (!pausedRef.current) buf.push(s); });
    const timer = setInterval(() => { if (!pausedRef.current) setNow(Date.now()); }, FRAME_MS);
    return () => { alive = false; off(); clearInterval(timer); };
  }, [source, buf]);


  const shown = (pid: string) => !supported || supported.has(pid);
  const disp = (pid: string) => {
    const v = buf.latest(pid);
    return v === undefined ? undefined : toDisplay(PIDS[pid], v, units);
  };
  const series = (pid: string, color: string, label = PIDS[pid].label): Series => ({
    key: pid, label, color, points: buf.get(pid),
  });

  const findings = analyze(buf);
  const lastAt = Math.max(0, ...DASHBOARD_PIDS.map((p) => buf.get(p).at(-1)?.t ?? 0));
  const staleFor = lastAt ? Math.round((now - lastAt) / 1000) : 0;
  const usTemp = (c: number) => (units === 'us' ? (c * 9) / 5 + 32 : c);

  const gauges: { pid: string; zones?: Zone[] }[] = [
    { pid: '010C', zones: [{ from: 6000, to: 7001, level: 'critical' }] },
    { pid: '010D' },
    { pid: '0105', zones: [{ from: usTemp(106), to: usTemp(112), level: 'warning' }, { from: usTemp(112), to: usTemp(131), level: 'critical' }] },
    { pid: '0104' },
    { pid: '0111' },
    { pid: '0142', zones: [{ from: 10, to: 12.2, level: 'warning' }, { from: 15.2, to: 16.1, level: 'warning' }] },
    { pid: '010F' },
    { pid: '0110' },
    { pid: '010E' },
    { pid: '012F', zones: [{ from: 0, to: 12, level: 'warning' }] },
  ];

  const speedDisp = toDisplay(PIDS['010D'], 0, units);

  return (
    <div className="dash">
      <div className="dash-bar">
        <h2>Live data</h2>
        {simulated && <span className="badge info">Simulated data, not from the car</span>}
        <div className="spacer" />
        <div className="seg" role="group" aria-label="Units">
          <button aria-pressed={units === 'us'} onClick={() => setUnits('us')}>mph · °F</button>
          <button aria-pressed={units === 'metric'} onClick={() => setUnits('metric')}>km/h · °C</button>
        </div>
        <button onClick={() => setPaused((p) => !p)}>{paused ? 'Resume' : 'Pause'}</button>
      </div>

      {(lost || (!paused && staleFor >= 5)) && (
        <div className="callout warn dash-stale" role="status">
          <Icon name="alert" />
          <p>
            {lost
              ? 'The adapter is disconnected. These are the last readings. Reconnect to resume.'
              : `No new readings for ${staleFor} seconds. The adapter may be busy, out of range, or the key was turned off.`}
          </p>
        </div>
      )}

      <Findings items={findings} />

      <div className="gauges">
        {gauges.filter((g) => shown(g.pid)).map(({ pid, zones }) => (
          <Gauge key={pid} label={PIDS[pid].label} display={disp(pid)} zones={zones} help={PIDS[pid].help}
            guessNote={PIDS[pid].guess ? PIDS[pid].guessNote : undefined} />
        ))}
      </div>

      <div className="charts">
        <LineChart title="Engine RPM" unit="rpm" yMin={0} yMax={7000} tickStep={1000} windowMs={WINDOW_MS} now={now} digits={0}
          series={[series('010C', '--series-1', 'RPM')]} />
        <LineChart title="Speed" unit={speedDisp.unit} yMin={0} yMax={units === 'us' ? 100 : 160} windowMs={WINDOW_MS} now={now} digits={0}
          series={[{ ...series('010D', '--series-1', 'Speed'), points: convert(buf.get('010D'), units === 'us' ? 0.621371 : 1) }]} />
        <LineChart title="Fuel trims" unit="%" yMin={-25} yMax={25} tickStep={10} windowMs={WINDOW_MS} now={now} refLine={0}
          band={{ from: -10, to: 10, label: 'healthy long-term trim, ±10%' }}
          note="Positive = computer adding fuel (engine sees lean). Negative = removing fuel (rich). Short-term trims bouncing is normal; long-term trims are what matter."
          series={[
            series('0106', '--series-1', 'Short B1'),
            series('0107', '--series-2', 'Long B1'),
            series('0108', '--series-3', 'Short B2'),
            series('0109', '--series-4', 'Long B2'),
          ].filter((s) => shown(s.key))} />
        <LineChart title="O2 sensors, bank 1" unit="V" yMin={0} yMax={1} tickStep={0.25} windowMs={WINDOW_MS} now={now} refLine={0.45} digits={2}
          note="Upstream should swing quickly across the dashed 0.45 V line. Downstream should stay fairly flat. Bank 1 is the side with cylinder 1."
          series={[series('0114', '--series-1', 'Upstream'), series('0115', '--series-2', 'Downstream')].filter((s) => shown(s.key))} />
        {(shown('0118') || shown('0119')) && (
          <LineChart title="O2 sensors, bank 2" unit="V" yMin={0} yMax={1} tickStep={0.25} windowMs={WINDOW_MS} now={now} refLine={0.45} digits={2}
            note="Same as bank 1. Comparing the two banks side by side helps spot a single bad sensor."
            series={[series('0118', '--series-1', 'Upstream'), series('0119', '--series-2', 'Downstream')].filter((s) => shown(s.key))} />
        )}
        <LineChart title="Coolant temperature" unit={units === 'us' ? '°F' : '°C'}
          yMin={units === 'us' ? 50 : 0} yMax={units === 'us' ? 250 : 120} tickStep={units === 'us' ? 50 : 30} windowMs={WINDOW_MS} now={now} digits={0}
          band={{ from: usTemp(90), to: usTemp(105), label: 'typical warm range (guess, not a Ford spec)' }}
          series={[{ ...series('0105', '--series-1', 'Coolant'), points: units === 'us' ? buf.get('0105').map((p) => ({ t: p.t, v: (p.v * 9) / 5 + 32 })) : buf.get('0105') }]} />
      </div>

      <p className="footnote">
        Items tagged <span className="guess">guess</span> are assumptions about the 2009 Edge that still need checking on the real car.
        Gauges the car does not report are hidden once the adapter tells us which PIDs it supports.
      </p>
    </div>
  );
}

function Findings({ items }: { items: Finding[] }) {
  if (!items.length) return <section className="findings card"><p className="muted dash-loading">Reading the engine…</p></section>;
  const order = { critical: 0, warning: 1, info: 2, good: 3 };
  const label = { critical: 'Act now', warning: 'Check', info: 'Note', good: 'OK' };
  return (
    <section className="findings card" aria-live="polite">
      <h3>What the data says</h3>
      <ul>
        {[...items].sort((a, b) => order[a.level] - order[b.level]).map((f) => (
          <li key={f.id} className={f.level}>
            <span className={`dash-status ${f.level}`}>{label[f.level]}</span>
            <div><strong>{f.title}</strong> {f.guess && <span className="guess" title="Rule of thumb, not a Ford spec">guess</span>}<br /><span className="muted">{f.detail}</span></div>
          </li>
        ))}
      </ul>
      <p className="note">These are general rules of thumb that point at where to look, not a final diagnosis.</p>
    </section>
  );
}

const convert = (pts: { t: number; v: number }[], k: number) => (k === 1 ? pts : pts.map((p) => ({ t: p.t, v: p.v * k })));
