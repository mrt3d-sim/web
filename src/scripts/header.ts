import { carryPrefs } from '../config/links';

const html = document.documentElement;

function applyLang(lang: string): void {
  html.lang = lang;
  const title = html.dataset[lang === 'id' ? 'titleId' : 'titleEn'];
  if (title) document.title = title;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    const value = el.getAttribute(`data-i18n-${lang}`);
    const attr = el.getAttribute('data-i18n-attr');
    if (value !== null && attr) el.setAttribute(attr, value);
  }
}

/** Same rule as the inline head script: an attribute only for light/dark, none for system (tokens.css follows the OS). */
function setTheme(theme: string): void {
  if (theme === 'system') delete html.dataset.theme;
  else html.dataset.theme = theme;
}

let themePref = html.dataset.theme ?? 'system';
/** Decision 144: a chosen theme cross-fades over 200 ms (global.css); at once under reduced motion. First paint never comes here. */
function applyTheme(theme: string): void {
  themePref = theme;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.startViewTransition) setTheme(theme);
  else document.startViewTransition(() => setTheme(theme));
}

const PREFS = {
  lang: { current: () => html.lang, apply: applyLang },
  theme: { current: () => themePref, apply: applyTheme },
};

/** Links to the other apps carry the current theme and language (decision 144). */
function updateAppLinks(): void {
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-app-link]')) {
    a.href = carryPrefs(a.dataset.appLink!, PREFS.theme.current(), PREFS.lang.current());
  }
}

/** Closes on Escape (focus back to the trigger) and when a press or the focus leaves `root`; an inner layer consumes Escape first. */
function popup(trigger: HTMLElement, panel: HTMLElement, root: HTMLElement) {
  const isOpen = () => trigger.getAttribute('aria-expanded') === 'true';
  const setOpen = (open: boolean) => {
    trigger.setAttribute('aria-expanded', String(open));
    panel.dataset.open = String(open);
  };
  const outside = (e: Event) => {
    if (isOpen() && !root.contains(e.target as Node)) setOpen(false);
  };
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !isOpen()) return;
    e.preventDefault();
    setOpen(false);
    trigger.focus();
  });
  return { isOpen, setOpen };
}

/** Menu button with `menuitemradio` items (WAI-ARIA menu button): Enter/Space/↓ open, arrows move, Enter selects, Esc closes. */
function initMenu(root: HTMLElement): void {
  const key = root.dataset.menu as keyof typeof PREFS;
  const pref = PREFS[key];
  const button = root.querySelector<HTMLElement>('button')!;
  const items = [...root.querySelectorAll<HTMLElement>('[role=menuitemradio]')];
  const { isOpen, setOpen } = popup(button, root.querySelector<HTMLElement>('.menu')!, root);
  const mark = () => {
    for (const item of items) item.setAttribute('aria-checked', String(item.dataset.value === pref.current()));
  };
  const open = () => {
    setOpen(true);
    items.find((item) => item.getAttribute('aria-checked') === 'true')?.focus();
  };
  const choose = (value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage unavailable */
    }
    pref.apply(value);
    mark();
    updateAppLinks();
    setOpen(false);
    button.focus();
  };

  mark();
  button.addEventListener('click', () => (isOpen() ? setOpen(false) : open()));
  button.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || isOpen()) return;
    e.preventDefault();
    open();
  });
  items.forEach((item, i) => {
    item.addEventListener('click', () => choose(item.dataset.value!));
    item.addEventListener('keydown', (e) => {
      const n = items.length;
      const to = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (to !== undefined) {
        e.preventDefault();
        items[to]!.focus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        choose(item.dataset.value!);
      } else if (e.key === 'Tab') setOpen(false);
    });
  });
}

applyLang(html.lang);
updateAppLinks();
// Before the phone panel, so Escape closes an inner menu first.
for (const root of document.querySelectorAll<HTMLElement>('[data-menu]')) initMenu(root);

const toggle = document.querySelector<HTMLElement>('.header-toggle')!;
const tools = popup(toggle, document.querySelector<HTMLElement>('.header-tools')!, toggle.parentElement!);
toggle.addEventListener('click', () => tools.setOpen(!tools.isOpen()));
