/**
 * Builds the combined marketing/docs site and serves it for Playwright smoke
 * tests. Used as a webServer command in apps/e2e/playwright.config.ts.
 */
process.env.BASE_PATH = process.env.BASE_PATH ?? '/infra-builder/';
await import('./build-site.ts');
await import('./serve-site.ts');
export {};
