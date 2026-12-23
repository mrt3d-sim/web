const html = document.documentElement;

// One clock (decision 111): the device clock shown in WIB, whatever the device's own time zone.
const clocks = document.querySelectorAll<HTMLElement>('[data-wib-clock] time');
if (clocks.length > 0) {
  const format = new Intl.DateTimeFormat(html.lang === 'en' ? 'en-GB' : 'id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const tick = () => {
    const text = format.format(new Date());
    for (const el of clocks) el.textContent = text;
  };
  tick();
  setInterval(tick, 1000);
}

if (html.classList.contains('motion')) {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        seen.unobserve(e.target);
      }
    },
    // Past the 32 px disclaimer bar: the chart at the foot of a phone's first screen must not stand empty.
    { rootMargin: '0px 0px -40px 0px' },
  );
  for (const el of document.querySelectorAll('[data-reveal]')) seen.observe(el);
  html.classList.add('reveal-ready');
}

const video = document.querySelector<HTMLVideoElement>('.media video');
const toggle = document.querySelector<HTMLButtonElement>('.clip-toggle');
if (video && toggle) {
  let wanted = !html.dataset.motion;
  let inView = false;
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const narrow = matchMedia('(width < 700px)');
  // The clip of the active theme (decision 140): `data-theme` when chosen, the OS otherwise; a 4:3 crop on phones.
  const clipUrl = () => {
    const theme = html.dataset.theme ?? (dark.matches ? 'dark' : 'light');
    return `${video.dataset.base}hero-${theme}-${narrow.matches ? 1080 : 1600}.mp4`;
  };
  const sync = () => (toggle.dataset.state = wanted ? 'playing' : 'paused');
  const play = () => {
    const url = new URL(clipUrl(), location.href).href;
    if (video.src !== url) {
      // Another theme or size: carry on from the same moment; the still shows until the new clip plays.
      const at = video.currentTime;
      video.classList.remove('playing');
      video.src = url;
      if (at > 0) video.currentTime = at;
    }
    return video.play().catch(() => undefined);
  };
  const update = () => {
    if (inView && wanted) void play();
    else video.pause();
  };
  video.addEventListener('playing', () => video.classList.add('playing'));
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    wanted = !wanted;
    sync();
    update();
  });
  sync();
  // Plays only while on screen; with less motion only after a press (the still stays).
  new IntersectionObserver(([e]) => {
    inView = !!e?.isIntersecting;
    update();
  }).observe(video);
  // Less motion chosen while it plays: it stops, and only a press starts it again.
  new MutationObserver(([change]) => {
    if (change!.oldValue || !html.dataset.motion) return;
    wanted = false;
    sync();
    update();
  }).observe(html, { attributeFilter: ['data-motion'], attributeOldValue: true });
  // Theme or width changed: a playing clip switches in place; a paused one is dropped so the matching still shows.
  const swap = () => {
    if (!video.src) return;
    if (!video.paused) {
      void play();
      return;
    }
    video.classList.remove('playing');
    video.removeAttribute('src');
    video.load();
  };
  new MutationObserver(swap).observe(html, { attributes: true, attributeFilter: ['data-theme'] });
  dark.addEventListener('change', swap);
  narrow.addEventListener('change', swap);
}
