// Reference data extracted from the official 2009 Ford Edge manuals.
// Every fact carries `sources` pointing at a document id from sources.json and a PDF page.
// See docs/manual/README.md for how this was built and what is supplementary.

import sources from './data/sources.json';
import warningLights from './data/warning-lights.json';
import messageCenter from './data/message-center.json';
import fluidsAndParts from './data/fluids-and-parts.json';
import engineSpecs from './data/engine-specs.json';
import fuses from './data/fuses.json';
import maintenance from './data/maintenance.json';
import procedures from './data/procedures.json';
import supplementary from './data/supplementary.json';

export type ManualDocId =
  | 'owner-guide'
  | 'owner-guide-fr'
  | 'quick-reference'
  | 'maintenance-guide'
  | 'warranty-guide'
  | 'navigation-supplement';

export interface SourceRef {
  doc: ManualDocId | string;
  page: number;
}

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface WarningLight {
  id: string;
  name: string;
  color: 'red' | 'amber' | 'green' | 'blue' | string;
  severity: Severity | string;
  meaning: string;
  action: string;
  bulb_check?: string;
  obd?: string;
  sources: SourceRef[];
}

export interface Procedure {
  id: string;
  title: string;
  text: string;
  obd?: string;
  sources: SourceRef[];
}

export interface MaintenanceInterval {
  miles: number;
  km: number;
  items: string[];
}

export const manual = {
  sources,
  warningLights: warningLights.lights as WarningLight[],
  chimes: warningLights.chimes,
  gauges: warningLights.gauges,
  messageCenter,
  fluids: fluidsAndParts.fluids,
  parts: fluidsAndParts.parts,
  engineSpecs,
  fuses,
  maintenance,
  maintenanceIntervals: maintenance.intervals as MaintenanceInterval[],
  procedures: procedures.procedures as Procedure[],
  supplementary,
};

/** Human-readable citation, e.g. "2009 Edge Owner's Guide, 3rd Printing (USA), p.12". */
export function cite(ref: SourceRef): string {
  const doc = (sources.documents as Record<string, { title: string }>)[ref.doc];
  return `${doc ? doc.title : ref.doc}, p.${ref.page}`;
}

/** Link straight to the cited page of the Ford PDF. */
export function citeUrl(ref: SourceRef): string | undefined {
  const doc = (sources.documents as Record<string, { url: string }>)[ref.doc];
  return doc ? `${doc.url}#page=${ref.page}` : undefined;
}

/** Next scheduled service at or after the given odometer reading (miles). */
export function nextService(odometerMiles: number): MaintenanceInterval | undefined {
  return manual.maintenanceIntervals.find((s) => s.miles >= odometerMiles);
}

export default manual;
