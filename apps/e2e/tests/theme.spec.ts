import { expect, test } from '@playwright/test';

const site = 'http://localhost:4175/infra-builder/';
const docs = 'http://localhost:4175/infra-builder/docs/';

test.describe('theme switching', () => {
  test('app toggles light mode and persists it', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('infra-builder-theme')) {
        localStorage.setItem('infra-builder-theme', 'dark');
      }
    });
    await page.goto('/');
    const html = page.locator('html');
    await expect(html).toHaveClass(/dark/);
    await expect(page.getByRole('button', { name: 'Switch to light theme' })).toBeVisible();

    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(html).not.toHaveClass(/dark/);
    await expect(html).toHaveClass(/light/);
    expect(await page.evaluate(() => localStorage.getItem('infra-builder-theme'))).toBe('light');
    await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();

    await page.reload();
    await expect(html).not.toHaveClass(/dark/);
    await expect(html).toHaveClass(/light/);
    await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
  });

  test('marketing site toggles light mode', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('infra-builder-theme', 'dark'));
    await page.goto(site);
    const html = page.locator('html');
    await expect(html).toHaveClass(/dark/);

    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(html).not.toHaveClass(/dark/);
    await expect(html).toHaveClass(/light/);
    await expect(page.getByRole('heading', { name: /Infrastructure you can see/ })).toBeVisible();
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).not.toBe('rgb(6, 11, 19)');
  });

  test('docs sites switch between dark and light mode', async ({ page }) => {
    await page.goto(docs);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'dark');

    const toggle = page.getByRole('button', { name: /Switch between dark and light mode/i }).first();
    await toggle.click();
    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('heading', { level: 1, name: 'Infra Builder' })).toBeVisible();

    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'light');
  });
});
