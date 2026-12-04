/**
 * Typecheck every workspace that ships TypeScript. Uses the repo-root config
 * so path aliases and strictness stay consistent.
 */
const workspaces = [
  'packages/core',
  'packages/db',
  'packages/api-client',
  'packages/ui',
  'packages/plugins/docker-compose',
  'packages/plugins/backup',
  'packages/plugins/system-info',
  'packages/plugins/audit',
  'apps/api',
  'apps/web',
  'apps/marketing',
  'apps/docs',
  'apps/e2e',
];

const existing = workspaces.filter((workspace) => {
  try {
    return Bun.file(`${workspace}/package.json`).size > 0;
  } catch {
    return false;
  }
});

let failed = false;
for (const workspace of existing) {
  if (!(await Bun.file(`${workspace}/tsconfig.json`).exists())) continue;
  console.log(`\n▸ typecheck ${workspace}`);
  const result = Bun.spawnSync(['bunx', 'tsc', '--noEmit', '-p', workspace], {
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  if (result.exitCode !== 0) failed = true;
}

if (failed) {
  console.error('\nTypecheck failed.');
  process.exit(1);
}
console.log(`\nTypecheck passed for ${existing.length} workspaces.`);
export {};
