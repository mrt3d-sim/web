import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route, test } from '@playwright/test';
import { DISCUSSIONS, readLinks } from '../src/config/links';
import type { components } from '../src/content/schema';
import { PAGES } from '../src/i18n/addresses';
import { t, type MessageKey } from '../src/i18n/catalog';
import { LANGS, type Lang } from '../src/i18n/lang';
import { pick, setPrefs } from './helpers';

type Schemas = components['schemas'];
/** An answer of cms; `null`: none, as without a network. */
type Answer = { status?: number; json?: object; body?: string; headers?: Record<string, string> } | null;

const API = `${readLinks({}).cms}/api/v1/feedback`;
const CODE = 'K7QM-3XWD-9FHT';
const OPEN: Schemas['FeedbackPage'] = { open: true, site_key: 'test-key', rating: null, entries: [] };
const CLOSED: Schemas['FeedbackPage'] = { ...OPEN, open: false, site_key: null };
const REPORT = 'kind=looks_wrong&app=viewer&floor=concourse&camera=12.5,3.2,-40,12.5,1.4,-52&sim_time=1766363700&version=a5b3975';

/** Stands in for Cloudflare: gives a token at once, and a new one after each reset. `check.mode` makes it fail. */
const TURNSTILE = `
  window.check ??= { mode: 'pass', resets: 0, tokens: 0 };
  check.go = (mode = check.mode) => setTimeout(() => {
    if (mode === 'pass') check.options.callback('token-' + ++check.tokens);
    if (mode === 'fail') check.options['error-callback']('300010');
  });
  window.turnstile = {
    render(box, options) { check.options = options; box.append('Turnstile'); check.go(); return 'widget-1'; },
    reset(id) { if (id === 'widget-1') { check.resets++; check.go(); } },
  };`;

const reply = (route: Route, answer: Answer) =>
  answer
    ? route.fulfill({ status: 200, body: JSON.stringify(answer.json), ...answer, json: undefined, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After', ...answer.headers } })
    : route.abort('internetdisconnected');

/** cms and Cloudflare as this test needs them, and what the page asked of them. The last answer to a sent form counts for all that follow. */
async function serve(page: Page, answers: { settings?: Answer; send?: Answer[]; code?: Answer; turnstile?: string | null } = {}) {
  const asked = { sent: [] as Schemas['Feedback'][], codes: [] as string[], cloudflare: [] as string[] };
  const left = [...(answers.send ?? [{ status: 201, json: { reference: CODE } }])];
  await page.route(`${API}**`, (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      asked.sent.push(request.postDataJSON() as Schemas['Feedback']);
      return reply(route, left.length > 1 ? left.shift()! : left[0]!);
    }
    const code = request.url().slice(API.length + 1);
    if (!code) return reply(route, answers.settings === undefined ? { json: OPEN } : answers.settings);
    asked.codes.push(code);
    return reply(route, answers.code ?? null);
  });
  await page.route('https://challenges.cloudflare.com/**', (route) => {
    asked.cloudflare.push(route.request().url());
    return answers.turnstile === null ? route.abort() : route.fulfill({ contentType: 'text/javascript', body: answers.turnstile ?? TURNSTILE });
  });
  return asked;
}

const ui = (page: Page, lang: Lang = 'id') => {
  const word = (key: string, params?: Record<string, string | number>) => t(lang, `feedback.${key}` as MessageKey, params);
  return {
    word,
    form: page.locator('#feedback'),
    kind: (value: string) => page.locator(`[name=kind][value=${value}]`),
    app: (value: string) => page.locator(`[name=app][value=${value}]`),
    message: page.locator('#message'),
    send: page.getByRole('button', { name: word('send'), exact: true }),
    problem: page.locator('#problem'),
    async fill(text = 'Papan arahnya terbalik.') {
      await page.locator('[name=kind][value=idea]').check();
      await page.locator('[name=app][value=dashboard]').check();
      await page.locator('#message').fill(text);
    },
  };
};
const check = <T,>(page: Page, read: (check: { mode: string; resets: number; options: Record<string, unknown> & Record<string, (value?: string) => unknown> }) => T) =>
  page.evaluate(`(${read.toString()})(window.check)`) as Promise<T>;
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** `strict`: with the texts whose contrast axe cannot judge, because something lies over them or between them and their ground. */
const violations = async (page: Page, strict = false) => {
  const found = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return [...found.violations, ...found.incomplete.filter((v) => strict && v.id === 'color-contrast')].map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};
/** What the browser makes of a colour, a token or a system colour. */
const colour = (page: Page, value: string) =>
  page.evaluate((value) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.cssText = `color: ${value}; forced-color-adjust: none`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, value);
/** The link to the forum in the intro, whatever the form does. */
const forum = (page: Page) => page.locator('main').getByRole('link', { name: new RegExp(LANGS.map((lang) => t(lang, 'feedback.discussions')).join('|')) });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

let broken: string[];
test.beforeEach(({ page }) => {
  broken = [];
  page.on('pageerror', (e) => broken.push(e.message));
  page.on('console', (m) => /content security policy/i.test(m.text()) && broken.push(m.text()));
});
test.afterEach(() => expect(broken).toEqual([]));

for (const [name, settings, answered] of [
  ['cms says so', { json: CLOSED }, true],
  ['cms does not answer', null, false],
  ['cms has no database', { status: 503, json: { reason: 'unavailable', message: '' } }, false],
  ['something else answers', { body: '<!DOCTYPE html><title>Wi-Fi</title>' }, false],
  ['the answer has another shape', { json: {} }, false],
  ['a date cannot be read', { json: { ...OPEN, entries: [{ kind: 'idea', app: 'viewer', message: 'Contoh', rating: null, name: null, lang: 'id', status: 'read', sent_on: '?' }] } }, false],
] as [string, Answer, boolean][]) {
  test(`closed, because ${name}: a line with the way to GitHub, and everything else stands`, async ({ page }) => {
    const asked = await serve(page, { settings });
    for (const lang of LANGS) {
      const { form, word } = ui(page, lang);
      await page.goto(`${PAGES.feedback[lang]}?${REPORT}`);
      const closed = page.locator('#closed');
      await expect(closed).toBeVisible();
      await expect(closed).toContainText(word('closed'));
      await expect(forum(page)).toHaveAttribute('href', DISCUSSIONS);
      await expect(page.locator('#loading')).toBeHidden();
      await expect(form).toBeHidden();
      await expect(page.locator('#privacy')).toBeVisible();
      await expect(page.locator('#code')).toBeVisible({ visible: answered });
      await expect(page.locator('#published')).toBeVisible({ visible: answered });
      // For when the page is opened again.
      expect(new URL(page.url()).search).toBe(`?${REPORT}`);
    }
    expect(asked.cloudflare).toEqual([]);
  });
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the same line, the privacy note, and nothing that needs a script', async ({ page }) => {
    for (const lang of LANGS) {
      await page.goto(PAGES.feedback[lang]);
      const line = page.locator('main noscript p');
      await expect(line).toHaveText(t(lang, 'feedback.closed'));
      await expect(line).toBeVisible();
      await expect(forum(page)).toHaveAttribute('href', DISCUSSIONS);
      await expect(page.locator('#privacy')).toBeVisible();
      await expect(page.locator('button:visible, input:visible, [role=status]:visible p:visible')).toHaveCount(0);
    }
  });
});

