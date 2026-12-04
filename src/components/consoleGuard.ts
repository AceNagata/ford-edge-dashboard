/**
 * The adapter console is for looking, not changing. It lets through adapter
 * settings (AT…), a few read-only OBDLink (ST…) queries and OBD/UDS *read*
 * requests. Anything that clears, writes, resets, unlocks or controls a module
 * is refused here; clearing codes has its own screen with a confirmation.
 */
const READ_SERVICES = new Set(["01", "02", "03", "05", "06", "07", "09", "0A", "19", "21", "22", "3E"]);
const ST_READ_ONLY = /^ST(I|DI|PR|SN|VR|MFR)$/;

export function consoleGuard(raw: string): { ok: true } | { ok: false; reason: string } {
  const cmd = raw.replace(/\s+/g, "").toUpperCase();
  if (!cmd) return { ok: false, reason: "Type a command first." };
  if (cmd.startsWith("AT")) return { ok: true };
  if (cmd.startsWith("ST")) {
    return ST_READ_ONLY.test(cmd)
      ? { ok: true }
      : { ok: false, reason: "Only read-only OBDLink commands (STI, STDI, STPR, STSN) are allowed here. Sending on the comfort network goes through the Climate screen's guarded controls." };
  }
  if (!/^[0-9A-F]+$/.test(cmd) || cmd.length % 2 !== 0) return { ok: false, reason: "That isn't an AT command or a hex request like 010C." };
  const service = cmd.slice(0, 2);
  if (service === "04" || service === "14") return { ok: false, reason: "Clearing codes is done on the Trouble codes screen, after a confirmation." };
  if (!READ_SERVICES.has(service)) return { ok: false, reason: `Request ${service} can change something in the car, so the console won't send it. It only sends read requests.` };
  return { ok: true };
}
