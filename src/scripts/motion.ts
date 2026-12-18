const html = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// One clock (decision 111): the device clock shown in WIB, whatever the device's own time zone.
const clocks = document.querySelectorAll<HTMLElement>('[data-wib-clock] time');
if (clocks.length > 0) {
  const formats = {
    id: new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }),
    en: new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }),
  };
  const tick = () => {
    const text = formats[html.lang === 'en' ? 'en' : 'id'].format(new Date());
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
    { rootMargin: '0px 0px -12% 0px' },
  );
  for (const el of document.querySelectorAll('[data-reveal]')) seen.observe(el);
  html.classList.add('reveal-ready');
}

const video = document.querySelector<HTMLVideoElement>('.media video');
const toggle = document.querySelector<HTMLButtonElement>('.clip-toggle');
if (video && toggle) {
  let wanted = !reduced.matches;
  const sync = () => (toggle.dataset.state = wanted ? 'playing' : 'paused');
  const play = () => video.play().catch(() => undefined);
  video.addEventListener('playing', () => video.classList.add('playing'), { once: true });
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    wanted = !wanted;
    sync();
    if (wanted) void play();
    else video.pause();
  });
  sync();
  // Plays only while on screen; under reduced motion only after a press (the still stays).
  new IntersectionObserver(([e]) => {
    if (e?.isIntersecting && wanted) void play();
    else video.pause();
  }).observe(video);
}
