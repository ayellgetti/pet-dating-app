// Grants or revokes a staff role. Run on the server: there is deliberately no web route for this.
//   pnpm --filter @pet/api role grant someone@example.com MODERATOR
import { existsSync } from 'node:fs';

if (existsSync('../../.env')) process.loadEnvFile('../../.env');

const { prisma } = await import('../db');
const { StaffRole } = await import('../generated/prisma/client');
const { audit } = await import('../features/audit/audit');

async function run([command, email, role]: string[]) {
  const roles: string[] = Object.values(StaffRole);
  if ((command !== 'grant' && command !== 'revoke') || !email || !role || !roles.includes(role)) {
    throw new Error(`Usage: role <grant|revoke> <email> <${roles.join('|')}>`);
  }
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, status: true } });
  if (!user) throw new Error('No account uses that email.');
  if (command === 'grant' && user.status !== 'ACTIVE') throw new Error('Only a verified, active account can be given a role.');

  const staffRole = role as keyof typeof StaffRole;
  const changed = await prisma.$transaction(async (tx) => {
    const { count } =
      command === 'grant'
        ? await tx.roleAssignment.createMany({ data: [{ userId: user.id, role: staffRole }], skipDuplicates: true })
        : await tx.roleAssignment.deleteMany({ where: { userId: user.id, role: staffRole } });
    if (count) {
      await audit(tx, { actorId: null, action: `role.${command}`, targetType: 'user', targetId: user.id, metadata: { role } });
    }
    return count;
  });
  console.log(changed ? `Done: ${command} ${role}.` : 'Nothing to change.');
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