for (const lang of LANGS) {
  test(`${PAGES.feedback[lang]}: open, filled in and sent; the code comes back and can be copied`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const asked = await serve(page);
    const { form, kind, app, message, send, word } = ui(page, lang);
    await page.goto(PAGES.feedback[lang]);
    await expect(form).toBeVisible();
    await expect(page.locator('#closed')).toBeHidden();
    await expect(forum(page)).toHaveAttribute('href', DISCUSSIONS);
    await expect(page.locator('#along')).toBeHidden();
    await expect(page.locator('#published')).toContainText(word('published.none'));
    // Cloudflare hears of nobody who only reads, or goes through the fields with Tab.
    await page.locator('#email').focus();
    await page.keyboard.press('Tab');
    expect(asked.cloudflare).toEqual([]);

    await kind('criticism').check();
    await expect.poll(() => asked.cloudflare).toEqual(['https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit']);
    await app('api-docs').check();
    await message.fill('  Baris satu\tdan\nbaris dua.  ');
    await page.getByRole('radio', { name: `4 – ${word('rating.4')}` }).check();
    await page.getByLabel(word('name')).fill(' Contoh ');
    await page.getByLabel(word('email')).fill('nama@example.org');
    await page.getByRole('checkbox', { name: word('public') }).check();
    expect(await check(page, (c) => [c.options.sitekey, c.options.language, c.options.theme, c.options.size])).toEqual(['test-key', lang, 'auto', 'flexible']);
    await send.click();

    await expect(page.getByRole('heading', { name: word('thanks.title') })).toBeFocused();
    await expect(form).toBeHidden();
    expect(asked.sent).toEqual([
      { kind: 'criticism', app: 'api-docs', message: 'Baris satu dan\nbaris dua.', rating: 4, name: 'Contoh', email: 'nama@example.org', public: true, lang, website: '', turnstile: 'token-1' },
    ]);
    await expect(page.locator('#reference')).toHaveText(CODE);
    await page.getByRole('button', { name: word('thanks.copy') }).click();
    await expect(page.locator('#copied')).toHaveText(word('say.copied'));
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CODE);
    await expect(page.getByLabel(word('code.label'))).toHaveValue(CODE);
  });
}

