import { carryPrefs } from '../config/links';
import { a11yPanel } from './a11y.js';

// From the head script (decision 580): the first keeps a choice for all apps, or drops it without a value; the second applies what counts now.
declare function sharePref(name: string, value: string): void;
declare function takePrefs(back: boolean): void;

const html = document.documentElement;

/** Same rule as the inline head script: an attribute only for light/dark, none for system (tokens.css follows the OS). */
function setTheme(theme: string): void {
  if (theme === 'system') delete html.dataset.theme;
  else html.dataset.theme = theme;
}

let themePref = html.dataset.theme ?? 'system';
/** Decision 144: a chosen theme cross-fades over 200 ms (global.css); at once with less motion. First paint never comes here. */
function applyTheme(theme: string): void {
  themePref = theme;
  if (html.dataset.motion || !document.startViewTransition) setTheme(theme);
  else document.startViewTransition(() => setTheme(theme));
}

/** Links to the other apps carry the current theme and language (decision 144). */
function updateAppLinks(): void {
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-app-link]')) {
    a.href = carryPrefs(a.dataset.appLink!, themePref, html.dataset.lang ?? html.lang);
  }
}

/** Closes on Escape (focus back to the trigger) and when a press or the focus leaves both; an inner layer consumes Escape first. */
function popup(trigger: HTMLElement, panel: HTMLElement) {
  const isOpen = () => trigger.getAttribute('aria-expanded') === 'true';
  const setOpen = (open: boolean) => {
    trigger.setAttribute('aria-expanded', String(open));
    panel.dataset.open = String(open);
  };
  const outside = (e: Event) => {
    if (isOpen() && ![trigger, panel].some((part) => part.contains(e.target as Node))) setOpen(false);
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

/**
 * Menu button with `menuitemradio` items (WAI-ARIA menu button): Enter/Space/↓ open, arrows move, Enter selects, Esc closes.
 * Both are kept for all apps. A theme is applied here; a language is a link to the page in that language (WEB-13).
 */
function initMenu(root: HTMLElement): void {
  const button = root.querySelector<HTMLElement>('button')!;
  const items = [...root.querySelectorAll<HTMLElement>('[role=menuitemradio]')];
  const { isOpen, setOpen } = popup(button, root.querySelector<HTMLElement>('.menu')!);
  const checked = (item: HTMLElement) => item.getAttribute('aria-checked') === 'true';
  const open = () => {
    for (const item of items) {
      // The other language opens at the same section, with the same report in the address.
      if (item instanceof HTMLAnchorElement) Object.assign(item, { search: location.search, hash: location.hash });
      else item.setAttribute('aria-checked', String(item.dataset.value === themePref));
    }
    setOpen(true);
    items.find(checked)?.focus();
  };
  const choose = (theme: string) => {
    sharePref('theme', theme);
    try {
      localStorage.setItem('theme', theme);
    } catch {
      /* storage unavailable */
    }
    applyTheme(theme);
    updateAppLinks();
  };

  button.addEventListener('click', () => (isOpen() ? setOpen(false) : open()));
  button.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || isOpen()) return;
    e.preventDefault();
    open();
  });
  items.forEach((item, i) => {
    item.addEventListener('click', (e) => {
      if (item.dataset.value) choose(item.dataset.value);
      else {
        sharePref('lang', item.lang);
        if (checked(item)) {
          e.preventDefault();
          // The links carried the last choice, which may have been the other language.
          delete html.dataset.lang;
          updateAppLinks();
        }
      }
      setOpen(false);
      button.focus();
    });
    item.addEventListener('keydown', (e) => {
      const n = items.length;
      const to = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (to !== undefined) {
        e.preventDefault();
        items[to]!.focus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        item.click();
      } else if (e.key === 'Tab') setOpen(false);
    });
  });
}

updateAppLinks();
// Another tab may have chosen something since, and Back may show this page as it was left. No reload: Firefox would take that for
// opened from outside, and lead from `/` to `/en/` (decision 581).
function follow(back: boolean): void {
  takePrefs(back);
  themePref = html.dataset.theme ?? 'system';
  updateAppLinks();
}
addEventListener('pageshow', (e) => e.persisted && follow(true));
addEventListener('focus', () => follow(false));
// Before the phone panel, so Escape closes an inner menu first.
for (const root of document.querySelectorAll<HTMLElement>('[data-menu]')) initMenu(root);
const panel = document.querySelector<HTMLElement>('.header-tools')!;
const toggle = document.querySelector<HTMLElement>('.header-toggle')!;
const tools = popup(toggle, panel);
toggle.addEventListener('click', () => {
  tools.setOpen(!tools.isOpen());
  // It stands before its button, as on a desktop: Tab goes on from its first link.
  if (tools.isOpen()) panel.querySelector('a')!.focus();
});

const a11yButton = document.querySelector<HTMLElement>('.a11y-button')!;
const a11yMenu = document.querySelector<HTMLElement>('.a11y-menu')!;
const a11y = popup(a11yButton, a11yMenu);
a11yButton.addEventListener('click', () => a11y.setOpen(!a11y.isOpen()));
a11yPanel(a11yMenu, {
  more: () => a11yMenu.dataset.more!,
  close: () => {
    a11y.setOpen(false);
    a11yButton.focus();
  },
});
// The accessibility page has it once more, open.
for (const open of document.querySelectorAll<HTMLElement>('main .a11y-panel')) a11yPanel(open);
