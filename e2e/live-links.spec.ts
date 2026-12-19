import { expect, test } from '@playwright/test';
import { skipSplash } from './helpers';

const LIVE = process.env['LIVE_LINKS'] === '1';
const WEB = process.env['LIVE_WEB_URL'] ?? 'http://localhost:4321';

const TARGETS = [
  { testId: 'link-dashboard', marker: '[data-area=occupancy]' },
  { testId: 'link-api-docs', marker: 'starlight-theme-select, .sl-banner, [data-testid=disclaimer]' },
  { testId: 'link-viewer', marker: '.scene-slot' },
  // The admin sends a visitor to the sign-in page, with the way back to it.
  { testId: 'link-cms', marker: 'form[action="/sign-in"]', signIn: true },
];

test.describe('live app links (LIVE_LINKS=1, compose web + dashboard + api-docs + viewer + cms + auth)', () => {
  test.skip(!LIVE, 'set LIVE_LINKS=1 with the compose stack running');

  for (const { testId, marker, signIn } of TARGETS) {
    test(`${testId} opens the right app`, async ({ page }) => {
      await skipSplash(page);
      await page.goto(WEB);
      const link = page.getByTestId(testId);
      const href = await link.getAttribute('href');
      await link.click();
      await page.waitForLoadState('domcontentloaded');
      // The apps take `?theme=&lang=` off their address (decision 144), so only the origin is compared.
      const landed = signIn ? new URL(page.url()).searchParams.get('return_to')! : page.url();
      expect(new URL(landed).origin).toBe(new URL(href!).origin);
      await expect(page.locator(marker).first()).toBeAttached({ timeout: 15_000 });
    });
  }
});
