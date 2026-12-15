import { Prisma } from '@prisma/client';
import { getContext } from './tenant-context';
import { APPEND_ONLY_MODELS, NO_HARD_DELETE_MODELS, TENANT_MODELS } from './tenant-models';

export class TenantViolationError extends Error {
  constructor(message: string) {
    super(`[tenant] ${message}`);
    this.name = 'TenantViolationError';
  }
}

type Args = Record<string, any>;

const WHERE_OPS = new Set([
  'findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany',
  'count', 'aggregate', 'groupBy',
  'update', 'updateMany', 'updateManyAndReturn',
  'delete', 'deleteMany',
]);
const CREATE_OPS = new Set(['create', 'createMany', 'createManyAndReturn']);
const UPDATE_OPS = new Set(['update', 'updateMany', 'updateManyAndReturn', 'upsert']);
const DELETE_OPS = new Set(['delete', 'deleteMany']);

/** model -> relation field -> related model name (from the Prisma DMMF). */
const relationTypes: Map<string, Map<string, string>> = (() => {
  const map = new Map<string, Map<string, string>>();
  for (const model of Prisma.dmmf.datamodel.models) {
    map.set(model.name, new Map(model.fields.filter((f) => f.kind === 'object').map((f) => [f.name, f.type])));
  }
  return map;
})();

function scopeWhere(where: Args | undefined, centerId: string, model: string): Args {
  if (where && 'centerId' in where && where.centerId !== centerId) {
    throw new TenantViolationError(`${model}: query filters on a different centerId`);
  }
  return { ...(where ?? {}), centerId };
}

function scopeCreateData(data: Args, centerId: string, model: string): Args {
  if ('center' in data) throw new TenantViolationError(`${model}: use the centerId scalar, not a center relation`);
  if (data.centerId !== undefined && data.centerId !== centerId) {
    throw new TenantViolationError(`${model}: create with a different centerId`);
  }
  return { ...data, centerId };
}

function assertNoCenterChange(data: Args | undefined, centerId: string, model: string): void {
  if (!data) return;
  if ('center' in data) throw new TenantViolationError(`${model}: center relation cannot be changed`);
  if (data.centerId !== undefined && data.centerId !== centerId) {
    throw new TenantViolationError(`${model}: centerId cannot be changed`);
  }
}

/**
 * A global (non-tenant) model must not reach tenant rows through a relation outside
 * withoutTenant(): those rows would not be filtered by center. Checks include/select trees
 * recursively (a tenant row reached from a tenant row is safe thanks to composite FKs).
 */
function assertNoTenantRelations(model: string, args: Args, path = model): void {
  const fields = relationTypes.get(model);
  if (!fields?.size || !args || typeof args !== 'object') return;
  const isGlobal = !TENANT_MODELS.has(model);
  const check = (field: string) => {
    const target = fields.get(field);
    if (target && isGlobal && TENANT_MODELS.has(target)) {
      throw new TenantViolationError(`${path}.${field}: tenant relation reached from a global model; use withoutTenant() with explicit filtering`);
    }
    return target;
  };
  for (const key of ['include', 'select']) {
    const tree = args[key];
    if (!tree || typeof tree !== 'object') continue;
    for (const [field, value] of Object.entries(tree)) {
      const target = check(field);
      if (target && value && typeof value === 'object') assertNoTenantRelations(target, value as Args, `${path}.${field}`);
    }
  }
  if (isGlobal) {
    for (const key of ['data', 'create', 'update', 'where']) {
      const value = args[key];
      if (value && typeof value === 'object') for (const field of Object.keys(value)) check(field);
    }
  }
}

/**
 * Enforces tenant isolation on every Prisma query:
 * - tenant models: centerId is injected into where/data; no center in context => throw.
 * - append-only / financial models: forbidden update/delete operations => throw (even in withoutTenant).
 * - global models: may not touch tenant relations unless in withoutTenant().
 */
export const tenantExtension = Prisma.defineExtension({
  name: 'tenant-isolation',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const a = (args ?? {}) as Args;

        if (APPEND_ONLY_MODELS.has(model) && (UPDATE_OPS.has(operation) || DELETE_OPS.has(operation))) {
          throw new TenantViolationError(`${model} is append-only (${operation} forbidden)`);
        }
        if (NO_HARD_DELETE_MODELS.has(model) && DELETE_OPS.has(operation)) {
          throw new TenantViolationError(`${model} cannot be hard-deleted; void it instead`);
        }

        const ctx = getContext();
        if (ctx?.bypassTenant) return query(args);

        assertNoTenantRelations(model, a);
        if (!TENANT_MODELS.has(model)) return query(args);

        const centerId = ctx?.centerId;
        if (!centerId) throw new TenantViolationError(`${model}.${operation} without a center in context`);

        if (WHERE_OPS.has(operation)) {
          a.where = scopeWhere(a.where, centerId, model);
          if (UPDATE_OPS.has(operation)) assertNoCenterChange(a.data, centerId, model);
          return query(a);
        }
        if (CREATE_OPS.has(operation)) {
          a.data = Array.isArray(a.data)
            ? a.data.map((d: Args) => scopeCreateData(d, centerId, model))
            : scopeCreateData(a.data, centerId, model);
          return query(a);
        }
        if (operation === 'upsert') {
          a.where = scopeWhere(a.where, centerId, model);
          a.create = scopeCreateData(a.create, centerId, model);
          assertNoCenterChange(a.update, centerId, model);
          return query(a);
        }
        throw new TenantViolationError(`${model}.${operation} is not supported on tenant models`);
      },
    },
  },
});
