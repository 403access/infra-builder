import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const databasePath = fileURLToPath(new URL('../../apps/api/data/e2e.db', import.meta.url)).replace(/\\/g, '/');

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'bun run ../../apps/api/src/index.ts',
      url: 'http://127.0.0.1:3001/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        PORT: '3001',
        HOST: '127.0.0.1',
        SEED: 'true',
        INFRA_DB_PATH: databasePath,
        WEB_ORIGIN: 'http://localhost:5173',
      },
    },
    {
      command: 'bun run --cwd ../../apps/web dev',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { VITE_API_URL: 'http://localhost:3001' },
    },
    {
      command: 'bun run ../../scripts/build-and-serve-site.ts',
      url: 'http://localhost:4175/infra-builder/',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: { BASE_PATH: '/infra-builder/' },
    },
  ],
});
