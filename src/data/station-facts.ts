import { facts } from '../content/content';
import type { Lang } from '../i18n/lang';

const station = facts.find((s) => s.station_id === 'BHI');
if (!station) throw new Error('src/content/bundle.json has no facts for station BHI');

/**
 * Researched in platform/docs/research/bundaran-hi.md (Facts; Layout v2). The business page loads its values with the
 * station record but shows none of them, not even under "Lihat Detail" (checked 2026-12-19), so their notes say assumption.
 */
export const STATION = station;

const MONTHS: Record<Lang, readonly string[]> = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

export function formatAccessed(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[lang][m! - 1]} ${y}`;
}
