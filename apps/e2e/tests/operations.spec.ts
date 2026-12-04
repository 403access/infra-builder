import { expect, test } from '@playwright/test';

test.describe('operations console', () => {
  test('registers an instance, streams telemetry and runs an action', async ({ page }) => {
    const name = `Ops ${Date.now()}`;
    await page.goto('/instances');
    await expect(page.getByRole('heading', { name: 'Instances' })).toBeVisible();

    await page.getByRole('button', { name: 'New instance' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel('Project').selectOption({ index: 1 });
    await dialog.getByRole('button', { name: 'Register instance' }).click();

    await page.waitForURL(/\/instances\/inst_/);
    await expect(page.getByRole('heading', { name })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/health \d+%/)).toBeVisible();
    await expect(page.getByText(/telemetry live|connecting/)).toBeVisible();

    // Realtime health arrives over SSE.
    await page.getByRole('tab', { name: /Containers/ }).click();
    await expect(page.locator('[data-testid^="container-"]').first()).toBeVisible({ timeout: 15_000 });

    // Realtime logs arrive over SSE.
    await page.getByRole('tab', { name: 'Logs' }).click();
    await expect(page.getByText(/request completed|health check passed|cache hit ratio/).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('streaming')).toBeVisible();

    // Restart a container and observe the action result.
    await page.getByRole('tab', { name: /Containers/ }).click();
    await page.locator('[data-testid^="container-"]').first().getByRole('button', { name: /^Restart / }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Action completed' })).toBeVisible({ timeout: 15_000 });

    // Dangerous actions require explicit confirmation.
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Stop container' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Simulated stop/ })).toBeVisible({ timeout: 15_000 });

    await page.goto('/instances');
    await expect(page.getByText(name)).toBeVisible();
  });
});
