import { describe, expect, it } from 'vitest';
import { fakeCar } from './fakeCar';
import { bytesToCode, decodeDtcResponse, DtcService, explain, CODES, ObdError } from '..';

describe('bytesToCode', () => {
  it('decodes all four letters', () => {
    expect(bytesToCode(0x01, 0x71)).toBe('P0171');
    expect(bytesToCode(0x03, 0x01)).toBe('P0301');
    expect(bytesToCode(0x41, 0x23)).toBe('C0123');
    expect(bytesToCode(0x91, 0x00)).toBe('B1100');
    expect(bytesToCode(0xc1, 0x00)).toBe('U0100');
    expect(bytesToCode(0x21, 0x35)).toBe('P2135');
  });
});

describe('decodeDtcResponse', () => {
  it('reads a CAN single frame, no spaces, headers off', () => {
    expect(decodeDtcResponse('430201710174', 'stored').map((d) => d.code)).toEqual(['P0171', 'P0174']);
  });
  it('reads a CAN single frame with spaces and prompt', () => {
    expect(decodeDtcResponse('SEARCHING...\r43 01 03 01\r\r>', 'stored').map((d) => d.code)).toEqual(['P0301']);
  });
  it('treats NO DATA and zero count as no codes', () => {
    expect(decodeDtcResponse('NO DATA', 'stored')).toEqual([]);
    expect(decodeDtcResponse('4300', 'stored')).toEqual([]);
    expect(decodeDtcResponse('47 00 00 00 00 00 00', 'pending')).toEqual([]);
  });
  it('reassembles ISO-TP multi-frame answers', () => {
    const raw = '00C\r0:43050171017403\r1:0104200430AAAA';
    expect(decodeDtcResponse(raw, 'stored').map((d) => d.code)).toEqual(['P0171', 'P0174', 'P0301', 'P0420', 'P0430']);
  });
  it('reads headers-on answers from two ECUs', () => {
    const raw = '7E8 04 43 01 03 01\r7E9 04 43 01 07 30';
    const codes = decodeDtcResponse(raw, 'stored');
    expect(codes).toEqual([
      { code: 'P0301', kind: 'stored', ecu: '7E8' },
      { code: 'P0730', kind: 'stored', ecu: '7E9' },
    ]);
  });
  it('keeps two ECUs apart with headers off (transmission 4300 + engine multi-frame)', () => {
    const raw = '4300\n008\n0:43030300030201\n1:71AAAAAAAAAAAA';
    expect(decodeDtcResponse(raw, 'stored').map((d) => d.code)).toEqual(['P0300', 'P0302', 'P0171']);
    expect(decodeDtcResponse('430201710174\n4300', 'stored').map((d) => d.code)).toEqual(['P0171', 'P0174']);
  });
  it('ignores an echoed command', () => {
    expect(decodeDtcResponse('07\r4701 0128', 'pending').map((d) => d.code)).toEqual(['P0128']);
  });
  it('throws on adapter errors', () => {
    expect(() => decodeDtcResponse('UNABLE TO CONNECT', 'stored')).toThrow(ObdError);
  });
  it('legacy (non-CAN) format without a count byte', () => {
    expect(decodeDtcResponse('43 01 71 03 01 00 00', 'stored', false).map((d) => d.code)).toEqual(['P0171', 'P0301']);
  });
});

describe('explain', () => {
  it('knows common Edge codes', () => {
    const info = explain('p0301');
    expect(info.code).toBe('P0301');
    expect(info.generic).toBeFalsy();
    expect(info.plain).toMatch(/Cylinder 1/);
    expect(info.edgeNote?.text).toMatch(/rear bank/);
  });
  it('falls back for unknown codes', () => {
    const info = explain('P1999');
    expect(info.generic).toBe(true);
    expect(info.plain).toMatch(/Ford-specific/);
  });
  it('every entry has causes and a severity', () => {
    for (const [code, entry] of Object.entries(CODES)) {
      expect(code).toMatch(/^[PCBU][0-3][0-9A-F]{3}$/);
      expect(entry.causes.length, code).toBeGreaterThan(0);
      expect(entry.plain.length, code).toBeGreaterThan(10);
    }
  });
});

describe('DtcService', () => {
  it('reads everything and clears', async () => {
    const car = fakeCar(['P0302', 'P0171'], ['P0128']);
    const svc = new DtcService(car.send);
    const report = await svc.readAll();
    expect(report.stored.map((d) => d.code)).toEqual(['P0302', 'P0171']);
    expect(report.pending.map((d) => d.code)).toEqual(['P0128']);
    expect(report.permanent).toEqual([]);
    expect(report.freezeFrame?.triggerCode).toBe('P0302');
    expect(report.freezeFrame?.values).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Engine speed', value: 1000, unit: 'rpm' }),
        expect.objectContaining({ name: 'Coolant temp', value: 181, unit: '°F' }),
      ]),
    );
    expect(await svc.clear()).toBe(true);
    const after = await svc.readAll();
    expect(after.stored).toEqual([]);
    expect(after.freezeFrame).toBeUndefined();
  });
  it('reports a refused clear', async () => {
    const svc = new DtcService(async () => '7F0422');
    expect(await svc.clear()).toBe(false);
  });
});
