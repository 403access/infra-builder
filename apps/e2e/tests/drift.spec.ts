import { expect, test } from '@playwright/test';

test.describe('infrastructure drift', () => {
  test('discovers a simulated host and shows the configured-versus-deployed diff', async ({ page }) => {
    await page.goto('/instances');
    await expect(page.getByRole('heading', { name: 'Instances' })).toBeVisible();
    await page.getByRole('link', { name: /itwrepo/ }).click();
    await page.waitForURL(/\/instances\/inst_itwrepo/);

    await page.getByRole('tab', { name: /Drift/ }).click();
    await expect(page.getByText('Infrastructure drift')).toBeVisible();

    await page.getByRole('button', { name: 'Run discovery' }).first().click();
    await expect(page.getByTestId('drift-report')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('drift detected').first()).toBeVisible();
    await expect(page.getByTestId('drift-change').first()).toBeVisible();
    await expect(page.getByText(/Undeclared container/)).toBeVisible();
    await expect(page.getByText(/Image drift|Unexpected state/).first()).toBeVisible();
  });

  test('pre-fills the discovery connection from the project server', async ({ page }) => {
    await page.goto('/projects/proj_itw_dev');
    await expect(page.getByRole('heading', { name: 'IT Works - Dev Infrastructure' })).toBeVisible();
    await page.getByRole('button', { name: 'Discover' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Host')).toHaveValue('172.18.52.11');
    await expect(dialog.getByText(/read-only/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).first().click();
  });
});
