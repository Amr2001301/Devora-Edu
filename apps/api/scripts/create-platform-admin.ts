/**
 * Creates a Devora platform admin with a random one-time password.
 * Usage: pnpm --filter @devora/api seed:admin -- --email admin@devora.example --name "Admin Name"
 * The password is printed once; the admin must change it and set up 2FA on first login.
 */
import { PrismaClient } from '@prisma/client';
import { generateTemporaryPassword, hashPassword } from '../src/common/auth/password';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const email = arg('email')?.trim().toLowerCase();
  const name = arg('name')?.trim();
  if (!email || !name) throw new Error('Usage: --email <email> --name <name>');
  // Plain client (no tenant extension): User is a global model; explicit filter by email.
  const prisma = new PrismaClient();
  try {
    if (await prisma.user.findUnique({ where: { email } })) throw new Error(`User ${email} already exists`);
    const password = generateTemporaryPassword(16);
    await prisma.user.create({
      data: { email, name, isPlatformAdmin: true, mustChangePassword: true, passwordHash: await hashPassword(password) },
    });
    console.log(`Platform admin created: ${email}\nOne-time password: ${password}\n(Change it and set up 2FA on first login.)`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
