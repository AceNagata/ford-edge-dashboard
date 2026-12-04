import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FRIENDLY_ERRORS } from '../obd/connection';
import { detectElmError } from '../obd/parse';
import { CONFIDENCE_LABEL } from './codes';
import { explain } from './explain';
import { DtcService, type DtcReport } from './service';
import type { Dtc, DtcInfo, SendCommand, Severity } from './types';
import './TroubleCodes.css';

const SEVERITY_LABEL: Record<Severity, string> = {
  info: 'Info',
  low: 'Minor',
  medium: 'Check soon',
  high: 'Important',
  critical: 'Stop driving',
};
const SEVERITY_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

const KIND_LABEL: Record<Dtc['kind'], string> = {
  stored: 'Confirmed',
  pending: 'Pending',
  permanent: 'Permanent',
};
const KIND_HELP: Record<Dtc['kind'], string> = {
  stored: 'The car confirmed this fault and turned on the check engine light.',
  pending: 'Seen once. If it happens again on the next drive it becomes confirmed.',
  permanent: 'Stays until the car re-tests the system and it passes. Clearing does not remove it.',
};

interface Props {
  /** From the connection layer. Undefined while not connected. */
  sendCommand?: SendCommand;
  /** Read the codes as soon as a connection is available (once per connection). */
  autoRead?: boolean;
}

/** Turns adapter and decoder errors into the same plain wording the rest of the app uses. */
export function friendlyDtcError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const code = detectElmError(raw.replace(/^Adapter error:\s*/i, ''));
  if (code && code !== 'NO_DATA') return FRIENDLY_ERRORS[code];
  if (/timed? ?out|stopped answering/i.test(raw)) return FRIENDLY_ERRORS.TIMEOUT;
  if (/lost|disconnected/i.test(raw)) return 'Lost the connection to the adapter. Reconnect and try again.';
  return raw;
}

type Status = 'idle' | 'reading' | 'clearing' | 'error';

interface Row {
  dtc: Dtc;
  info: DtcInfo;
  kinds: Dtc['kind'][];
}

/** Merges the same code seen as stored + pending + permanent into one row, worst first. */
function toRows(report: DtcReport): Row[] {
  const rows = new Map<string, Row>();
  for (const dtc of [...report.stored, ...report.pending, ...report.permanent]) {
    const row = rows.get(dtc.code);
    if (row) {
      if (!row.kinds.includes(dtc.kind)) row.kinds.push(dtc.kind);
    } else {
      rows.set(dtc.code, { dtc, info: explain(dtc.code), kinds: [dtc.kind] });
    }
  }
  return [...rows.values()].sort(
    (a, b) => SEVERITY_RANK[a.info.severity] - SEVERITY_RANK[b.info.severity] || a.dtc.code.localeCompare(b.dtc.code),
  );
}

