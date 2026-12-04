/**
 * Builds the marketing site and documentation into ./site for GitHub Pages.
 *
 *   BASE_PATH=/infra-builder/ bun run build:site
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repoRoot = resolve(import.meta.dir, '..');
const siteDir = join(repoRoot, 'site');
const basePath = normalizeBase(process.env.BASE_PATH ?? '/infra-builder/');
const docsBaseUrl = `${basePath}docs/`;

console.log(`Building site with BASE_PATH=${basePath}`);

run(['bun', 'run', '--cwd', 'apps/marketing', 'build'], {
  BASE_PATH: basePath,
  SITE_URL: process.env.SITE_URL ?? 'https://403access.github.io',
});

run(['bun', 'run', '--cwd', 'apps/docs', 'build'], {
  BASE_PATH: basePath,
  DOCS_BASE_URL: docsBaseUrl,
  SITE_URL: process.env.SITE_URL ?? 'https://403access.github.io',
});

rmSync(siteDir, { recursive: true, force: true });
mkdirSync(siteDir, { recursive: true });
cpSync(join(repoRoot, 'apps', 'marketing', 'dist'), siteDir, { recursive: true });
cpSync(join(repoRoot, 'apps', 'docs', 'build'), join(siteDir, 'docs'), { recursive: true });
writeFileSync(join(siteDir, '.nojekyll'), '');

if (!existsSync(join(siteDir, 'index.html')) || !existsSync(join(siteDir, 'docs', 'index.html'))) {
  console.error('Build finished but expected entrypoints are missing.');
  process.exit(1);
}

console.log(`\nSite ready at ${siteDir}`);
console.log(`  /        marketing`);
console.log(`  /docs/   documentation`);
console.log('Preview with: bun run preview');

function normalizeBase(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '/') return '/';
  return `/${trimmed.replace(/^\/+|\/+$/g, '')}/`;
}

function run(command: string[], env: Record<string, string>) {
  console.log(`\n▸ ${command.join(' ')}`);
  const result = Bun.spawnSync(command, {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  if (result.exitCode !== 0) {
    console.error(`Command failed: ${command.join(' ')}`);
    process.exit(result.exitCode ?? 1);
  }
}

export {};
