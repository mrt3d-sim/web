import { expect, type Locator, type Page, test } from '@playwright/test';
import { PAGES } from '../src/i18n/addresses';
import { WORDS } from '../src/scripts/a11y.js';
import { openPanel, panel, prefs, setPrefs } from './helpers';
import { fakeVoice, listen, voice } from './voice';

// "Bacakan" is the same file in all five apps (platform/design/a11y.js). What it does in a browser is tested here, with a text of our own in <main>.
const { start, pause, resume, stop, rate_150, speech_note, speech_online, speech_none, speech_failed } = WORDS.id;
const show = (page: Page, html: string) => page.locator('main').evaluate((main, text) => void (main.innerHTML = text), html);
const said = (page: Page) => page.evaluate(() => window.said);
const finish = (page: Page) => page.evaluate(() => window.finish());
const speech = (page: Page) => page.evaluate(() => document.documentElement.dataset.speech ?? 'off');
const button = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });

test('it reads the main text in order, once, each part in its language, and never what is typed, hidden, drawn or a control', async ({ page }) => {
  await fakeVoice(page);
  await page.goto(PAGES.about.id);
  await show(
    page,
    `<h1>Stasiun</h1>
    <p>Kereta <a href="/">berikutnya</a> tiba pukul 17.45. Jalur 1, ke selatan.</p>
    <div>Teks lepas. <p>Paragraf di dalamnya.</p> Sisanya.</div>
    <table><tr><th><button>Jam</button></th><th>Orang</th></tr><tr><td>07.30</td><td>442</td></tr></table>
    <p style="display: flex"><b>100</b><small>%</small><span>7 dari 7</span></p>
    <p>Blok M<span class="sr-only">, belum disimulasikan</span></p>
    <table class="sr-only"><tr><td>X</td></tr></table>
    <div lang="en"><p>Next train.</p></div>
    <details><summary>Rincian</summary><p>X</p></details>
    <p class="sr-only">Untuk pembaca layar.</p>
    <label>Nama <input value="X" /></label><textarea>X</textarea><select><option>X</option></select><div contenteditable>X</div><button>X</button>
    <nav>X</nav><svg><text>X</text></svg><p hidden>X</p><p style="visibility: hidden">X</p><p aria-hidden="true">X</p><div class="a11y-panel">X</div>`,
  );
  await listen(page);
  await expect(page.locator('.a11y-button')).toBeFocused();
  await expect.poll(() => speech(page)).toBe('off');
  const own = ['Stasiun', 'Kereta berikutnya tiba pukul 17.45.', 'Jalur 1, ke selatan.', 'Teks lepas.', 'Paragraf di dalamnya.', 'Sisanya.'];
  // What stands side by side is said in one go, like a row of a table.
  const rows = ['Jam, Orang', '07.30, 442', '100 %, 7 dari 7', 'Blok M, belum disimulasikan'];
  expect(await said(page)).toEqual([...[...own, ...rows].map((text) => `Damayanti|1|${text}`), 'Samantha|1|Next train.', ...['Rincian', 'Untuk pembaca layar.', 'Nama'].map((text) => `Damayanti|1|${text}`)]);
});

test('what is read is marked and in view; it goes on after a pause with the same sentence, at the new speed; Escape stops it before it closes the panel', async ({ page }) => {
  await fakeVoice(page, { waits: true });
  await page.goto(PAGES.about.id);
  await show(page, '<p>Satu.</p><p class="gone">Tidak lagi.</p><p style="margin-top: 200vh">Dua. Tiga.</p>');
  const mark = page.locator('[data-spoken]');
  await listen(page);
  // What is hidden meanwhile is not read any more.
  await page.locator('.gone').evaluate((el) => el.setAttribute('hidden', ''));
  await finish(page);
  await expect(mark).toHaveText('Dua. Tiga.');
  await expect(mark).toBeInViewport({ ratio: 1 });

  await openPanel(page);
  await button(page, pause).click();
  expect(await speech(page)).toBe('paused');
  await expect(mark).toHaveCount(1);
  await panel(page).getByRole('radio', { name: rate_150 }).check();
  await button(page, resume).click();
  await expect(panel(page)).toBeHidden();
  expect(await said(page)).toEqual(['Damayanti|1|Satu.', 'Damayanti|1|Dua.', 'Damayanti|1.5|Dua.']);

  await openPanel(page);
  await page.keyboard.press('Escape');
  expect(await speech(page)).toBe('off');
  await expect(mark).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('.a11y-button')).toBeFocused();

  // The speed holds on the next page.
  expect(await prefs(page)).toEqual({ rate: '150' });
  await page.goto('/');
  await listen(page);
  expect((await said(page))[0]).toMatch(/^Damayanti\|1\.5\|/);
});

test('a speed chosen in another tab, or on the next page before Back, holds here at once', async ({ page }) => {
  await fakeVoice(page);
  await page.goto(PAGES.about.id);
  await show(page, '<p>Satu.</p>');
  for (const [rate, comes] of [['150', 'focus'], ['75', 'pageshow'], ['', 'focus']] as const) {
    await setPrefs(page, `text=large&rate=${rate}`);
    await page.evaluate((name) => dispatchEvent(new Event(name)), comes);
    await openPanel(page);
    await expect(panel(page).getByRole('radio', { name: WORDS.id[`rate_${rate}`] })).toBeChecked();
    await button(page, start).click();
    await expect(panel(page)).toBeHidden();
    await expect.poll(() => speech(page)).toBe('off');
  }
  expect(await said(page)).toEqual(['Damayanti|1.5|Satu.', 'Damayanti|0.75|Satu.', 'Damayanti|1|Satu.']);
});

