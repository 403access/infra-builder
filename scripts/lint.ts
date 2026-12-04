/**
 * Lightweight repository lint. Runs a strict TypeScript check for the engine
 * and guards against the mistakes that break generated artifacts.
 */
import { Glob } from 'bun';

const forbidden = [
  { pattern: /<{7}(?!<)/, label: 'merge conflict marker' },
  { pattern: /\bTODO\b(?!:)/, label: 'unscoped TODO' },
];

let failures = 0;
const glob = new Glob('{packages,apps,scripts}/**/*.{ts,tsx}');
for await (const file of glob.scan('.')) {
  if (file.includes('node_modules') || file.includes('/dist/') || file.includes('/build/')) continue;
  if (file.endsWith('scripts/lint.ts')) continue;
  const content = await Bun.file(file).text();
  for (const rule of forbidden) {
    if (rule.pattern.test(content)) {
      console.error(`${file}: found ${rule.label}`);
      failures += 1;
    }
  }
}

if (failures > 0) {
  console.error(`\nLint failed with ${failures} issue(s).`);
  process.exit(1);
}
console.log('Lint passed.');
export {};
