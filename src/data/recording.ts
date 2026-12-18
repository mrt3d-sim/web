// The weekday-morning recording the 3D view and the dashboard replay (platform fixture PLAT-06,
// `contracts/fixtures/bhi-weekday-am-peak.ndjson`, simulator c5a92ac): 06.55.00–07.50.00 simulated time.

export type Track = 1 | 2;
export type Departure = { train: string; track: Track; departs: string };
export type Marker = { at: string; kind: 'incident' | 'crowded'; track?: Track };

export const RECORDING = { from: '06:55:00', to: '07:50:00' } as const;

/** Arrival is assumed to be departure minus 7 min, as in the dashboard graph (`assumption`). */
export const DWELL_S = 7 * 60;

export const DEPARTURES: readonly Departure[] = [
  { train: 'TS-11', track: 2, departs: '07:01:10' },
  { train: 'TS-12', track: 1, departs: '07:08:10' },
  { train: 'TS-13', track: 2, departs: '07:14:10' },
  { train: 'TS-14', track: 1, departs: '07:19:10' },
  { train: 'TS-15', track: 2, departs: '07:24:10' },
  { train: 'TS-16', track: 1, departs: '07:29:10' },
  { train: 'TS-01', track: 2, departs: '07:34:10' },
  { train: 'TS-02', track: 1, departs: '07:39:10' },
  { train: 'TS-03', track: 2, departs: '07:44:10' },
  { train: 'TS-04', track: 1, departs: '07:49:10' },
];

/** ESC-P2 out of service 07.05–07.12; platform track 2 crowded at 07.38.07. */
export const MARKERS: readonly Marker[] = [
  { at: '07:05:00', kind: 'incident' },
  { at: '07:38:07', kind: 'crowded', track: 2 },
];

export const seconds = (hms: string): number => {
  const [h, m, s] = hms.split(':').map(Number) as [number, number, number];
  return h * 3600 + m * 60 + s;
};

/** Position in the recording window, 0–100 %, clamped. */
export const percent = (s: number): number => {
  const a = seconds(RECORDING.from);
  const b = seconds(RECORDING.to);
  return Math.min(100, Math.max(0, ((s - a) / (b - a)) * 100));
};

/** Headways between consecutive departures (both tracks), in seconds, keyed by the later train. */
export const headways = (deps: readonly Departure[]): { train: string; at: number; s: number }[] =>
  deps.slice(1).map((d, i) => ({ train: d.train, at: seconds(d.departs), s: seconds(d.departs) - seconds(deps[i]!.departs) }));

/** `7′20″`, the chart form of a duration (DESIGN "Copy"). */
export const chartDuration = (s: number): string => `${Math.floor(s / 60)}′${String(s % 60).padStart(2, '0')}″`;
