import { describe, expect, it } from 'vitest';
import { chartDuration, DEPARTURES, headways, INCIDENT, LAST_ARRIVAL, percent, RECORDING, seconds } from '../src/data/recording';

describe('recording graph data', () => {
  it('places times in the window, clamped', () => {
    expect(percent(seconds(RECORDING.from))).toBe(0);
    expect(percent(seconds(RECORDING.to))).toBe(100);
    expect(percent(seconds('06:00:00'))).toBe(0);
    expect(percent(seconds('16:48:00'))).toBe(50);
  });

  it('keeps departures in time order inside the recording, alternating tracks', () => {
    const times = DEPARTURES.map((d) => seconds(d.departs));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    for (const t of [...times, seconds(INCIDENT.from), seconds(INCIDENT.to), seconds(LAST_ARRIVAL.arrives)]) expect(percent(t)).toBeGreaterThan(0);
    DEPARTURES.slice(1).forEach((d, i) => expect(d.track).not.toBe(DEPARTURES[i]!.track));
  });

  it('computes headways in the chart form', () => {
    expect(headways(DEPARTURES).map((h) => chartDuration(h.s))).toEqual([
      '6′00″', '5′30″', '5′10″', '5′00″', '5′00″', '5′00″', '5′00″',
    ]);
    expect(chartDuration(440)).toBe('7′20″');
  });
});
