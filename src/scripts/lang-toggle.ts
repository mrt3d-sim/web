import { readLang, type Lang } from '../i18n/lang';

const ORDER: readonly Lang[] = ['id', 'en'];

function applyLang(lang: Lang): void {
  document.documentElement.lang = lang;
  const title = document.documentElement.dataset[lang === 'id' ? 'titleId' : 'titleEn'];
  if (title) document.title = title;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    const value = el.getAttribute(`data-i18n-${lang}`);
    const attr = el.getAttribute('data-i18n-attr');
    if (value !== null && attr) el.setAttribute(attr, value);
  }
  for (const btn of document.querySelectorAll<HTMLElement>('[data-lang-option]')) {
    const selected = btn.dataset.langOption === lang;
    btn.setAttribute('aria-checked', String(selected));
    btn.tabIndex = selected ? 0 : -1;
  }
}

function select(lang: Lang, focus = false): void {
  try {
    localStorage.setItem('lang', lang);
  } catch {
    /* storage unavailable */
  }
  applyLang(lang);
  if (focus) document.querySelector<HTMLElement>(`[data-lang-option="${lang}"]`)?.focus();
}

export function initLangToggle(): void {
  let stored: Storage | null;
  try {
    stored = localStorage;
  } catch {
    stored = null;
  }
  applyLang(readLang(stored));
  for (const btn of document.querySelectorAll<HTMLElement>('[data-lang-option]')) {
    const lang = btn.dataset.langOption as Lang;
    btn.addEventListener('click', () => select(lang));
    btn.addEventListener('keydown', (e) => {
      const i = ORDER.indexOf(lang);
      let next: Lang | undefined;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = ORDER[(i + 1) % ORDER.length];
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = ORDER[(i + ORDER.length - 1) % ORDER.length];
      if (next) {
        e.preventDefault();
        select(next, true);
      }
    });
  }
}

initLangToggle();
