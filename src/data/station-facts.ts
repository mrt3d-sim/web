import type { MessageKey } from '../i18n/catalog';
import type { Lang } from '../i18n/lang';

export type FactSource = { labelKey: MessageKey; url: string; accessed: string };

/** Public sources recorded in platform/docs/research/bundaran-hi.md (Facts; Layout v2). The business page loads its values with the station record but shows none of them, not even under "Lihat Detail" (checked 2026-12-19), so their notes say assumption. */
export const SOURCES = {
  station: {
    labelKey: 'facts.source.station',
    url: 'https://www.jakartamrt.co.id/layanan-pelanggan/stasiun/bundaran-hi-bank-jakarta',
    accessed: '2026-12-17',
  },
  business: {
    labelKey: 'facts.source.business',
    url: 'https://bisnis.jakartamrt.co.id/location/details/12',
    accessed: '2026-12-17',
  },
} as const satisfies Record<string, FactSource>;

export type StationFact = {
  id: string;
  labelKey: MessageKey;
  value: { id: string; en: string } | string;
  source: keyof typeof SOURCES;
  /** What in the value is ours and not the source's: an assumption or a calculation. */
  noteKey?: MessageKey;
};

export type FactGroup = { id: string; titleKey: MessageKey; facts: readonly StationFact[] };

export const FACT_GROUPS: readonly FactGroup[] = [
  {
    id: 'structure',
    titleKey: 'facts.group.structure',
    facts: [
      { id: 'name', labelKey: 'facts.name', value: 'Bundaran HI', source: 'station' },
      {
        id: 'dimensions',
        labelKey: 'facts.dimensions',
        value: {
          id: '400 m × 20 m, tanpa lorong ke pintu masuk',
          en: '400 m × 20 m, without the passages to the entrances',
        },
        source: 'business',
        noteKey: 'facts.note.size',
      },
      {
        id: 'concourse-depth',
        labelKey: 'facts.concourseDepth',
        value: { id: 'Sekitar 10 m di bawah jalan', en: 'About 10 m below street level' },
        source: 'business',
        noteKey: 'facts.note.floor',
      },
      {
        id: 'platform-depth',
        labelKey: 'facts.platformDepth',
        value: { id: 'Sekitar 18 m di bawah jalan', en: 'About 18 m below street level' },
        source: 'business',
        noteKey: 'facts.note.floor',
      },
    ],
  },
  {
    id: 'access',
    titleKey: 'facts.group.access',
    facts: [
      { id: 'entrances', labelKey: 'facts.entrances', value: '6 (A–F)', source: 'station' },
      {
        id: 'street-concourse',
        labelKey: 'facts.streetConcourse',
        value: { id: '4 tangga, 4 eskalator, 2 lift', en: '4 stairs, 4 escalators, 2 lifts' },
        source: 'business',
        noteKey: 'facts.note.escalators',
      },
      {
        id: 'concourse-platform',
        labelKey: 'facts.concoursePlatform',
        value: { id: '3 tangga, 2 eskalator, 1 lift', en: '3 stairs, 2 escalators, 1 lift' },
        source: 'business',
        noteKey: 'facts.note.record',
      },
    ],
  },
  {
    id: 'amenities',
    titleKey: 'facts.group.amenities',
    facts: [
      { id: 'nursing-room', labelKey: 'facts.nursingRoom', value: { id: 'Ada', en: 'Yes' }, source: 'station' },
    ],
  },
  {
    id: 'timetable',
    titleKey: 'facts.group.timetable',
    facts: [
      {
        id: 'first-last',
        labelKey: 'facts.firstLast',
        value: { id: '05.06 dan 23.31', en: '05:06 and 23:31' },
        source: 'station',
      },
      {
        id: 'departures',
        labelKey: 'facts.departures',
        value: {
          id: '142 pada hari kerja, 109 pada akhir pekan/libur',
          en: '142 on weekdays, 109 on weekends/holidays',
        },
        source: 'station',
        noteKey: 'facts.note.computed',
      },
      {
        id: 'peak-headway',
        labelKey: 'facts.peakHeadway',
        value: { id: 'Sekitar 5 menit, pukul 07.15–09.30 pada hari kerja', en: 'About 5 min, 07:15–09:30 on weekdays' },
        source: 'station',
        noteKey: 'facts.note.computed',
      },
    ],
  },
];

const MONTHS: Record<Lang, readonly string[]> = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export function formatAccessed(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[lang][m! - 1]} ${y}`;
}
