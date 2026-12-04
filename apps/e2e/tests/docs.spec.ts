import { expect, test } from '@playwright/test';

const docs = 'http://localhost:4175/infra-builder/docs/';

test.describe('documentation site', () => {
  test('serves the docs with working navigation', async ({ page }) => {
    await page.goto(docs);
    await expect(page.getByRole('heading', { level: 1, name: 'Infra Builder' })).toBeVisible();
    await expect(page.getByText('Design infrastructure on a canvas.').first()).toBeVisible();

    await page.getByRole('link', { name: 'Plugin SDK', exact: true }).first().click();
    await expect(page).toHaveURL(/\/plugin-sdk/);
    await expect(page.getByRole('heading', { level: 1, name: 'Plugin SDK' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /The plugin object/ })).toBeVisible();

    await page.goto(`${docs}api-reference/`);
    await expect(page.getByRole('heading', { level: 1, name: 'API Reference' })).toBeVisible();
    await expect(page.getByText('/instances/:id/health/stream', { exact: true })).toBeVisible();

    await page.goto(`${docs}roadmap/`);
    await expect(page.getByRole('heading', { level: 1, name: 'High-Level Roadmap' })).toBeVisible();
    await expect(page.getByText('Foundation & Plugin Platform').first()).toBeVisible();
  });
});
