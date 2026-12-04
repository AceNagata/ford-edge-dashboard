import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./comfort.css";
import { Icon } from "../components/Icon";
import { useObd } from "../obd/ObdProvider";
import { describeError } from "../obd/connection";
import { dataHex, idHex, toCandump } from "./frames";
import { ARM_TIMEOUT_MS, ComfortWriter } from "./guard";
import { findCandidates, type Candidate } from "./learn";
import { SIM_BUTTON_LABELS, SIM_MODES, SimComfortBus, type SimButton } from "./simBus";
import { StnComfortBus } from "./stnBus";
import { downloadText, loadActions, sanitize, saveActions } from "./store";
import { COMFORT_CATEGORIES, type CanBus, type CanFrame, type ComfortCategory, type LearnedAction } from "./types";

const BASELINE_MS = 3000;
const PRESS_MS = 5000;

type Phase = { step: "idle" } | { step: "baseline"; until: number } | { step: "press"; until: number } | { step: "results"; candidates: Candidate[] };

/**
 * Screen buttons for climate and other comfort functions, taught by pressing
 * the real panel button once ("learn mode"). Simulator by default; the real
 * car needs an OBDLink adapter, the car parked, and an explicit arm switch.
 */
export function ComfortControl() {
  const { connection, sim, snapshot, live } = useObd();
  const carPossible = !!connection && !sim && snapshot.state === "connected";
  const [source, setSource] = useState<"simulator" | "car">("simulator");
  const [carOk, setCarOk] = useState(false);
  const [busError, setBusError] = useState<string | null>(null);
  const [busReady, setBusReady] = useState(false);

  // Drop back to the simulator if the adapter goes away.
  useEffect(() => {
    if (!carPossible && source === "car") setSource("simulator");
  }, [carPossible, source]);

  const bus: CanBus = useMemo(
    () => (source === "car" && connection ? new StnComfortBus(connection.elm, connection.transport) : new SimComfortBus()),
    [source, connection],
  );
  const writer = useMemo(() => new ComfortWriter(bus), [bus]);
  const simBus = bus instanceof SimComfortBus ? bus : null;

  // Open the bus. On the car this pauses live data, because the adapter can
  // only listen to one network at a time.
  useEffect(() => {
    let cancelled = false;
    setBusReady(false);
    setBusError(null);
    if (source === "car" && !carOk) return;
    (async () => {
      if (source === "car") await live?.stop();
      try {
        await bus.open();
        if (!cancelled) setBusReady(true);
      } catch (err) {
        if (!cancelled) setBusError(describeError(err));
      }
    })();
    return () => {
      cancelled = true;
      writer.disarm();
      void bus.close().then(() => {
        if (source === "car" && connection?.state.info?.carResponding) live?.start();
      });
    };
  }, [bus, writer, source, carOk, live, connection]);

  // Re-render on arm changes and once a second for the countdown.
  const [, force] = useState(0);
  useEffect(() => writer.subscribe(() => force((n) => n + 1)), [writer]);
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => (simBus ? simBus.onChange(() => force((n) => n + 1)) : undefined), [simBus]);
  const guard = writer.state;
  const armLeft = guard.armed && guard.armedAt ? Math.max(0, Math.ceil((ARM_TIMEOUT_MS - (Date.now() - guard.armedAt)) / 1000)) : 0;

  const [actions, setActions] = useState<LearnedAction[]>(loadActions);
  const updateActions = (fn: (l: LearnedAction[]) => LearnedAction[]) =>
    setActions((l) => {
      const next = fn(l);
      saveActions(next);
      return next;
    });
  const [notice, setNotice] = useState<string | null>(null);

  const press = async (a: LearnedAction) => {
    try {
      const r = await writer.press(a);
      setNotice(r.ok ? `Sent “${a.label}”.` : r.reason);
    } catch (err) {
      setNotice(`Couldn't send: ${describeError(err)}`);
    }
  };

  // ------------------------------------------------------------ learn mode
  const [label, setLabel] = useState("Fan up");
  const [category, setCategory] = useState<ComfortCategory>("climate");
  const [phase, setPhase] = useState<Phase>({ step: "idle" });
  const baseline = useRef<CanFrame[]>([]);
  const pressed = useRef<CanFrame[]>([]);
  const capture = useRef<CanFrame[]>([]);
  const [tried, setTried] = useState<string | null>(null);

  const startLearning = useCallback(async () => {
    baseline.current = [];
    pressed.current = [];
    capture.current = [];
    setTried(null);
    setNotice(null);
    const baselineUntil = Date.now() + BASELINE_MS;
    setPhase({ step: "baseline", until: baselineUntil });
    try {
      await bus.startMonitor((f) => {
        capture.current.push(f);
        if (capture.current.length > 20000) capture.current.shift();
        (f.t < baselineUntil ? baseline.current : pressed.current).push(f);
      });
    } catch (err) {
      setBusError(describeError(err));
      setPhase({ step: "idle" });
      return;
    }
    setTimeout(() => setPhase({ step: "press", until: Date.now() + PRESS_MS }), BASELINE_MS);
    setTimeout(async () => {
      await bus.stopMonitor();
      setPhase({ step: "results", candidates: findCandidates(baseline.current, pressed.current) });
    }, BASELINE_MS + PRESS_MS);
  }, [bus]);

  const candidateAction = (c: Candidate): LearnedAction => ({
    id: `${idHex(c.id)}-${Date.now().toString(36)}`,
    category,
    label: label.trim() || "Button",
    frames: c.frames.map((data) => ({ id: c.id, data })),
    source: bus.kind,
    confirmed: false,
    learnedAt: Date.now(),
  });

  const tryCandidate = async (c: Candidate) => {
    await press(candidateAction(c));
    setTried(idHex(c.id));
  };

  const saveCandidate = (c: Candidate, confirmed: boolean) => {
    const a = { ...candidateAction(c), confirmed };
    updateActions((l) => [...l, a]);
    setNotice(`Saved “${a.label}”. It's under Your screen buttons.`);
    setPhase({ step: "idle" });
  };

  const importFile = async (file: File) => {
    try {
      const list = sanitize(JSON.parse(await file.text()));
      updateActions((l) => [...l, ...list]);
      setNotice(`Imported ${list.length} button(s).`);
    } catch {
      setNotice("That file isn't a saved button list.");
    }
  };

  const mine = actions.filter((a) => a.source === bus.kind);
  const learning = phase.step === "baseline" || phase.step === "press";
  const secondsLeft = learning ? Math.max(0, Math.ceil((phase.until - Date.now()) / 1000)) : 0;

  return (
    <div className="cc">
      <section className="card cc-safety">
        <h2>Screen controls for climate and comfort (beta)</h2>
        <p>
          Keep the factory climate panel installed. On the 2009 Edge it is most likely the climate computer itself, so removing it would stop heat, A/C and defrost. Use its physical
          defrost button when the windshield fogs. These screen buttons are extra.
        </p>
        <ul className="cc-rules">
          <li>Only sends on the comfort network (MS-CAN). Never the engine, brakes, steering or airbag network.</li>
          <li>Only sends messages it saw while you pressed a real button, and only for climate, heated seats, interior lights or audio.</li>
          <li>Never sends diagnostic or programming messages, and nothing at all unless armed. Arming switches off after 2 minutes.</li>
        </ul>
      </section>

      <section className="card">
        <div className="row spread">
          <h3>Where to send</h3>
          <div className="row" role="radiogroup" aria-label="Where to send">
            <button className={source === "simulator" ? "on" : ""} role="radio" aria-checked={source === "simulator"} onClick={() => setSource("simulator")}>
              Simulator
            </button>
            <button className={source === "car" ? "on" : ""} role="radio" aria-checked={source === "car"} disabled={!carPossible} onClick={() => setSource("car")}>
              The car (MS-CAN)
            </button>
          </div>
        </div>
        {!carPossible && <p className="muted">To use the car, connect a Bluetooth OBDLink adapter (MX+, EX or CX) first. Basic ELM327 adapters can't reach the comfort network.</p>}
        {source === "car" && !carOk && (
          <label className="cc-check">
            <input type="checkbox" onChange={(e) => setCarOk(e.target.checked)} /> The car is parked, the key is on, and I understand this is experimental and untested on a real Edge.
            Live gauges pause while this is open.
          </label>
        )}
        {busError && <p className="cc-error">{busError}</p>}
        {busReady && <p className="muted">{source === "car" ? "Adapter confirmed on MS-CAN." : "Simulator: a fake comfort network with a fake climate panel. Its message ids are made up."}</p>}
      </section>

      {simBus && busReady && <SimPanel bus={simBus} />}

      <section className="card">
        <div className="row spread">
          <h3>Your screen buttons</h3>
          <label className="cc-arm">
            <input type="checkbox" checked={guard.armed} disabled={!busReady} onChange={(e) => (e.target.checked ? writer.arm() : writer.disarm())} />
            Arm screen controls {guard.armed && <span className="muted">({Math.floor(armLeft / 60)}:{String(armLeft % 60).padStart(2, "0")} left)</span>}
          </label>
        </div>
        {mine.length === 0 ? (
          <p className="muted">No buttons yet. Teach one below.</p>
        ) : (
          (Object.keys(COMFORT_CATEGORIES) as ComfortCategory[])
            .filter((cat) => mine.some((a) => a.category === cat))
            .map((cat) => (
              <div key={cat} className="cc-group">
                <span className="cc-label">{COMFORT_CATEGORIES[cat]}</span>
                <div className="cc-buttons">
                  {mine
                    .filter((a) => a.category === cat)
                    .map((a) => (
                      <span key={a.id} className="cc-action">
                        <button className="cc-big" disabled={!guard.armed || !busReady} onClick={() => press(a)} title={a.frames.map((f) => `${idHex(f.id)} ${dataHex(f.data)}`).join("\n")}>
                          {a.label}
                          {!a.confirmed && <small> (untested)</small>}
                        </button>
                        <button className="small" aria-label={`Delete ${a.label}`} onClick={() => updateActions((l) => l.filter((x) => x.id !== a.id))}>
                          <Icon name="close" size={18} />
                        </button>
                      </span>
                    ))}
                </div>
              </div>
            ))
        )}
        {notice && <p className="cc-notice" role="status">{notice}</p>}
        <div className="row">
          <button className="small" disabled={actions.length === 0} onClick={() => downloadText("edge-screen-buttons.json", JSON.stringify(actions, null, 2))}>
            Save buttons to a file
          </button>
          <label className="small cc-file">
            Load buttons from a file
            <input type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          </label>
        </div>
      </section>

      <section className="card">
        <h3>Teach a button (learn mode)</h3>
        <p className="muted">
          The app listens to the comfort network for 3 seconds while nobody touches anything, then for 5 seconds while you press one button on the real panel once. It lists the messages that
          showed up only during the press.
        </p>
        <div className="row">
          <select value={category} onChange={(e) => setCategory(e.target.value as ComfortCategory)} aria-label="Kind of button" disabled={learning}>
            {(Object.keys(COMFORT_CATEGORIES) as ComfortCategory[]).map((c) => (
              <option key={c} value={c}>
                {COMFORT_CATEGORIES[c]}
              </option>
            ))}
          </select>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Button name, e.g. Fan up" aria-label="Button name" disabled={learning} />
          <button onClick={startLearning} disabled={!busReady || learning}>
            Start learning
          </button>
        </div>

        {phase.step === "baseline" && <p className="cc-step">Hands off the panel… {secondsLeft}s</p>}
        {phase.step === "press" && (
          <p className="cc-step now">
            Now press “{label}” on the panel, once. {secondsLeft}s{simBus ? " (In the simulator, press it on the fake panel above.)" : ""}
          </p>
        )}
        {phase.step === "results" && (
          <div>
            {phase.candidates.length === 0 ? (
              <p className="cc-error">
                Nothing new showed up while the button was pressed. On the real car this may mean the panel doesn't send its buttons over the network at all, so it can't be copied this way.
                Try again once; if it's still empty, save the recording and share it.
              </p>
            ) : (
              <table className="cc-table">
                <thead>
                  <tr>
                    <th>Message</th>
                    <th>What changed</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {phase.candidates.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <code>{idHex(c.id)}</code>
                        <div className="muted">{c.kind === "new" ? "appeared only during the press (best bet)" : `status changed (bytes ${c.changedBytes.join(", ")})`}</div>
                      </td>
                      <td>
                        {c.frames.map((d, i) => (
                          <code key={i} className="cc-bytes">
                            {dataHex(d)}
                          </code>
                        ))}
                      </td>
                      <td className="cc-actions">
                        {c.blocked ? (
                          <span className="muted">Diagnostic address, can't be used</span>
                        ) : (
                          <>
                            <button className="small" disabled={!guard.armed} onClick={() => tryCandidate(c)}>
                              Try it
                            </button>
                            <button className="small" onClick={() => saveCandidate(c, tried === idHex(c.id))}>
                              {tried === idHex(c.id) ? "It worked, save" : "Save untested"}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!guard.armed && phase.candidates.length > 0 && <p className="muted">Arm screen controls above to try a message before saving it.</p>}
            <div className="row">
              <button className="small" onClick={() => downloadText(`edge-mscan-${label.replace(/\W+/g, "-").toLowerCase()}.log`, toCandump(capture.current), "text/plain")}>
                Save this recording
              </button>
              <span className="muted">Sharing recordings helps decode the Edge's climate messages.</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** The simulator's fake climate panel: its display, and its physical buttons. */
function SimPanel({ bus }: { bus: SimComfortBus }) {
  const c = bus.climate;
  return (
    <section className="card cc-sim">
      <div className="row spread">
        <h3>Fake climate panel (simulator)</h3>
        <span className="cc-badge">Simulated</span>
      </div>
      <div className="cc-display" aria-live="polite">
        <span className="cc-temp">{c.tempF}°F</span>
        <span className="cc-fan"><Icon name="fan" size={18} />Fan {c.fan === 0 ? "off" : c.fan}</span>
        <span>{SIM_MODES[c.mode]}</span>
        {c.ac && <span>A/C</span>}
        {c.recirc && <span>Recirc</span>}
        {c.defrost && <span>Defrost</span>}
        {c.rearDefrost && <span>Rear defrost</span>}
      </div>
      <p className="muted">These stand in for the physical buttons on the dash. Press one during learn mode.</p>
      <div className="cc-buttons">
        {(Object.keys(SIM_BUTTON_LABELS) as SimButton[]).map((b) => (
          <button key={b} className="small" onClick={() => bus.pressPanel(b)}>
            {SIM_BUTTON_LABELS[b]}
          </button>
        ))}
      </div>
    </section>
  );
}
