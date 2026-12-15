import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { getContext } from '../tenancy/tenant-context';
import type { TxClient } from '../prisma/prisma.service';

export interface AuditEntry {
  action: string;
  entity: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
}

const SECRET_KEYS = new Set(['passwordHash', 'totpSecretEnc', 'refreshTokenHash', 'temporaryPassword']);

function redact(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(
    JSON.stringify(value, (key, v) => (SECRET_KEYS.has(key) ? '[redacted]' : v)),
  ) as Prisma.InputJsonValue;
}

/**
 * Writes an append-only audit record in the caller's transaction, scoped to the current
 * center (via the tenant extension). Every financial mutation must call this.
 */
@Injectable()
export class AuditService {
  async log(tx: TxClient, entry: AuditEntry): Promise<void> {
    const ctx = getContext();
    await tx.auditLog.create({
      data: {
        centerId: ctx?.centerId as string,
        actorUserId: ctx?.userId ?? null,
        ip: ctx?.ip ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        before: redact(entry.before),
        after: redact(entry.after),
      },
    });
  }
}
