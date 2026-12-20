import { expect, test } from '@playwright/test';
import { skipSplash } from './helpers';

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
      await skipSplash(page);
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
