import type { Config } from 'drizzle-kit';

export default {
  dialect: 'sqlite',
  schema: './src/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.INFRA_DB_PATH ?? '../../apps/api/data/infra.db',
  },
  strict: true,
  verbose: true,
} satisfies Config;
