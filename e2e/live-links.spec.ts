import { expect, test } from '@playwright/test';
import { skipSplash } from './helpers';

const LIVE = process.env['LIVE_LINKS'] === '1';
const WEB = process.env['LIVE_WEB_URL'] ?? 'http://localhost:4321';

const TARGETS = [
  { testId: 'link-dashboard', marker: '[data-area=facilities]' },
  { testId: 'link-api-docs', marker: 'starlight-theme-select, .sl-banner, [data-testid=disclaimer]' },
  { testId: 'link-viewer', marker: '.scene-slot' },
];

test.describe('live app links (LIVE_LINKS=1, compose web + dashboard + api-docs + viewer)', () => {
  test.skip(!LIVE, 'set LIVE_LINKS=1 with the compose stack running');

  for (const { testId, marker } of TARGETS) {
    test(`${testId} opens the right app`, async ({ page }) => {
      await skipSplash(page);
      await page.goto(WEB);
      const link = page.getByTestId(testId);
      const href = await link.getAttribute('href');
      await link.click();
      await page.waitForLoadState('domcontentloaded');
      expect(page.url().startsWith(href ?? '')).toBe(true);
      await expect(page.locator(marker).first()).toBeAttached({ timeout: 15_000 });
    });
  }
});
