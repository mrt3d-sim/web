const link = document.querySelector<HTMLElement>('.to-top')!;
const main = document.querySelector('main')!;
const lastLinks = document.querySelector('.footer .last')!;
/** The strong focus ring: 2 px of air and 4 px of line. */
const RING = 6;

/** From one screen of scrolling on, but never over the links after `main`, down to the last ones, nor over what has the focus. */
function update(): void {
  const { top, right, bottom, left } = link.getBoundingClientRect();
  const last = lastLinks.getBoundingClientRect();
  const links = { top: main.getBoundingClientRect().bottom, right: last.right, bottom: last.bottom, left: last.left };
  // Not `:focus`, which matches nothing while the focus is inside a frame; this is the frame then.
  const active = document.activeElement;
  const focus = active?.matches('body, main, .to-top') ? undefined : active?.getBoundingClientRect();
  const covers = [links, focus].some((r) => r && left < r.right + RING && right > r.left - RING && top < r.bottom + RING && bottom > r.top - RING);
  link.toggleAttribute('data-shown', scrollY >= innerHeight && !covers);
}
// `blur` is all that this page hears when the focus goes into a frame.
for (const type of ['scroll', 'resize', 'focusin', 'blur']) addEventListener(type, update, { passive: true });
update();

link.addEventListener('click', (e) => {
  // By hand: the browser would put `#top` into the address, and most leave the focus down here.
  e.preventDefault();
  // To the first control of the page, which shows itself only after a key (`detail` is 0); Safari would show it after a click too.
  document.querySelector<HTMLElement>('.skip-link')!.focus({ preventScroll: true, focusVisible: e.detail === 0 } as FocusOptions);
  scrollTo({ top: 0, behavior: document.documentElement.dataset.motion ? 'auto' : 'smooth' });
});
