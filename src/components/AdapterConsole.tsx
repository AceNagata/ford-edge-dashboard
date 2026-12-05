import { useState, type FormEvent } from "react";
import { useObd } from "../obd/ObdProvider";
import { consoleGuard } from "./consoleGuard";

/** Handy read-only requests for troubleshooting the adapter and the car. */
const QUICK: { cmd: string; what: string }[] = [
  { cmd: "ATRV", what: "Battery voltage at the port" },
  { cmd: "ATI", what: "Adapter chip and version" },
  { cmd: "ATDP", what: "Protocol in use" },
  { cmd: "0100", what: "Does the engine computer answer?" },
  { cmd: "0101", what: "Check engine light and code count" },
  { cmd: "03", what: "Stored trouble codes" },
  { cmd: "0902", what: "VIN" },
];

/** Raw traffic with the adapter, plus a box to send read-only commands. For troubleshooting. */
export function AdapterConsole() {
  const { log, connection, snapshot } = useObd();
  const [cmd, setCmd] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const connected = snapshot.state === "connected";

  const send = (text: string) => {
    const verdict = consoleGuard(text);
    if (!verdict.ok) {
      setRefusal(verdict.reason);
      return;
    }
    setRefusal(null);
    if (connection) void connection.sendCommand(text.trim()).catch(() => {});
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cmd.trim() || !connection) return;
    send(cmd);
    setCmd("");
  };

  const lines = log
    .slice(-150)
    .map((e) => `${new Date(e.t).toLocaleTimeString()} ${e.dir === "tx" ? ">" : e.dir === "rx" ? "<" : "·"} ${e.text.replace(/\n/g, " | ")}`)
    .join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <section className="card">
      <div className="row spread">
        <h2>Adapter console</h2>
        <button className="small" onClick={copy} disabled={!lines}>
          {copied ? "Copied" : "Copy log"}
        </button>
      </div>
      <p className="muted">
        Everything sent to and received from the adapter, newest at the bottom. Live data polling shows up here too. The console only sends read requests; it
        won't clear, write or reset anything.
      </p>
      <form className="row console-form" onSubmit={submit}>
        <input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="e.g. ATRV or 010C" disabled={!connected} aria-label="Command" autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        <button type="submit" className="primary" disabled={!connected || !cmd.trim()}>
          Send
        </button>
      </form>
      {refusal && <p className="note error" role="alert">{refusal}</p>}
      <div className="quick" role="group" aria-label="Quick commands">
        {QUICK.map((q) => (
          <button key={q.cmd} type="button" title={q.what} aria-label={`${q.cmd}: ${q.what}`} disabled={!connected} onClick={() => send(q.cmd)}>
            {q.cmd}
          </button>
        ))}
      </div>
      {!connected && <p className="note">Connect first to send commands.</p>}
      <pre className="log" aria-label="Adapter log" tabIndex={0}>{lines || "Nothing yet. Connect to see the conversation with the adapter."}</pre>
    </section>
  );
}
