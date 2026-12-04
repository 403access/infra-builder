import { expect, test } from '@playwright/test';

const site = 'http://localhost:4175/infra-builder/';

test.describe('marketing site', () => {
  test('presents the product and links to documentation', async ({ page }) => {
    await page.goto(site);
    await expect(page.getByRole('heading', { name: /Infrastructure you can see/ })).toBeVisible();
    await expect(page.getByText('Files you would have written anyway.')).toBeVisible();
    await expect(page.getByText('Plugin system')).toBeVisible();
    await expect(page.getByText('Docker Compose').first()).toBeVisible();

    const docsLinks = page.getByRole('link', { name: /Read the docs|Get started/i });
    await expect(docsLinks.first()).toBeVisible();
    const href = await docsLinks.first().getAttribute('href');
    expect(href).toContain('/infra-builder/docs/');

    await expect(page.getByText('No trackers. No cookies. No account.')).toBeVisible();
  });
});
