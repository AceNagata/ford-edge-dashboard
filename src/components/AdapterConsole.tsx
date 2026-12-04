import { useState, type FormEvent } from "react";
import { useObd } from "../obd/ObdProvider";

/** Raw traffic with the adapter, plus a box to send any command. For troubleshooting. */
export function AdapterConsole() {
  const { log, connection, snapshot } = useObd();
  const [cmd, setCmd] = useState("");
  const connected = snapshot.state === "connected";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cmd.trim() || !connection) return;
    void connection.sendCommand(cmd.trim()).catch(() => {});
    setCmd("");
  };

  return (
    <section className="card">
      <h2>Adapter console</h2>
      <p className="muted">Everything sent to and received from the adapter. Live data polling shows up here too.</p>
      <form className="row" onSubmit={submit}>
        <input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="e.g. ATRV or 010C" disabled={!connected} aria-label="Command" />
        <button type="submit" disabled={!connected}>
          Send
        </button>
      </form>
      <pre className="log">
        {log
          .slice(-120)
          .map((e) => `${new Date(e.t).toLocaleTimeString()} ${e.dir === "tx" ? ">" : e.dir === "rx" ? "<" : "·"} ${e.text.replace(/\n/g, " | ")}`)
          .join("\n") || "Nothing yet."}
      </pre>
    </section>
  );
}
