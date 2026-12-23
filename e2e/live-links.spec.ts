import { expect, type Page, test } from '@playwright/test';

const LIVE = process.env['LIVE_LINKS'] === '1';

/** Decision 278: no address has a default, so a run never reaches a stack that nobody named. */
function address(name: string): string {
  const value = process.env[name];
  if (LIVE && !value) throw new Error(`LIVE_LINKS=1 needs ${name}, the address of that app in the stack to test`);
  return value ?? '';
}

const WEB = address('LIVE_WEB_URL');

const TARGETS = [
  { testId: 'link-dashboard', app: address('LIVE_DASHBOARD_URL'), marker: '[data-area=occupancy]' },
  { testId: 'link-api-docs', app: address('LIVE_API_DOCS_URL'), marker: 'starlight-theme-select, .sl-banner, [data-testid=disclaimer]' },
  { testId: 'link-viewer', app: address('LIVE_VIEWER_URL'), marker: '.scene-slot' },
  // The admin sends a visitor to the sign-in page, with the way back to it.
  { testId: 'link-cms', app: address('LIVE_CMS_URL'), marker: 'form[action="/sign-in"]', signIn: true },
];

test.describe('live app links (LIVE_LINKS=1, compose web + dashboard + api-docs + viewer + cms + auth)', () => {
  test.skip(!LIVE, 'set LIVE_LINKS=1 and the LIVE_*_URL of a running stack');

  for (const { testId, app, marker, signIn } of TARGETS) {
    test(`${testId} opens the right app`, async ({ page }) => {
      await page.goto(WEB);
      const link = page.getByTestId(testId);
      // A page built for another stack would lead there.
      expect(new URL((await link.getAttribute('href'))!).origin).toBe(new URL(app).origin);
      await link.click();
      await page.waitForLoadState('domcontentloaded');
      // The apps take `?theme=&lang=` off their address (decision 144), so only the origin is compared.
      const landed = signIn ? new URL(page.url()).searchParams.get('return_to')! : page.url();
      expect(new URL(landed).origin).toBe(new URL(app).origin);
      await expect(page.locator(marker).first()).toBeAttached({ timeout: 15_000 });
    });
  }
});

