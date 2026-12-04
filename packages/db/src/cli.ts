import { existsSync, rmSync } from 'node:fs';
import { defaultDatabasePath, initializeDatabase } from './client';
import { seedDemo } from './seed';

const command = process.argv[2] ?? 'migrate';
const path = defaultDatabasePath();

if (command === 'reset') {
  for (const suffix of ['', '-wal', '-shm']) {
    const target = `${path}${suffix}`;
    if (existsSync(target)) rmSync(target);
  }
  console.log(`Removed database at ${path}`);
} else if (command === 'migrate') {
  initializeDatabase(path);
  console.log(`Migrated database at ${path}`);
} else if (command === 'seed') {
  const { db } = initializeDatabase(path);
  const result = seedDemo(db);
  console.log(result.seeded ? `Seeded demo project at ${path}` : 'Database already contains projects; seed skipped.');
} else {
  console.error(`Unknown command "${command}". Use migrate, seed or reset.`);
  process.exit(1);
}
