import { expect, test } from '@playwright/test';
import { skipSplash } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
});

test('all landing sections are present', async ({ page }) => {
  for (const id of ['what', 'why', 'how', 'architecture', 'facts', 'links']) {
    await expect(page.locator(`#${id}`), id).toBeVisible();
  }
});

test('app links use the local defaults and open in the same tab', async ({ page }) => {
  const expected = {
    'link-dashboard': 'http://localhost:5173',
    'link-viewer': 'http://localhost:5174',
    'link-api-docs': 'http://localhost:4322',
  };
  for (const [testid, href] of Object.entries(expected)) {
    const link = page.getByTestId(testid);
    await expect(link).toHaveAttribute('href', href);
    await expect(link).not.toHaveAttribute('target', /.+/);
  }
});

test('architecture diagram has 8 nodes, a labelled role and a flow list', async ({ page }) => {
  const diagram = page.getByTestId('arch-diagram');
  await expect(diagram).toHaveAttribute('role', 'img');
  await expect(diagram).toHaveAttribute('aria-label', /Diagram arsitektur/);
  await expect(page.getByTestId('arch-node')).toHaveCount(8);
  await expect(page.getByTestId('arch-flow').locator('li')).toHaveCount(12);
});

test('every station fact row has a public MRT Jakarta source and accessed date', async ({ page }) => {
  const rows = page.locator('#facts [data-testid=fact-row]');
  expect(await rows.count()).toBeGreaterThanOrEqual(10);
  for (const row of await rows.all()) {
    await expect(row.locator('a[href^="https://www.jakartamrt.co.id/"]')).toHaveCount(1);
    await expect(row).toContainText('19 Nov 2026');
  }
  await expect(page.locator('#facts')).not.toContainText(/metromini|tentang stasiun/i);
});

test('English toggle changes section titles and facts text', async ({ page }) => {
  await expect(page.locator('#what h2')).toHaveText('Apa ini', { useInnerText: true });
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.locator('#what h2')).toHaveText('What it is', { useInnerText: true });
  await expect(page.locator('#architecture h2')).toHaveText('Architecture', { useInnerText: true });
  await expect(page.locator('#facts')).toContainText('owner capture of the public page');
  await expect(page.getByTestId('arch-diagram')).toHaveAttribute('aria-label', /Architecture diagram/);
});

test('page has no horizontal overflow', async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