export function TroubleCodesScreen({ sendCommand, autoRead = false }: Props) {
  const service = useMemo(() => (sendCommand ? new DtcService(sendCommand) : undefined), [sendCommand]);
  const [report, setReport] = useState<DtcReport>();
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string>();

  const scan = useCallback(async () => {
    if (!service) return;
    setStatus('reading');
    setError(undefined);
    try {
      setReport(await service.readAll());
      setStatus('idle');
    } catch (e) {
      setError(friendlyDtcError(e));
      setStatus('error');
    }
  }, [service]);

  // Read once on arrival, so opening the screen answers "any codes?" without a tap.
  const autoReadFor = useRef<DtcService | undefined>(undefined);
  useEffect(() => {
    if (!autoRead || !service || autoReadFor.current === service) return;
    autoReadFor.current = service;
    void scan();
  }, [autoRead, service, scan]);

  const clear = useCallback(async () => {
    if (!service) return;
    setConfirming(false);
    setStatus('clearing');
    setError(undefined);
    try {
      const ok = await service.clear();
      setNotice(
        ok
          ? 'Codes cleared. If the problem is still there, the code will come back after a drive or two.'
          : 'The car refused to clear the codes. Turn the engine off, leave the key in ON, and try again.',
      );
      setReport(await service.readAll());
      setStatus('idle');
    } catch (e) {
      setError(friendlyDtcError(e));
      setStatus('error');
    }
  }, [service]);

  const rows = report ? toRows(report) : [];
  const busy = status === 'reading' || status === 'clearing';
  const worst = rows[0]?.info.severity;

  return (
    <section className="dtc" aria-labelledby="dtc-title">
      <header className="dtc-header">
        <div>
          <h2 id="dtc-title">Trouble codes</h2>
          <p className="dtc-sub">
            {report ? `Last read ${report.readAt.toLocaleTimeString()}` : 'Engine and transmission codes (check engine light)'}
          </p>
        </div>
        <div className="dtc-actions">
          <button type="button" className="dtc-btn dtc-btn-primary" onClick={scan} disabled={!service || busy}>
            {status === 'reading' ? 'Reading…' : report ? 'Read again' : 'Read codes'}
          </button>
          {report && (
            <button type="button" className="dtc-btn dtc-btn-danger" onClick={() => { setNotice(undefined); setConfirming(true); }} disabled={busy}>
              {status === 'clearing' ? 'Clearing…' : 'Clear codes'}
            </button>
          )}
        </div>
      </header>

      {!service && <p className="dtc-empty">Connect to the car and turn the key to ON to read codes. The simulator works too.</p>}
      {status === 'reading' && !report && <p className="dtc-empty dtc-loading" role="status">Asking the engine and transmission computers…</p>}
      {error && <p className="dtc-error" role="alert"><strong>Couldn't read the codes.</strong> {error}</p>}
      {notice && <p className="dtc-notice" role="status">{notice}</p>}

      {report && (
        <div className={`dtc-summary dtc-sev-${worst ?? 'ok'}`}>
          {rows.length === 0 ? (
            <><strong>No trouble codes.</strong> The engine and transmission computers have nothing stored.</>
          ) : (
            <>
              <strong>{rows.length} code{rows.length > 1 ? 's' : ''} found.</strong> Most serious:{' '}
              {rows[0].info.code}, {SEVERITY_LABEL[rows[0].info.severity].toLowerCase()}. Tap a code for causes and what to check.
            </>
          )}
        </div>
      )}

      <ul className="dtc-list">
        {rows.map((row) => <CodeCard key={row.dtc.code} row={row} />)}
      </ul>

      {report?.freezeFrame && (
        <details className="dtc-ff" open={rows.length > 0}>
          <summary>
            Freeze frame: what the engine was doing when {report.freezeFrame.triggerCode} was set
          </summary>
          <table>
            <tbody>
              {report.freezeFrame.values.map((v) => (
                <tr key={v.pid}>
                  <th scope="row">{v.name}</th>
                  <td>{v.value}{v.unit && ` ${v.unit}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      {report && (
        <p className="dtc-footnote">
          This reads the standard OBD-II codes from the engine and transmission. ABS, airbag and body codes live in other
          modules and need a Ford-capable scanner.
        </p>
      )}

      {confirming && (
        <div className="dtc-modal-backdrop" role="presentation" onClick={() => setConfirming(false)}>
          <div
            className="dtc-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dtc-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="dtc-confirm-title">Clear all trouble codes?</h3>
            <ul>
              <li>This turns off the check engine light but <strong>does not fix anything</strong>. If the problem is real, the code comes back.</li>
              <li>The freeze frame data is erased. Write down anything you need first.</li>
              <li>The car's emissions self-tests reset. It will <strong>fail a state emissions inspection</strong> until it has been driven for a few days.</li>
              <li>Turn the engine <strong>off</strong> and leave the key in <strong>ON</strong> before clearing.</li>
            </ul>
            <div className="dtc-modal-actions">
              <button type="button" className="dtc-btn" onClick={() => setConfirming(false)} autoFocus>Cancel</button>
              <button type="button" className="dtc-btn dtc-btn-danger" onClick={clear}>Yes, clear codes</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function CodeCard({ row }: { row: Row }) {
  const { info, kinds, dtc } = row;
  return (
    <li className={`dtc-card dtc-sev-${info.severity}`}>
      <div className="dtc-card-top">
        <span className="dtc-code">{info.code}</span>
        <span className="dtc-pill">{SEVERITY_LABEL[info.severity]}</span>
        {kinds.map((k) => (
          <span key={k} className="dtc-kind" title={KIND_HELP[k]}>{KIND_LABEL[k]}</span>
        ))}
        {dtc.ecu && <span className="dtc-kind" title="Which computer reported it">{dtc.ecu === '7E8' ? 'Engine' : dtc.ecu === '7E9' ? 'Transmission' : dtc.ecu}</span>}
      </div>
      <h3 className="dtc-title">{info.title}</h3>
      <p>{info.plain}</p>
      <p className="dtc-driving"><strong>Can I drive it?</strong> {info.driving}</p>
      {kinds.length === 1 && kinds[0] === 'pending' && <p className="dtc-hint">{KIND_HELP.pending}</p>}

      {(info.causes.length > 0 || info.checks || info.edgeNote) && (
        <details>
          <summary>Likely causes and what to check</summary>
          {info.causes.length > 0 && (
            <ol className="dtc-causes">
              {info.causes.map((c) => (
                <li key={c.text}>
                  {c.text} <span className={`dtc-conf dtc-conf-${c.confidence}`}>{CONFIDENCE_LABEL[c.confidence]}</span>
                </li>
              ))}
            </ol>
          )}
          {info.edgeNote && (
            <p className="dtc-edge">
              <strong>On your 2009 Edge:</strong> {info.edgeNote.text}{' '}
              <span className={`dtc-conf dtc-conf-${info.edgeNote.confidence}`}>{CONFIDENCE_LABEL[info.edgeNote.confidence]}</span>
            </p>
          )}
          {info.checks && (
            <>
              <h4>Try first</h4>
              <ul>{info.checks.map((c) => <li key={c}>{c}</li>)}</ul>
            </>
          )}
        </details>
      )}
    </li>
  );
}