test('a speed chosen in one panel of the accessibility page shows in the other at once, and what sounds begins again once', async ({ page }) => {
  await fakeVoice(page, { waits: true });
  await page.goto(PAGES.accessibility.id);
  const own = page.locator('main .a11y-panel');
  const speed = (of: Locator, rate: '' | '75' | '150') => of.getByRole('radio', { name: WORDS.id[`rate_${rate}`] });
  // At once: a panel looks again by itself two seconds after it opened, and when the window gets the focus.
  await speed(own, '150').check();
  await openPanel(page);
  expect(await speed(panel(page), '150').isChecked()).toBe(true);
  await speed(panel(page), '75').check();
  expect(await speed(own, '75').isChecked()).toBe(true);
  await button(page, WORDS.id.reset).click();
  expect(await speed(own, '').isChecked()).toBe(true);

  const speeds = async () => (await said(page)).map((text) => text.split('|')[1]);
  await own.getByRole('button', { name: start }).click();
  await speed(own, '150').check();
  await expect.poll(speeds).toEqual(['1', '1.5']);
  await openPanel(page);
  await speed(panel(page), '75').check();
  await expect.poll(speeds).toEqual(['1', '1.5', '0.75']);
});

test('without a voice for the language it says so in place of a dead button, until one comes; an online one is named, and one that fails', async ({ page }) => {
  // The time stands still: a browser has its list a moment after the page.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await fakeVoice(page, { voices: [] });
  await page.goto(PAGES.about.id);
  await openPanel(page);
  await expect(button(page, start)).toBeVisible();
  await page.clock.fastForward(2000);
  await expect(panel(page).getByText(speech_none)).toBeVisible();
  await expect(button(page, start)).toBeHidden();
  for (const [comes, note] of [
    [voice('en-US', 'Samantha'), speech_none],
    [voice('ind_IDN', 'Online', false), speech_online],
    [voice('id-ID', 'Damayanti'), speech_note],
  ] as const) {
    await page.evaluate((one) => {
      window.voices.push(one);
      speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    }, comes);
    await expect(panel(page).getByText(note), comes.name).toBeVisible();
  }
  await page.evaluate(() => (speechSynthesis.speak = (now) => now.onerror?.(new Event('error') as SpeechSynthesisErrorEvent)));
  await button(page, start).click();
  // Nothing sounded, so the panel is still open.
  await expect(panel(page).getByRole('status').getByText(speech_failed)).toBeVisible();
  expect(await speech(page)).toBe('off');
});

test('a piece that the browser drops without a word is said once more; the second time the open panel says that the voice does not work', async ({ page }) => {
  await page.clock.install();
  await fakeVoice(page);
  await page.goto(PAGES.about.id);
  await show(page, '<p>Satu.</p><p>Dua.</p>');
  const text = async () => (await said(page)).map((line) => line.split('|')[2]);
  await openPanel(page);
  await page.evaluate(() => (window.deaf = 1));
  await button(page, start).click();
  await expect(button(page, stop)).toBeVisible();
  // Five seconds and a fifth of one for each letter.
  await page.clock.fastForward(7000);
  await expect.poll(() => speech(page)).toBe('off');
  await expect(panel(page)).toBeHidden();
  expect(await text()).toEqual(['Satu.', 'Satu.', 'Dua.']);

  await openPanel(page);
  await page.evaluate(() => (window.deaf = 2));
  await button(page, start).click();
  await page.clock.fastForward(7000);
  await expect.poll(async () => (await text()).slice(3)).toEqual(['Satu.', 'Satu.']);
  await page.clock.fastForward(7000);
  await expect(panel(page).getByRole('status').getByText(speech_failed)).toBeVisible();
  expect(await speech(page)).toBe('off');
  await expect(page.locator('[data-spoken]')).toHaveCount(0);
});

test('a press on the icon of "Jeda" counts, also when the next piece begins before the finger is up', async ({ page }) => {
  await fakeVoice(page, { waits: true });
  await page.goto(PAGES.accessibility.id);
  // In the page itself the panel stays open while it is read.
  const inPage = page.locator('main .a11y-panel');
  await inPage.getByRole('button', { name: start }).click();
  await inPage.getByRole('button', { name: pause }).locator('svg').hover();
  await page.mouse.down();
  await finish(page);
  await expect.poll(async () => (await said(page)).length).toBe(2);
  await page.mouse.up();
  expect(await speech(page)).toBe('paused');
});

test('in the page itself the panel stays open, and the focus stays on its button', async ({ page }) => {
  await fakeVoice(page, { waits: true });
  await page.goto(PAGES.accessibility.id);
  const inPage = page.locator('main').getByRole('button');
  await inPage.filter({ hasText: start }).focus();
  await page.keyboard.press('Enter');
  await expect(inPage.filter({ hasText: pause })).toBeFocused();
  await inPage.filter({ hasText: stop }).focus();
  await page.keyboard.press('Enter');
  await expect(inPage.filter({ hasText: start })).toBeFocused();
  expect(await said(page)).toHaveLength(1);
});

test('the voice stops when the page is left', async ({ page }) => {
  await fakeVoice(page, { waits: true });
  await page.goto(PAGES.about.id);
  await listen(page);
  await page.evaluate(() => (speechSynthesis.cancel = () => sessionStorage.setItem('cancelled', 'yes')));
  await page.goto('/');
  expect(await page.evaluate(() => sessionStorage.getItem('cancelled'))).toBe('yes');
});
