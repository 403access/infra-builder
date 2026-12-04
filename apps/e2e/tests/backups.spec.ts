import { expect, test } from '@playwright/test';

test.describe('backup console', () => {
  test('shows providers and policies, then runs a backup', async ({ page }) => {
    await page.goto('/backups');
    await expect(page.getByRole('heading', { name: 'Backups' })).toBeVisible();

    await page.getByLabel('Project').selectOption('proj_acme');
    await expect(page.getByText('rsync Backup')).toBeVisible();
    await expect(page.getByText('restic Snapshot')).toBeVisible();
    await expect(page.getByText('nightly-rsync')).toBeVisible();
    await expect(page.getByText('offsite-restic')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Run history' })).toBeVisible();

    await page.getByRole('button', { name: 'Run now' }).first().click();
    await expect(page.getByRole('status').filter({ hasText: /Backup completed/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('success').first()).toBeVisible();
    await expect(page.getByText(/MB|GB/).first()).toBeVisible();
    await expect(page.getByText('nightly-rsync', { exact: true })).toBeVisible();
  });
});
