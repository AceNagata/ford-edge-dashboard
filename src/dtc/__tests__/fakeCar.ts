/** Minimal fake ECU, CAN/headers off/no spaces, matching the connection layer's settings. */
export function fakeCar(stored: string[], pending: string[] = []) {
  let codes = [...stored];
  let pend = [...pending];
  const enc = (c: string) => {
    const letter = 'PCBU'.indexOf(c[0]);
    const n = parseInt(c.slice(1), 16);
    return ((letter << 14) | n).toString(16).toUpperCase().padStart(4, '0');
  };
  const list = (mode: string, cs: string[]) => mode + cs.length.toString(16).padStart(2, '0').toUpperCase() + cs.map(enc).join('');
  const sent: string[] = [];
  const send = async (cmd: string) => {
    sent.push(cmd);
    switch (cmd) {
      case '03': return list('43', codes);
      case '07': return list('47', pend);
      case '0A': return 'NO DATA';
      case '04': codes = []; pend = []; return '44';
      case '020200': return codes.length ? `420200${enc(codes[0])}` : 'NO DATA';
      case '020C00': return codes.length ? '420C000FA0' : 'NO DATA';
      case '020500': return codes.length ? '4205007B' : 'NO DATA';
      default: return 'NO DATA';
    }
  };
  return { send, sent };
}

