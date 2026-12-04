import { describe, expect, it } from 'vitest';
import { ObdConnection } from '../../obd/connection';
import { SimulatedElm327 } from '../../sim/elm-sim';
import type { ScenarioId } from '../../sim/scenarios';
import { DtcService } from '../service';

async function connect(scenario: ScenarioId) {
  const sim = new SimulatedElm327({ scenario, latencyMs: 0 });
  const conn = new ObdConnection(sim);
  await conn.connect();
  return new DtcService(conn.sendCommand);
}

const codes = (list: { code: string }[]) => list.map((d) => d.code);

describe('DtcService against the simulated Edge', () => {
  it('healthy car has no codes', async () => {
    const r = await (await connect('healthy')).readAll();
    expect(r.stored).toEqual([]);
    expect(r.pending).toEqual([]);
    expect(r.freezeFrame).toBeUndefined();
  });

  it('lean scenario', async () => {
    const r = await (await connect('lean')).readAll();
    expect(codes(r.stored)).toEqual(['P0171', 'P0174']);
    expect(r.freezeFrame?.triggerCode).toBe('P0171');
    expect(r.freezeFrame!.values.length).toBeGreaterThan(3);
  });

  it('misfire scenario, read then clear', async () => {
    const svc = await connect('misfire');
    const r = await svc.readAll();
    expect(codes(r.stored)).toEqual(['P0300', 'P0302']);
    expect(codes(r.pending)).toEqual(['P0302']);
    expect(await svc.clear()).toBe(true);
    const after = await svc.readAll();
    expect(after.stored).toEqual([]);
    expect(after.freezeFrame).toBeUndefined();
  });

  it('ignition off gives an error, not an empty list', async () => {
    await expect((await connect('ignitionOff')).readStored()).rejects.toThrow();
  });

  it('cat scenario', async () => {
    const r = await (await connect('cat')).readAll();
    expect(codes(r.stored)).toEqual(['P0420']);
  });

  it('evap scenario has only a pending code', async () => {
    const r = await (await connect('evap')).readAll();
    expect(r.stored).toEqual([]);
    expect(codes(r.pending)).toEqual(['P0456']);
  });
});
