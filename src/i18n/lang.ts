export type Lang = 'id' | 'en';

export const LANGS: readonly Lang[] = ['id', 'en'];

export function readLang(storage: Pick<Storage, 'getItem'> | null): Lang {
  try {
    const value = storage?.getItem('lang');
    return value === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}
