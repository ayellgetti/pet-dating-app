// Loads demo owners into a development database on this machine.
//   pnpm --filter @pet/api demo
import { existsSync } from 'node:fs';

if (existsSync('../../.env')) process.loadEnvFile('../../.env');

const { prisma } = await import('../db');
const { seedDemo, DEMO_OWNERS } = await import('../features/demo/seed');

try {
  console.log(
    (await seedDemo()) === 'loaded'
      ? `Loaded ${DEMO_OWNERS.length} demo owners and one staff account. Sign-in details: docs/23-demo-accounts.md`
      : 'Demo accounts are already there. Nothing was changed.',
  );
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
