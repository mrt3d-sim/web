import type { MessageKey } from '../i18n/catalog';
import type { Lang } from '../i18n/lang';

export type StationFact = {
  id: string;
  labelKey: MessageKey;
  value: { id: string; en: string } | number | string;
  source: string;
  accessed: string;
  note?: 'owner-capture';
};

const SOURCE = 'https://www.jakartamrt.co.id/layanan-pelanggan/stasiun/bundaran-hi-bank-jakarta';
const ACCESSED = '2026-11-19';

const fact = (id: string, labelKey: MessageKey, value: StationFact['value']): StationFact => ({
  id,
  labelKey,
  value,
  source: SOURCE,
  accessed: ACCESSED,
  note: 'owner-capture',
});

export const STATION_FACTS: readonly StationFact[] = [
  fact('name', 'facts.name', 'Bundaran HI Bank Jakarta'),
  fact('dimensions', 'facts.dimensions', '300 m × 33.8 m'),
  fact('escalators', 'facts.escalators', {
    id: '4 di concourse, 4 di peron',
    en: '4 at concourse level, 4 at platform level',
  }),
  fact('stairs', 'facts.stairs', {
    id: '2 di concourse, 5 di peron',
    en: '2 at concourse level, 5 at platform level',
  }),
  fact('lifts', 'facts.lifts', 1),
  fact('toilets', 'facts.toilets', 5),
  fact('nursing-room', 'facts.nursingRoom', { id: 'Ada', en: 'Yes' }),
  fact('first-last', 'facts.firstLast', {
    id: '05:06:30 / 23:31:30 menuju Lebak Bulus',
    en: '05:06:30 / 23:31:30 toward Lebak Bulus',
  }),
  fact('departures', 'facts.departures', {
    id: '142 pada hari kerja, 109 pada akhir pekan/libur',
    en: '142 on weekdays, 109 on weekends/holidays',
  }),
  fact('peak-headway', 'facts.peakHeadway', {
    id: '5 menit, 07:15–09:30 hari kerja (dihitung dari daftar keberangkatan)',
    en: '5 min, 07:15–09:30 on weekdays (computed from the departure list)',
  }),
  fact('exits', 'facts.exits', { id: '6 pintu keluar, A–F', en: '6 exits, A–F' }),
];

const MONTHS: Record<Lang, readonly string[]> = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export function formatAccessed(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[lang][m! - 1]} ${y}`;
}
