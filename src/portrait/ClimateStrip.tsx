import { useState } from "react";
import { useObd } from "../obd/ObdProvider";
import { useSettings } from "../settings/SettingsProvider";
import { loadActions } from "../comfort/store";
import { Icon } from "../components/Icon";
import { SEAT_WORDS, SLOT_LABELS, linkedAction, loadClimate, passengerTemp, press, saveClimate, showTemp, type ClimateSlot, type ClimateState, type SeatHeat } from "./climate";

/**
 * Climate controls that stay at the bottom of every portrait screen.
 *
 * Without the car (simulator or nothing connected) it's a preview: buttons
 * change what the strip shows and nothing is sent. With the car connected the
 * strip doesn't send either: screen-to-car control is still unproven, so it
 * points to the Climate screen, where learned buttons are armed and sent.
 */
export function ClimateStrip({ onOpenClimate }: { onOpenClimate: () => void }) {
  const { snapshot, sim } = useObd();
  const { settings } = useSettings();
  const units = settings.units;
  const onCar = snapshot.state === "connected" && !sim;
  const [s, setS] = useState<ClimateState>(loadClimate);
  const [note, setNote] = useState<string | null>(null);

  const tap = (slot: ClimateSlot) => {
    if (onCar) {
      const linked = linkedAction(loadActions(), slot, "car");
      setNote(
        linked
          ? `“${SLOT_LABELS[slot]}” is learned. Open Climate and arm the screen controls to send it.`
          : `“${SLOT_LABELS[slot]}” isn't linked to the car yet. Teach it on the Climate screen with that name.`,
      );
      return;
    }
    const next = press(s, slot, units);
    setS(next);
    saveClimate(next);
  };

  const pTemp = passengerTemp(s);
  return (
    <section className="pc" aria-label="Climate">
      <Side
        title="Driver"
        temp={showTemp(s.driverC, units)}
        seat={s.driverSeat}
        onCooler={() => tap("driver-cooler")}
        onWarmer={() => tap("driver-warmer")}
        onSeat={() => tap("driver-seat")}
      />
      <div className="pc-mid">
        <Toggle on={s.auto} label="AUTO" onClick={() => tap("auto")} />
        <Toggle on={s.dual} label="DUAL" onClick={() => tap("dual")} />
        <Toggle on={s.ac} label="A/C" onClick={() => tap("ac")} />
        <button className={s.recirc ? "pc-key on" : "pc-key"} aria-pressed={s.recirc} aria-label="Recirculate" onClick={() => tap("recirc")}>
          <Icon name="recirc" />
        </button>
        <div className="pc-fan">
          <button className="pc-icon-btn" aria-label="Fan down" onClick={() => tap("fan-down")}>
            <Icon name="minus" />
          </button>
          <span className="pc-fan-val">
            <Icon name="fan" size={20} />
            {s.auto ? "Auto" : s.fan}
          </span>
          <button className="pc-icon-btn" aria-label="Fan up" onClick={() => tap("fan-up")}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
      <Side
        title={s.dual ? "Passenger" : "Passenger (same)"}
        dim={!s.dual}
        right
        temp={showTemp(pTemp, units)}
        seat={s.passengerSeat}
        onCooler={() => tap("passenger-cooler")}
        onWarmer={() => tap("passenger-warmer")}
        onSeat={() => tap("passenger-seat")}
      />
      <p className="pc-note">
        {note ?? (onCar ? "Climate buttons here need learning first." : "Preview: not sent to the car.")}{" "}
        <button className="pc-link" onClick={onOpenClimate}>
          Climate setup
        </button>
      </p>
    </section>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button className={on ? "pc-key on" : "pc-key"} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );
}

function Side(props: { title: string; temp: string; seat: SeatHeat; dim?: boolean; right?: boolean; onCooler: () => void; onWarmer: () => void; onSeat: () => void }) {
  const { title, temp, seat, dim, right } = props;
  const who = title.startsWith("Driver") ? "Driver" : "Passenger";
  return (
    <div className={`pc-side${dim ? " dim" : ""}${right ? " right" : ""}`}>
      <span className="pc-title">{title}</span>
      <div className="pc-temp-row">
        <button className="pc-temp-btn cool" aria-label={`${who} cooler`} onClick={props.onCooler}>
          <Icon name="minus" />
        </button>
        <span className="pc-temp" aria-label={`${who} set to ${temp}`}>
          {temp}
        </span>
        <button className="pc-temp-btn warm" aria-label={`${who} warmer`} onClick={props.onWarmer}>
          <Icon name="plus" />
        </button>
      </div>
      <button className={seat ? "pc-seat on" : "pc-seat"} onClick={props.onSeat} aria-label={`${who} heated seat: ${SEAT_WORDS[seat]}`}>
        <Icon name="seat" />
        <span>{SEAT_WORDS[seat]}</span>
        <span className="pc-dots" aria-hidden>
          <span className={seat === 1 || seat === 2 ? "on" : ""} />
          <span className={seat === 1 ? "on" : ""} />
        </span>
      </button>
    </div>
  );
}