test.describe('one choice of language and theme for every app (LIVE_LINKS=1, decision 580)', () => {
  test.skip(!LIVE, 'set LIVE_LINKS=1 and the LIVE_*_URL of a running stack');

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      // Without the station, which makes every step in the viewer slow on a machine without a graphics card.
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith('webgl') ? null : Reflect.apply(getContext, this, [type, ...rest]);
      } as typeof getContext;
      // What the page is when its body comes; before that nothing is painted.
      new MutationObserver((_, observer) => {
        if (!document.body) return;
        observer.disconnect();
        const { lang, dataset } = document.documentElement;
        Object.assign(window, { firstLook: `${lang} ${dataset['themePref'] ?? dataset['theme'] ?? 'system'}` });
      }).observe(document, { childList: true, subtree: true });
    });
  });

  // The look is there before the first paint: no need to wait for the pictures of a page.
  const open = (page: Page, url: string) => page.goto(url, { waitUntil: 'domcontentloaded' });

  async function shows(page: Page, look: string, where: string): Promise<void> {
    const now = () =>
      page
        .evaluate(() => {
          const { lang, dataset } = document.documentElement;
          const first = (window as unknown as { firstLook: string }).firstLook;
          return [first, `${lang} ${dataset['themePref'] ?? dataset['theme'] ?? 'system'}`];
        })
        // On its way from `/` to `/en/` (decision 581): asked again.
        .catch(() => []);
    // Soft: one run names every app that is wrong.
    await expect.configure({ soft: true }).poll(now, { message: where }).toEqual([look, look]);
    // The parameters of a link are used up.
    const { searchParams } = new URL(page.url());
    expect.soft([searchParams.has('theme'), searchParams.has('lang')], where).toEqual([false, false]);
  }

  /** The same two menus are in the header of every app. */
  async function choose(page: Page, menu: RegExp, item: RegExp): Promise<void> {
    await page.getByRole('button', { name: menu }).click();
    await page.getByRole('menuitemradio', { name: item }).click();
  }
  async function englishAndDark(page: Page): Promise<void> {
    await choose(page, /^(Bahasa|Language)\b/, /^English$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await choose(page, /^Theme\b/, /^Dark$/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  }

  test('chosen on the landing page: every app by its link and by its address, and the way to sign in', async ({ page }) => {
    await open(page, WEB);
    await shows(page, 'id system', 'a first visit');
    await englishAndDark(page);
    const home = page.url();
    for (const { testId, app } of TARGETS) {
      await open(page, home);
      await page.getByTestId(testId).click();
      await page.waitForURL((url) => url.origin !== new URL(WEB).origin, { waitUntil: 'domcontentloaded' });
      await shows(page, 'en dark', testId);
      await open(page, app);
      await shows(page, 'en dark', `${testId}, by its address`);
    }
    await open(page, TARGETS[0]!.app);
    await page.getByRole('link', { name: 'Sign in' }).first().click();
    await page.locator('form[action="/sign-in"]').waitFor();
    await shows(page, 'en dark', 'sign-in from the dashboard');
  });

  test('chosen in an app, then Back to the landing page: the next app by its link, and the first one again', async ({ page }) => {
    const [dashboard, , viewer] = TARGETS;
    await open(page, WEB);
    await page.getByTestId(dashboard!.testId).click();
    await page.waitForURL((url) => url.origin === new URL(dashboard!.app).origin, { waitUntil: 'domcontentloaded' });
    await englishAndDark(page);
    await page.goBack({ waitUntil: 'domcontentloaded' });
    // Back keeps the address, and here a language is an address.
    await shows(page, 'id dark', 'Back');
    await page.getByTestId(viewer!.testId).click();
    await page.waitForURL((url) => url.origin === new URL(viewer!.app).origin, { waitUntil: 'domcontentloaded' });
    await shows(page, 'en dark', viewer!.testId);
    await open(page, dashboard!.app);
    await shows(page, 'en dark', 'the dashboard again');
  });

  // The sign-in page follows when it loads (decision 588).
  for (const { testId, app } of [{ testId: 'the landing page', app: WEB }, ...TARGETS.filter(({ signIn }) => !signIn)]) {
    test(`an open tab (${testId}) takes over what is chosen in a second one, and its next link carries it`, async ({ page, context }) => {
      await open(page, app);
      await shows(page, 'id system', 'a first visit');
      const [dashboard, docs] = TARGETS;
      const second = await context.newPage();
      await open(second, app === dashboard!.app ? docs!.app : dashboard!.app);
      await englishAndDark(second);
      await second.close();
      // Playwright gives every tab the focus, so the event is made here.
      await page.evaluate(() => dispatchEvent(new Event('focus')));
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      const link = app === WEB ? page.getByTestId(dashboard!.testId) : page.locator('header a[href]').first();
      await link.click();
      await page.waitForURL((url) => url.origin !== new URL(app).origin, { waitUntil: 'domcontentloaded' });
      await shows(page, 'en dark', 'the next link');
    });
  }

  // Behind the link to the cms this is the sign-in page.
  for (const { testId, app } of TARGETS) {
    test(`chosen behind ${testId}: the landing page by the mark and by its address, and the other apps`, async ({ page }) => {
      await open(page, app);
      await englishAndDark(page);
      await page.locator('header a[href]').first().click();
      await page.waitForURL((url) => url.origin === new URL(WEB).origin && url.pathname === '/en/', { waitUntil: 'domcontentloaded' });
      await shows(page, 'en dark', 'the mark');
      await page.goto('about:blank');
      await open(page, WEB);
      await shows(page, 'en dark', 'the landing page by its address');
      for (const other of TARGETS) {
        await open(page, other.app);
        await shows(page, 'en dark', `${other.testId}, by its address`);
      }
    });
  }
});
