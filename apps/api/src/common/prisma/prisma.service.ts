import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { tenantExtension } from '../tenancy/tenant.extension';

export function createPrismaClient() {
  return new PrismaClient().$extends(tenantExtension);
}

export type AppPrismaClient = ReturnType<typeof createPrismaClient>;
/** Client available inside `prisma.$transaction(async (tx) => ...)`. */
export type TxClient = Parameters<Parameters<AppPrismaClient['$transaction']>[0]>[0];

/**
 * Injectable wrapper exposing the tenant-enforcing client as `.db`.
 * Raw SQL ($queryRaw/$executeRaw) bypasses the extension: it must filter centerId
 * manually and carry a `// TENANT-SAFE:` comment (checked by a unit test).
 */
@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly db: AppPrismaClient = createPrismaClient();

  async onModuleInit(): Promise<void> {
    await this.db.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.db.$disconnect();
  }
}
