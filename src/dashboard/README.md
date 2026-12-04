# Live dashboard (`src/dashboard/`)

Gauges, 60-second rolling charts and plain-English health checks for live OBD-II data.

- `Dashboard.tsx` — the page. Render `<Dashboard source={liveDataSource} />`.
- `types.ts` — the `LiveDataSource` contract shared with the connection layer (`src/obd`, `src/sim`).
- `pids.ts` — labels, ranges and help text per PID (decoding lives in `src/obd/pids.ts`).
- `health.ts` — rules of thumb: overheating, charging voltage, fuel trims (both banks vs one bank), lazy upstream O2, worn catalyst.
- `demoSource.ts` — temporary fake data until the shared simulator lands. Try `?fault=lean`, `cat`, `charging` or `overheat`.

Anything marked **guess** in the UI is an assumption about the 2009 Edge (3.5L V6) still to be confirmed on the real car:
idle RPM range, coolant warm band, MAF at idle, narrowband vs wideband upstream O2 sensors, O2 sensor PID layout (0118/0119 for bank 2), and whether fuel level is reported.

Note: an ELM327 adapter answers roughly 10–25 requests per second in total, so with ~18 PIDs each one updates about once a second.
O2 sensor switching looks slower than it really is; a future "focus" mode that polls only the O2 PIDs would show it properly.
