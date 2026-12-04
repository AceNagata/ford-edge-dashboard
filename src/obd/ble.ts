import type { Transport } from "./transport";

/**
 * Web Bluetooth (BLE) transport for ELM327-style OBD-II adapters.
 *
 * Works in Chrome/Edge on Android, Windows, macOS, Linux and ChromeOS, over
 * https or localhost. It does NOT work in Safari or any browser on iPhone/iPad
 * (Apple doesn't allow Web Bluetooth); the Bluefy browser app is a known
 * workaround on iOS but is untested here.
 *
 * Classic Bluetooth adapters (the ones that pair with a PIN like 1234 and
 * don't say "BLE" or "4.0") can't be reached from a browser at all.
 */

interface BleProfile {
  label: string;
  service: string;
  notify: string;
  write: string;
}

const uuid16 = (x: string) => `0000${x}-0000-1000-8000-00805f9b34fb`;

/**
 * GATT layouts used by common BLE OBD adapters. GUESS: these come from what
 * cheap clones and popular brands are known to use; your adapter may differ.
 * If none match, we fall back to any service that has a notify characteristic
 * and a write characteristic.
 */
export const KNOWN_PROFILES: BleProfile[] = [
  { label: "Generic FFF0 (many clones, Veepeak style)", service: uuid16("fff0"), notify: uuid16("fff1"), write: uuid16("fff2") },
  { label: "Generic FFE0 (HM-10 style clones)", service: uuid16("ffe0"), notify: uuid16("ffe1"), write: uuid16("ffe1") },
  { label: "18F0 (some newer clones, OBDLink CX style)", service: uuid16("18f0"), notify: uuid16("2af0"), write: uuid16("2af1") },
  {
    label: "Vgate iCar Pro BLE",
    service: "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
    notify: "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f",
    write: "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f",
  },
];

/** BLE packets are small on many adapters; 20 bytes is the safe minimum. */
const CHUNK_BYTES = 20;

export async function isWebBluetoothAvailable(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("bluetooth" in navigator) || !navigator.bluetooth) return false;
  try {
    return await navigator.bluetooth.getAvailability();
  } catch {
    return true; // some builds lack getAvailability but still work
  }
}

export class BleTransport implements Transport {
  name = "Bluetooth adapter";
  profileLabel: string | null = null;
  /** The picked Bluetooth device (kept so a reconnect skips the picker). */
  device: BluetoothDevice | null = null;
  private rx: BluetoothRemoteGATTCharacteristic | null = null;
  private tx: BluetoothRemoteGATTCharacteristic | null = null;
  private dataHandlers: ((s: string) => void)[] = [];
  private closeHandlers: (() => void)[] = [];
  private decoder = new TextDecoder();
  private encoder = new TextEncoder();

  /** Optionally reuse a device the user already picked (for reconnects). */
  constructor(device?: BluetoothDevice) {
    if (device) this.device = device;
  }

  onData(h: (s: string) => void) {
    this.dataHandlers.push(h);
  }

  onClose(h: () => void) {
    this.closeHandlers.push(h);
  }

  async open(): Promise<void> {
    if (!navigator.bluetooth) throw new Error("This browser can't use Bluetooth. Use Chrome on Android or a laptop.");
    if (!this.device) {
      // Must be called from a click/tap. Shows Chrome's device picker.
      this.device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: KNOWN_PROFILES.map((p) => p.service),
      });
    }
    const device = this.device;
    this.name = device.name || "Bluetooth adapter";
    device.addEventListener("gattserverdisconnected", this.handleDisconnect);

    const server = await device.gatt!.connect();
    const { rx, tx, label } = await findCharacteristics(server);
    this.rx = rx;
    this.tx = tx;
    this.profileLabel = label;
    rx.addEventListener("characteristicvaluechanged", this.handleNotify);
    await rx.startNotifications();
  }

  async close(): Promise<void> {
    const device = this.device;
    if (!device) return;
    device.removeEventListener("gattserverdisconnected", this.handleDisconnect);
    try {
      this.rx?.removeEventListener("characteristicvaluechanged", this.handleNotify);
      await this.rx?.stopNotifications();
    } catch {
      /* already gone */
    }
    if (device.gatt?.connected) device.gatt.disconnect();
    this.rx = this.tx = null;
  }

  async write(text: string): Promise<void> {
    const tx = this.tx;
    if (!tx) throw new Error("Not connected");
    const bytes = this.encoder.encode(text);
    for (let i = 0; i < bytes.length; i += CHUNK_BYTES) {
      const chunk = bytes.slice(i, i + CHUNK_BYTES);
      if (tx.properties.writeWithoutResponse) await tx.writeValueWithoutResponse(chunk);
      else await tx.writeValueWithResponse(chunk);
    }
  }

  private handleNotify = (ev: Event) => {
    const value = (ev.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value) return;
    const text = this.decoder.decode(new Uint8Array(value.buffer, value.byteOffset, value.byteLength), { stream: true });
    this.dataHandlers.forEach((h) => h(text));
  };

  private handleDisconnect = () => {
    this.rx = this.tx = null;
    this.closeHandlers.forEach((h) => h());
  };
}

async function findCharacteristics(server: BluetoothRemoteGATTServer) {
  for (const p of KNOWN_PROFILES) {
    try {
      const svc = await server.getPrimaryService(p.service);
      const rx = await svc.getCharacteristic(p.notify);
      const tx = p.write === p.notify ? rx : await svc.getCharacteristic(p.write);
      return { rx, tx, label: p.label };
    } catch {
      /* try the next layout */
    }
  }
  // Fallback: any accessible service with a notify + a write characteristic.
  const services = await server.getPrimaryServices().catch(() => [] as BluetoothRemoteGATTService[]);
  for (const svc of services) {
    const chars = await svc.getCharacteristics().catch(() => [] as BluetoothRemoteGATTCharacteristic[]);
    const rx = chars.find((c) => c.properties.notify || c.properties.indicate);
    const tx = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (rx && tx) return { rx, tx, label: `Auto-detected service ${svc.uuid}` };
  }
  throw new Error(
    "Connected to the device, but it doesn't look like an OBD adapter we know. Tell us its name and brand so we can add it.",
  );
}