test('nothing but the three required fields is sent of somebody who gives no more', async ({ page }) => {
  const asked = await serve(page);
  const { fill, send } = ui(page);
  await page.goto('/masukan/');
  await fill();
  // A rating can be taken back.
  await expect(page.locator('#clear-rating')).toBeHidden();
  await page.locator('[name=rating][value="2"]').check();
  await page.locator('#clear-rating').click();
  await expect(page.locator('[name=rating]:checked')).toHaveCount(0);
  await expect(page.locator('#clear-rating')).toBeHidden();
  await send.click();
  await expect(page.locator('#thanks')).toBeVisible();
  expect(asked.sent).toEqual([{ kind: 'idea', app: 'dashboard', message: 'Papan arahnya terbalik.', public: false, lang: 'id', website: '', turnstile: 'token-1' }]);
});

test('what is missing or wrong is said beside the field and in a summary with the focus, and nothing is sent', async ({ page }) => {
  const asked = await serve(page);
  const { kind, message, send, problem, word, fill } = ui(page);
  await page.goto('/masukan/');
  await page.locator('#email').fill('bukan alamat');
  await page.locator('#name').fill('n'.repeat(81));
  await message.fill(' \n ');
  await send.click();
  await expect(problem).toBeFocused();
  await expect(problem.locator('p')).toHaveText(word('say.problems'));
  const texts = [word('say.noKind'), word('say.noApp'), word('say.noMessage'), word('say.longName', { max: 80 }), word('say.badEmail')];
  await expect(problem.getByRole('link')).toHaveText(texts);
  for (const [i, field] of ['kind', 'app', 'message', 'name', 'email'].entries()) {
    await expect(page.locator(`#${field}`)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(`#${field}`)).toHaveAccessibleDescription(new RegExp(texts[i]!.replace(/[.?]/g, '\\$&')));
    await problem.getByRole('link').nth(i).click();
    const control = ['kind', 'app'].includes(field) ? page.locator(`[name=${field}]`).first() : page.locator(`#${field}`);
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS('outline-style', 'solid');
  }
  expect(await violations(page)).toEqual([]);
  // To the card that somebody has chosen meanwhile.
  await kind('praise').check();
  await problem.getByRole('link').first().click();
  await expect(kind('praise')).toBeFocused();

  await fill('🚇'.repeat(2001));
  await page.locator('#email').fill('');
  await page.locator('#name').fill('');
  await send.click();
  await expect(problem.getByRole('link')).toHaveText([word('say.longMessage', { n: '2.001', max: '2.000' })]);
  await expect(page.locator('#email')).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('#email-error')).toBeHidden();
  expect(asked.sent).toEqual([]);
  await message.fill('🚇'.repeat(2000));
  await send.click();
  await expect(page.locator('#thanks')).toBeVisible();
});

test('the counter: for the eye every letter, for a screen reader only the steps near the end', async ({ page }) => {
  await serve(page);
  const { message } = ui(page);
  await page.goto('/masukan/');
  await expect(message).toBeVisible();
  for (const [n, seen, heard] of [
    [0, '0 dari 2.000', ''],
    [1899, '1.899 dari 2.000', ''],
    [1900, '1.900 dari 2.000', 'Sisa 100 karakter'],
    [1949, '1.949 dari 2.000', 'Sisa 100 karakter'],
    [1950, '1.950 dari 2.000', 'Sisa 50 karakter'],
    [2000, '2.000 dari 2.000', 'Sisa 0 karakter'],
    [2001, '2.001 dari 2.000', 'Teksnya terlalu panjang'],
  ] as const) {
    await message.fill('a'.repeat(n));
    await expect(page.locator('#count')).toHaveText(seen);
    await expect(page.locator('#left')).toHaveText(heard);
  }
  // Between two steps nothing is written, or a screen reader would say the same again at every letter.
  await message.fill('a'.repeat(1901));
  await page.evaluate(() => {
    const w = window as unknown as { heard: number };
    w.heard = 0;
    new MutationObserver(() => w.heard++).observe(document.getElementById('left')!, { childList: true });
  });
  await message.press('b');
  await expect(page.locator('#count')).toHaveText('1.902 dari 2.000');
  expect(await page.evaluate(() => (window as unknown as { heard: number }).heard)).toBe(0);
  const right = (id: string) => page.locator(id).evaluate((el) => Math.round(el.getBoundingClientRect().right));
  expect(await right('#count')).toBe(await right('#message'));
});

