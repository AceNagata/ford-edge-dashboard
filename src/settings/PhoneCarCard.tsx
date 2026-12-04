import { lazy, Suspense, useEffect, useState } from "react";
import "./customize.css";
import { useObd } from "../obd/ObdProvider";
import { useSettings } from "./SettingsProvider";
import { SpeedReadout } from "./SpeedReadout";
import { simulateBody, UNKNOWN_BODY, type BodyState } from "../headunit/body";

const CarScene = lazy(() => import("../headunit/CarScene").then((m) => ({ default: m.CarScene })));

/** The 3D car at the top of the phone/laptop layout, with the live speed. */
export function PhoneCarCard() {
  const { live, sim, snapshot } = useObd();
  const { settings: s, theme } = useSettings();
  // Only animate the simulated doors and tires while the fake car is "awake".
  const connected = snapshot.state === "connected" && !!snapshot.info?.carResponding;
  const [speed, setSpeed] = useState<number | undefined>(undefined);
  const [body, setBody] = useState<BodyState>(UNKNOWN_BODY);

  // Listen only: the Live data tab decides which PIDs are polled (speed is one of them).
  useEffect(() => {
    if (!live) {
      setSpeed(undefined);
      return;
    }
    return live.subscribe((x) => x.pid === "010D" && setSpeed(x.value));
  }, [live]);

  useEffect(() => {
    if (!sim || !connected) {
      setBody(UNKNOWN_BODY);
      return;
    }
    const start = Date.now();
    const id = setInterval(() => setBody(simulateBody((Date.now() - start) / 1000)), 100);
    return () => clearInterval(id);
  }, [sim, connected]);

  return (
    <section className="phone-car" aria-label="Your car">
      <Suspense fallback={null}>
        <CarScene speed={speed ?? 0} body={body} paint={s.paint} camera={s.camera} autoRotate={s.autoRotate} showRoad={s.showRoad} quality={s.quality} theme={theme} touchAction="pan-y" />
      </Suspense>
      <div className="phone-car-speed">
        <SpeedReadout kmh={speed} units={s.units} style={s.gauge} />
      </div>
      {sim && connected && <div className="phone-car-note">Doors, signals and tires are simulated</div>}
    </section>
  );
}
