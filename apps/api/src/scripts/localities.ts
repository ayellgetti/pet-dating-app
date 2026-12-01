// Loads a reviewed locality list.
//   pnpm --filter @pet/api localities path/to/list.csv
// Local development only, to try the app before a list is approved:
//   NODE_ENV=development pnpm --filter @pet/api localities docs/22-launch-localities-draft.csv --include-unapproved
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

if (existsSync('../../.env')) process.loadEnvFile('../../.env');

const { prisma } = await import('../db');
const { importLocalities } = await import('../features/localities/import');

try {
  const args = process.argv.slice(2);
  const includeUnapproved = args.includes('--include-unapproved');
  const [file, ...extra] = args.filter((a) => a !== '--include-unapproved');
  if (!file || extra.length) throw new Error('Usage: localities <file.csv> [--include-unapproved]');
  if (includeUnapproved && process.env.NODE_ENV !== 'development') {
    throw new Error('--include-unapproved works only with NODE_ENV=development.');
  }
  // pnpm runs scripts inside the package, so paths are read from where the command was typed.
  const text = readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), file), 'utf8');
  const { added, updated, switchedOff, notImported } = await importLocalities(prisma, text, { includeUnapproved });
  console.log(`Added ${added}, updated ${updated}, switched off ${switchedOff}. ${notImported} rows were not imported.`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
