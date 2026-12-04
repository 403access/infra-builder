import { expect, test } from '@playwright/test';

test.describe('audit console', () => {
  test('runs a system audit, filters findings and keeps history', async ({ page }) => {
    await page.goto('/audits');
    await expect(page.getByRole('heading', { name: 'Audits' })).toBeVisible();

    await page.getByLabel('Project').selectOption('proj_acme');
    await page.getByLabel('Audit target').selectOption('inst_prod_eu');
    await page.getByRole('button', { name: 'Run audit' }).click();

    await expect(page.getByRole('status').filter({ hasText: /Audit completed/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Audit score')).toBeVisible();
    await expect(page.getByText('Weak database password')).toBeVisible();
    await expect(page.getByText('World-writable path')).toBeVisible();
    await expect(page.getByText(/includes \d+ system facts/)).toBeVisible();

    await page.getByRole('button', { name: /^high/i }).click();
    await expect(page.getByText('Weak database password')).toBeVisible();
    await expect(page.getByText('World-writable path')).toHaveCount(0);

    await page.getByRole('button', { name: /^all/i }).click();
    await expect(page.getByText('Audit history')).toBeVisible();
    await expect(page.locator('aside').getByRole('button').first()).toBeVisible();
  });
});