const refused = (status: number, reason: string, headers?: Record<string, string>): Answer => ({ status, json: { reason, message: 'for developers' }, headers });
for (const [name, answer, said] of [
  ['400', refused(400, 'feedback_invalid'), ['say.invalid']],
  ['403', refused(403, 'challenge_failed'), ['say.challenge']],
  ['413', refused(413, 'too_large'), ['say.large']],
  ['429 with a time', refused(429, 'too_many', { 'Retry-After': '540' }), ['say.wait', 'say.kept']],
  ['429 without one', refused(429, 'too_many'), ['say.later', 'say.kept']],
  ['503', refused(503, 'unavailable'), ['say.unavailable', 'say.kept']],
  ['503, closed', refused(503, 'feedback_closed'), ['say.formClosed']],
  ['502 of a proxy', { status: 502, body: '<html></html>' }, ['say.unavailable', 'say.kept']],
  ['no network', null, ['say.offline', 'say.kept']],
] as [string, Answer, string[]][]) {
  test(`refused, ${name}: a text of its own, the feedback stays, and a new check lets it be sent again`, async ({ page }) => {
    const asked = await serve(page, { send: [answer, { status: 201, json: { reference: CODE } }] });
    const { fill, message, send, problem, word } = ui(page);
    await page.goto('/masukan/');
    await fill();
    await send.click();
    await expect(problem).toBeFocused();
    const text = said.map((key) => word(key, { time: '9 menit' })).join(' ');
    await expect(problem).toHaveText(name === '503, closed' ? `${text} ${word('discussions')}` : text);
    if (name === '503, closed') await expect(problem.getByRole('link')).toHaveAttribute('href', DISCUSSIONS);
    await expect(message).toHaveValue('Papan arahnya terbalik.');
    await expect(page.locator('#sending')).toBeEmpty();
    // A token counts once.
    expect(await check(page, (c) => c.resets)).toBe(1);
    await send.click();
    await expect(page.locator('#thanks')).toBeVisible();
    expect(asked.sent.map((e) => e.turnstile)).toEqual(['token-1', 'token-2']);
  });
}

test('no answer in time: the feedback may have arrived, and the page says so', async ({ page }) => {
  await serve(page);
  const { fill, message, send, problem, word } = ui(page);
  await page.goto('/masukan/');
  await fill();
  await page.evaluate(() => void (AbortSignal.timeout = () => AbortSignal.abort(new DOMException('', 'TimeoutError'))));
  await send.click();
  await expect(problem).toHaveText(word('say.late'));
  await expect(message).toHaveValue('Papan arahnya terbalik.');
});

test('the browser asks before typed text is lost, and only then', async ({ page }) => {
  await serve(page);
  const { fill, message, send } = ui(page);
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    void dialog.dismiss();
  });
  await page.goto('/masukan/');
  await message.click();
  await page.reload();
  await fill();
  await page.locator('.send a').click();
  await expect(page).toHaveURL(/#privacy$/);
  expect(asked).toEqual([]);
  await page.locator('[data-menu=lang] button').click();
  await page.getByRole('menuitemradio', { name: 'English' }).click({ noWaitAfter: true });
  await expect.poll(() => asked).toEqual(['beforeunload']);
  await expect(message).toHaveValue('Papan arahnya terbalik.');
  await send.click();
  await expect(page.locator('#thanks')).toBeVisible();
  await page.reload();
  await expect(message).toBeVisible();
  expect(asked).toHaveLength(1);
});

test('the check against robots: nothing is sent before it is passed, and a failed or old one is made again', async ({ page }) => {
  const asked = await serve(page);
  const { fill, message, send, problem, word } = ui(page);
  await page.addInitScript(() => Object.assign(window, { check: { mode: 'wait', resets: 0, tokens: 0 } }));
  await page.goto('/masukan/');
  await fill();
  await expect.poll(() => check(page, (c) => typeof c.options)).toBe('object');
  for (const failure of ['error-callback', 'timeout-callback', 'unsupported-callback']) {
    await send.click();
    await expect(page.locator('#sending')).toHaveText(word('say.checking'));
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    // A second press while it waits does nothing.
    await send.click({ force: true });
    await page.evaluate((name) => (window as unknown as { check: { options: Record<string, () => void> } }).check.options[name]!(), failure);
    await expect(problem).toHaveText(word('say.challenge'));
    await expect(problem).toBeFocused();
    await expect(message).toHaveValue('Papan arahnya terbalik.');
  }
  expect(asked.sent).toEqual([]);

  await check(page, (c) => void (c.mode = 'pass'));
  await check(page, (c) => void c.options.callback!('old'));
  await check(page, (c) => void c.options['expired-callback']!());
  await send.click();
  await expect(page.locator('#thanks')).toBeVisible();
  expect(asked.sent.map((e) => e.turnstile)).toEqual(['token-1']);
});

for (const [name, turnstile] of [['is blocked', null], ['is empty', '']] as const) {
  test(`the check against robots ${name}: the page says so, keeps the text, and tries again`, async ({ page }) => {
    const asked = await serve(page, { turnstile });
    const { fill, message, send, problem, word } = ui(page);
    await page.goto('/masukan/');
    await fill();
    for (let i = 0; i < 2; i++) {
      await send.click();
      await expect(problem).toHaveText(word('say.challenge'));
      await expect(message).toHaveValue('Papan arahnya terbalik.');
      await expect(send).toHaveAttribute('aria-disabled', 'false');
    }
    await page.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: TURNSTILE }));
    await send.click();
    await expect(page.locator('#thanks')).toBeVisible();
    expect(asked.sent).toHaveLength(1);
  });
}

