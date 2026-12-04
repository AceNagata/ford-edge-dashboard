import { describe, expect, it } from 'vitest';
import manual, { cite, citeUrl, nextService, type SourceRef } from '../src/manual';

const docs = manual.sources.documents as Record<string, { pages: number }>;

function collectRefs(value: unknown, out: SourceRef[] = []): SourceRef[] {
  if (Array.isArray(value)) value.forEach((v) => collectRefs(v, out));
  else if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.doc === 'string' && typeof obj.page === 'number') out.push(obj as unknown as SourceRef);
    Object.values(obj).forEach((v) => collectRefs(v, out));
  }
  return out;
}

describe('2009 Edge manual data', () => {
  it('cites only known documents and real pages', () => {
    const refs = collectRefs(manual);
    expect(refs.length).toBeGreaterThan(100);
    for (const ref of refs) {
      expect(docs[ref.doc], ref.doc).toBeDefined();
      expect(ref.page).toBeGreaterThan(0);
      expect(ref.page).toBeLessThanOrEqual(docs[ref.doc].pages);
    }
  });

  it('gives every warning light and procedure a source', () => {
    for (const item of [...manual.warningLights, ...manual.procedures]) {
      expect(item.sources.length, item.id).toBeGreaterThan(0);
    }
  });

  it('builds citations', () => {
    expect(cite({ doc: 'owner-guide', page: 12 })).toBe("2009 Edge Owner's Guide, 3rd Printing (USA), p.12");
    expect(citeUrl({ doc: 'owner-guide', page: 12 })).toMatch(/09edgog3e\.pdf#page=12$/);
  });

  it('finds the next service', () => {
    expect(nextService(100)?.miles).toBe(7500);
    expect(nextService(88000)?.items).toContain('Replace spark plugs');
  });

  it('has key specs', () => {
    expect(manual.engineSpecs.firing_order).toBe('1-4-2-5-3-6');
    const oil = manual.fluids.find((f) => f.item === 'Engine oil');
    expect(oil?.capacity?.metric_l).toBe(5.2);
    const datalink = manual.fuses.passenger_panel.fuses.find((f) => f.n === 20);
    expect(datalink?.circuits).toMatch(/Datalink/);
  });
});
