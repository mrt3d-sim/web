// The weekday-afternoon recording behind the hero clip (decision 159): viewer fixture `bhi-weekday-pm-1630.ndjson`
// (sha256 2ad12f17…), 16.28.00–17.08.00 simulated time. The clip plays its first seconds, before the outage.

export type Track = 1 | 2;
export type Departure = { train: string; track: Track; departs: string };
export type Incident = { from: string; to: string };

export const RECORDING = { from: '16:28:00', to: '17:08:00' } as const;

/** Arrival is assumed to be departure minus 7 min, as in the dashboard graph (`assumption`); the recording's doors-open times agree. */
export const DWELL_S = 7 * 60;

export const DEPARTURES: readonly Departure[] = [
  { train: 'TS-05', track: 2, departs: '16:29:30' },
  { train: 'TS-06', track: 1, departs: '16:35:30' },
  { train: 'TS-07', track: 2, departs: '16:41:00' },
  { train: 'TS-08', track: 1, departs: '16:46:10' },
  { train: 'TS-09', track: 2, departs: '16:51:10' },
  { train: 'TS-10', track: 1, departs: '16:56:10' },
  { train: 'TS-11', track: 2, departs: '17:01:10' },
  { train: 'TS-12', track: 1, departs: '17:06:10' },
];

/** Still at the platform when the recording ends, so it has no departure. */
export const LAST_ARRIVAL = { train: 'TS-13', track: 2, arrives: '17:04:10' } as const;

/** ESC-P2 (Escalator 2, platform) out of service. */
export const INCIDENT: Incident = { from: '16:30:00', to: '16:40:00' };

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