test('the button back to the top hides when the focus goes under it inside the frame of the check', async ({ page }) => {
  const FRAME = 'https://challenges.cloudflare.com/frame';
  await serve(page, { turnstile: `window.turnstile = { render(box) { box.innerHTML = '<iframe src="${FRAME}" style="width: 100%; height: 65px"></iframe>'; } };` });
  await page.route(FRAME, (route) => route.fulfill({ contentType: 'text/html', body: '<a href="#" style="position: fixed; right: 0; bottom: 0">Cloudflare</a>' }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PAGES.feedback.id);
  const { fill, send } = ui(page);
  await fill();
  const button = page.locator('.to-top');
  const link = page.locator('#turnstile iframe').contentFrame().getByRole('link');
  await page.locator('[name=public]').focus();
  // At the height of the button already, and after the event of this scroll: the focus comes there without another one.
  const by = (await link.boundingBox())!.y - (await button.boundingBox())!.y;
  await page.evaluate((top) => (scrollBy({ top, behavior: 'instant' }), new Promise(requestAnimationFrame)), by);
  await expect(button).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await expect(button).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(send).toBeFocused();
  await expect(button).toBeVisible();
});

test('the report link of the 3D view fills in the form, shows what is sent along and leaves the address bar', async ({ page }) => {
  const asked = await serve(page, { send: [refused(503, 'unavailable'), { status: 201, json: { reference: CODE } }] });
  for (const [lang, time] of [['id', '22 Desember 2025 pukul 07.35 WIB'], ['en', '22 December 2025 at 07:35 WIB']] as const) {
    const { kind, app, word } = ui(page, lang);
    await page.goto(`${PAGES.feedback[lang]}?${REPORT}&theme=dark&lang=${lang}&utm=1#main`);
    await expect(kind('looks_wrong')).toBeChecked();
    await expect(app('viewer')).toBeChecked();
    const along = page.getByRole('group', { name: word('view.title') });
    await expect(along.locator('dd')).toHaveText([word('floor.concourse'), time, '12.5; 3.2; -40 → 12.5; 1.4; -52', 'a5b3975']);
    expect(await page.evaluate(() => location.pathname + location.search + location.hash)).toBe(`${PAGES.feedback[lang]}?utm=1#main`);
  }
  const { message, send, word } = ui(page, 'en');
  await message.fill('The sign is the wrong way round.');
  await send.click();
  await expect(page.locator('#problem')).toBeVisible();
  const view = { floor: 'concourse', camera: '12.5,3.2,-40,12.5,1.4,-52', sim_time: 1766363700, version: 'a5b3975' };
  expect(asked.sent[0]).toMatchObject({ kind: 'looks_wrong', app: 'viewer', view });
  await page.getByRole('button', { name: word('view.remove') }).click();
  await expect(page.locator('#along')).toBeHidden();
  await expect(page.locator('#left-out')).toHaveText(word('say.removed'));
  await expect(message).toBeFocused();
  await send.click();
  await expect(page.locator('#thanks')).toBeVisible();
  expect(asked.sent[1]).not.toHaveProperty('view');
});

test('the language menu takes the report along, though it left the address bar, unless somebody left it out', async ({ page }) => {
  await serve(page);
  await page.goto(`/masukan/?${REPORT}`);
  await expect(page.locator('#along')).toBeVisible();
  await pick(page, 'lang', 'English');
  await expect(page.locator('#along dd').last()).toHaveText('a5b3975');
  await expect(page.locator('[name=app][value=viewer]')).toBeChecked();
  await page.locator('#leave-out').click();
  await pick(page, 'lang', 'Bahasa Indonesia');
  await expect(page.locator('#feedback')).toBeVisible();
  await expect(page.locator('#along')).toBeHidden();
});

test('a report link that somebody made up changes nothing: no value of its own, no markup', async ({ page, baseURL }) => {
  await serve(page);
  await page.goto('/masukan/?kind=spam&app=%3Cb%3E&floor=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&camera=1,2&sim_time=soon&version=a%20b&website=x&message=hi');
  const { form, message } = ui(page);
  await expect(form).toBeVisible();
  await expect(page.locator('#feedback :checked')).toHaveCount(0);
  await expect(message).toHaveValue('');
  await expect(page.locator('#along')).toBeHidden();
  await expect(page.locator('main img')).toHaveCount(0);
  // A floor that this page does not know yet shows by its id; what is missing has no row. Two slashes are one for the server, but a
  // bare path that starts with them names another host.
  await page.goto(`${baseURL}//masukan/?floor=mezzanine`);
  await expect(page.locator('#along dd:visible')).toHaveText(['mezzanine']);
});

test('a code shows what became of the feedback, in words', async ({ page }) => {
  let code: Answer = null;
  const asked = await serve(page, { settings: { json: CLOSED } });
  await page.route(`${API}/*`, (route) => {
    asked.codes.push(route.request().url().split('/').pop()!);
    return reply(route, code);
  });
  await page.goto('/masukan/');
  const { word } = ui(page);
  const field = page.getByLabel(word('code.label'));
  const answer = page.locator('#follow-answer');
  for (const typed of ['', 'K7QM-3XWD', 'K7QM-3XWD-9FH0']) {
    await field.fill(typed);
    await field.press('Enter');
    await expect(answer).toHaveText(word('say.badCode'));
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
  }
  expect(asked.codes).toEqual([]);
  await field.fill('k7qm 3xwd 9fht');
  const status = (state: string, published = false): Answer => ({ json: { reference: CODE, status: state, sent_on: '2026-12-24', published } });
  for (const [given, said] of [
    ...(['new', 'read', 'planned', 'done', 'declined'] as const).map((state) => [status(state), `Status: ${word(`state.${state}`)}. Dikirim 24 Desember 2026.`] as const),
    [status('done', true), `Status: ${word('state.done')}. Dikirim 24 Desember 2026. ${word('say.shown')}`],
    [refused(404, 'not_found'), word('say.unknownCode')],
    [refused(429, 'too_many', { 'Retry-After': '30' }), word('say.wait', { time: '30 detik' })],
    [refused(503, 'unavailable'), word('say.unavailable')],
    [null, word('say.offline')],
  ] as const) {
    code = given;
    await page.getByRole('button', { name: word('code.show') }).click();
    await expect(answer).toHaveText(said);
  }
  await expect(field).toHaveAttribute('aria-invalid', 'false');
  expect(new Set(asked.codes)).toEqual(new Set([CODE]));

  // The last answer does not stand beside another code while the next one is on its way.
  let go = () => {};
  await page.route(`${API}/*`, async (route) => {
    await new Promise<void>((done) => (go = done));
    await reply(route, status('done'));
  });
  await field.press('Enter');
  await expect(answer).toBeEmpty();
  go();
  await expect(answer).toContainText(word('state.done'));
});

test('published entries are text and never markup, with their own language; the average only when there is one', async ({ page }) => {
  const entry = { kind: 'idea', app: 'viewer', rating: null, name: null, lang: 'id', status: 'read', sent_on: '2026-12-01' } as const;
  const entries: Schemas['FeedbackEntry'][] = [
    { ...entry, message: '<img src=x onerror="window.hacked = true">\n<b>tebal</b>', name: '<i>Contoh</i>', rating: 5, status: 'planned' },
    { ...entry, message: 'Written in English.', lang: 'en' },
    // Nobody reads "not read yet" beside an entry that somebody published.
    { ...entry, message: 'Isian baru.', status: 'new' },
  ];
  await serve(page, { settings: { json: { ...CLOSED, entries, rating: { average: 4.3, count: 1012 } } } });
  await page.goto('/masukan/');
  const items = page.locator('#entries li');
  await expect(items.locator('.entry-text')).toHaveText(entries.map((e) => e.message), { useInnerText: true });
  await expect(items.locator('.entry-about')).toHaveText([
    '<i>Contoh</i> · 1 Desember 2026 · Ide · Tampilan 3D · Nilai 5 dari 5: Sangat baik · akan dikerjakan',
    'Tanpa nama · 1 Desember 2026 · Ide · Tampilan 3D',
    'Tanpa nama · 1 Desember 2026 · Ide · Tampilan 3D',
  ]);
  await expect(page.locator('#published :is(img, b, i)')).toHaveCount(0);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
  await expect(items.nth(0).locator('.entry-text')).not.toHaveAttribute('lang');
  await expect(items.nth(1).locator('.entry-text')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#average')).toHaveText('Rata-rata nilai: 4,3 dari 5, dari 1.012 penilaian.');
  await expect(page.locator('#none')).toBeHidden();
  expect(await violations(page)).toEqual([]);
});

test('by keyboard alone: every field in its order, the one for robots never, and Enter sends', async ({ page }) => {
  const asked = await serve(page);
  await page.goto(`/masukan/?${REPORT}`);
  await expect(page.locator('#feedback')).toBeVisible();
  // The first stop on the page is the link to the forum.
  await forum(page).focus();
  const stops: string[] = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => document.activeElement!.id || (document.activeElement as HTMLInputElement).name));
    if (stops.at(-1) === 'message') await page.keyboard.type('Ditulis dengan papan tik.');
    if (stops.at(-1) === 'rating') await page.keyboard.press('ArrowRight');
    if (stops.at(-1) === 'public') await page.keyboard.press('Space');
  }
  expect(stops).toEqual(['kind', 'app', 'message', 'leave-out', 'rating', 'clear-rating', 'name', 'email', 'public', 'send']);
  await page.keyboard.press('Enter');
  await expect(page.locator('#thanks-title')).toBeFocused();
  expect(asked.sent[0]).toMatchObject({ message: 'Ditulis dengan papan tik.', rating: 2, public: true, website: '' });
  await page.keyboard.press('Tab');
  await expect(page.locator('#copy')).toBeFocused();
});

