import { expect, test } from '@playwright/test';

async function connect(page: import('@playwright/test').Page, sourceLabel: string, targetLabel: string) {
  const source = page.getByTestId(`node-${sourceLabel}`).locator('.react-flow__handle.source').first();
  const target = page.getByTestId(`node-${targetLabel}`).locator('.react-flow__handle.target').first();
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) throw new Error('Handles are not visible');
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 12 });
  await page.mouse.up();
}

test.describe('visual builder journey', () => {
  test('creates a project, designs, simulates, compiles and reloads', async ({ page }) => {
    const projectName = `E2E Checkout ${Date.now()}`;
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();

    await page.getByRole('button', { name: 'New project' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Name').fill(projectName);
    await dialog.getByLabel('Description').fill('End-to-end verification stack');
    await dialog.getByLabel('Environment').selectOption('staging');
    await dialog.getByRole('button', { name: 'Create project' }).click();

    await page.waitForURL(/\/projects\/proj_/);
    await expect(page.getByRole('heading', { name: projectName })).toBeVisible();
    await expect(page.getByTestId('canvas')).toBeVisible();

    // Click-to-add ensures the canvas is keyboard/mouse accessible.
    await page.getByTestId('palette-docker.service').click();
    await page.getByLabel('Name').fill('checkout-api');
    await page.getByLabel('Image').fill('ghcr.io/acme/checkout:1.2.3');
    await page.getByLabel('Container port').fill('8080');
    await page.getByLabel('Health check command').fill('curl -fsS http://localhost:8080/healthz');

    // Drag & drop from the palette must create a component too.
    const before = await page.locator('.react-flow__node').count();
    await page.getByTestId('palette-database.postgres').dragTo(page.getByTestId('canvas'), {
      targetPosition: { x: 430, y: 90 },
    });
    await expect(page.locator('.react-flow__node')).toHaveCount(before + 1);
    await page.getByLabel('Password').fill('a-very-strong-random-password-42');

    // Add an edge proxy and connect it to the service using handles.
    await page.getByTestId('palette-proxy.nginx').click();
    await page.getByLabel('Server name').fill('checkout.example.com');
    await connect(page, 'nginx Proxy', 'checkout-api');
    await expect(page.locator('.react-flow__edge')).toHaveCount(1);

    // Simulate.
    await page.getByRole('button', { name: 'Simulate' }).first().click();
    await expect(page.getByRole('status').filter({ hasText: /readiness/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Production ready')).toBeVisible();

    // Compile and inspect the generated Compose file.
    await page.getByRole('button', { name: 'Compile' }).first().click();
    await expect(page.getByRole('button', { name: /Artifacts/ })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: /Artifacts/ }).click();
    await page.getByRole('button', { name: 'docker-compose.yml' }).click();
    await expect(page.locator('pre')).toContainText('ghcr.io/acme/checkout:1.2.3');
    await page.getByRole('button', { name: 'nginx/nginx.conf' }).click();
    await expect(page.locator('pre')).toContainText('server_name checkout.example.com;');

    // Autosave + reload persists the graph.
    await page.waitForTimeout(1800);
    await page.reload();
    await expect(page.getByTestId('canvas')).toBeVisible();
    await expect(page.getByText('checkout-api')).toBeVisible();
    await page.getByTestId('node-nginx Proxy').click();
    await expect(page.getByLabel('Server name')).toHaveValue('checkout.example.com');
  });
});
