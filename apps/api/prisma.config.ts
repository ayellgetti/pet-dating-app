import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Real env vars win: loadEnvFile does not override values that are already set.
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