for (const theme of ['light', 'dark'] as const) {
  test(`every state is accessible to axe and fits a small phone, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 320, height: 700 });
    await serve(page);
    for (const lang of LANGS) {
      const { form, fill, send } = ui(page, lang);
      await page.goto(`${PAGES.feedback[lang]}?${REPORT}`);
      await expect(form).toBeVisible();
      await fill();
      await page.locator('[name=rating][value="3"]').check();
      expect(await violations(page), `${lang} open`).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      expect(await check(page, (c) => c.options.size)).toBe('compact');
      const small = await page.locator('main').evaluate((main) =>
        [...main.querySelectorAll<HTMLElement>('button, textarea, input[type=text], input[type=email], label.option, label.card, .send a')]
          .filter((el) => el.getClientRects().length > 0 && !el.closest('[aria-hidden]'))
          .map((el) => [el.id || el.className, el.getBoundingClientRect().height] as const)
          .filter(([, height]) => height < 44),
      );
      expect(small, lang).toEqual([]);
      await send.click();
      await expect(page.locator('#thanks')).toBeVisible();
      expect(await violations(page), `${lang} sent`).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    }
  });
}

test('a group of cards is one stop of the Tab key, and the arrows choose in it', async ({ page }) => {
  await serve(page);
  const { kind, app, word } = ui(page);
  await page.goto('/masukan/');
  for (const name of ['kind', 'app']) {
    await expect(page.getByRole('radiogroup', { name: `${word(name)} ${word('required')}`, exact: true })).toHaveAttribute('aria-required', 'true');
  }
  await kind('looks_wrong').focus();
  for (const [key, chosen] of [['ArrowRight', 'bug'], ['ArrowDown', 'idea'], ['ArrowUp', 'bug'], ['ArrowLeft', 'looks_wrong'], ['ArrowLeft', 'other']] as const) {
    await page.keyboard.press(key);
    await expect(kind(chosen)).toBeFocused();
    await expect(kind(chosen)).toBeChecked();
  }
  await page.keyboard.press('Tab');
  await expect(app('web')).toBeFocused();
  await expect(app('web')).toHaveCSS('outline-style', 'solid');
  await expect(app('web')).not.toBeChecked();
  await page.keyboard.press('Space');
  await expect(app('web')).toBeChecked();
  await page.keyboard.press('Shift+Tab');
  await expect(kind('other')).toBeFocused();
});

test('a card can be pressed up to its corners', async ({ page }) => {
  await serve(page);
  await page.goto('/masukan/');
  await expect(page.locator('#feedback')).toBeVisible();
  for (const corner of ['first', 'last']) {
    for (const card of await page.locator('.card').all()) {
      const { width, height } = (await card.boundingBox())!;
      await expect(card.getByRole('radio')).not.toBeChecked();
      await card.click({ position: corner === 'first' ? { x: 2, y: 2 } : { x: width - 2, y: height - 2 } });
      await expect(card.getByRole('radio')).toBeChecked();
    }
  }
});

/** The cards in each row of the three groups. */
const [ONE, TWO, FULL] = [['1 1 1 1 1 1', '1 1 1 1 1', '1 1 1 1 1'], ['2 2 2', '2 2 1', '5'], ['3 3', '5', '5']];
for (const [text, rows] of [
  ['', { 320: TWO, 360: TWO, 390: TWO, 600: FULL, 768: FULL, 900: FULL, 1280: FULL, 1440: FULL }],
  ['text=larger', { 320: ONE, 360: ONE, 390: ONE, 600: TWO, 768: FULL, 900: TWO, 1280: FULL, 1440: FULL }],
] as const) {
  test(`cards at every width, ${text || 'normal text'}: large enough, nothing sticks out, and choosing moves nothing`, async ({ page }) => {
    await serve(page);
    if (text) await setPrefs(page, text);
    for (const lang of LANGS) {
      await page.goto(PAGES.feedback[lang]);
      await expect(page.locator('#feedback')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const [width, expected] of Object.entries(rows)) {
        await page.setViewportSize({ width: Number(width), height: 900 });
        const seen = await page.evaluate(() => {
          const cards = [...document.querySelectorAll<HTMLElement>('.card')];
          const places = () => cards.map((card) => Object.values(card.getBoundingClientRect().toJSON() as Record<string, number>).map(Math.round).join(' '));
          const [before, faults] = [places().join(), [] as string[]];
          for (const card of cards) {
            const [input, word] = [card.querySelector('input')!, card.querySelector<HTMLElement>('.word')!];
            input.checked = true;
            if (places().join() !== before) faults.push(`${word.innerText} moves`);
            const box = card.getBoundingClientRect();
            if (Math.min(box.width, box.height) < 44) faults.push(`${word.innerText} is small`);
            const text = document.createRange();
            text.selectNodeContents(word);
            const letters = document.createTreeWalker(word, NodeFilter.SHOW_TEXT).nextNode()!;
            for (const { 0: whole, index } of letters.textContent!.matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(letters, index);
              range.setEnd(letters, index + whole.length);
              if (range.getClientRects().length > 1) faults.push(`${whole} is broken`);
            }
            // 2 px are the border of a chosen card.
            for (const part of [text, card.querySelector('svg, b')!].map((p) => p.getBoundingClientRect())) {
              if (part.left < box.left + 2 || part.right > box.right - 2 || part.top < box.top + 2 || part.bottom > box.bottom - 2) faults.push(`${word.innerText} sticks out`);
            }
          }
          const [apps, last] = ['.apps', '.apps .card:last-child'].map((s) => document.querySelector(s)!.getBoundingClientRect()) as [DOMRect, DOMRect];
          if (last.right < apps.right - 1) faults.push('the last card leaves a gap');
          const inRows = [...document.querySelectorAll('.cards')].map((group) => [...Map.groupBy(group.children, (c) => Math.round(c.getBoundingClientRect().top)).values()].map((row) => row.length).join(' '));
          return { faults, inRows };
        });
        expect(seen, `${lang} ${width}`).toEqual({ faults: [], inRows: expected });
        expect(await overflow(page), `${lang} ${width}`).toBeLessThanOrEqual(0);
      }
    }
  });
}

test('a group without an answer is red until one of its cards is chosen, and only that card looks chosen', async ({ page }) => {
  await serve(page);
  const { kind, send, problem } = ui(page);
  await page.goto('/masukan/');
  await send.click();
  await expect(problem).toBeFocused();
  const [red, line, accent, ground, soft, quiet] = await Promise.all(['--crit-text', '--border-control', '--accent', '--surface', '--accent-soft', '--text-muted'].map((name) => colour(page, `var(${name})`)));
  const looks = (name: string) =>
    page.locator(`[name=${name}]`).evaluateAll((all) =>
      all.map((input) => {
        const [word, icon] = ['.word', 'svg'].map((part) => getComputedStyle(input.parentElement!.querySelector(part)!)) as [CSSStyleDeclaration, CSSStyleDeclaration];
        const { borderTopColor, backgroundColor } = getComputedStyle(input);
        return [borderTopColor, backgroundColor, word.fontWeight, icon.color];
      }),
    );
  const wrong = [red, ground, '400', quiet];
  expect(await looks('kind')).toEqual(Array(6).fill(wrong));
  await kind('looks_wrong').check();
  expect(await looks('kind')).toEqual([[accent, soft, '600', accent], ...Array(5).fill([line, ground, '400', quiet])]);
  expect(await looks('app')).toEqual(Array(5).fill(wrong));
});

test('in forced colours the chosen card has the ground and the text of a chosen item', async ({ page }) => {
  await serve(page);
  await page.emulateMedia({ forcedColors: 'active' });
  const { kind } = ui(page);
  await page.goto('/masukan/');
  await kind('bug').press('Space');
  await expect(kind('bug')).toHaveCSS('outline-color', await colour(page, 'CanvasText'));
  const [ground, text] = [await colour(page, 'SelectedItem'), await colour(page, 'SelectedItemText')];
  const look = (value: string) =>
    kind(value).evaluate((input) => [getComputedStyle(input).backgroundColor, ...[...input.parentElement!.querySelectorAll('svg, .word')].map((el) => getComputedStyle(el).color)]);
  expect(await look('bug')).toEqual([ground, text, text]);
  expect((await look('idea'))[0]).not.toBe(ground);
});

for (const theme of ['light', 'dark'] as const) {
  for (const contrast of ['', 'contrast=more']) {
    test(`a chosen and a wrong group are accessible to axe, ${theme} ${contrast}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      if (contrast) await setPrefs(page, contrast);
      await serve(page);
      const { kind, send, problem } = ui(page);
      await page.goto('/masukan/');
      await send.click();
      await expect(problem).toBeFocused();
      await kind('idea').check();
      await page.locator('[name=rating][value="3"]').check();
      await expect(page.locator('#app')).toHaveAttribute('aria-invalid', 'true');
      // Higher than the page, so that nothing lies under the header or the bar at the bottom.
      await page.setViewportSize({ width: 1280, height: 6000 });
      expect(await violations(page, true)).toEqual([]);
    });
  }
}
