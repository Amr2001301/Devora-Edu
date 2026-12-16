/**
 * Static guardrails for the non-negotiable rules in CLAUDE.md.
 * These read the source tree; they fail the build when a rule is broken.
 */
import { Prisma } from '@prisma/client';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ERROR_CODES } from '@devora/shared';
import { GLOBAL_MODELS, TENANT_MODELS } from './common/tenancy/tenant-models';
import { Errors } from './common/errors/errors';

const SRC = __dirname;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : [];
  });
}

const files = walk(SRC).filter((f) => !f.endsWith('.spec.ts'));
const rel = (f: string) => relative(SRC, f).replace(/\\/g, '/');
const read = (f: string) => readFileSync(f, 'utf8');

describe('architecture rules', () => {
  it('every model with centerId is in TENANT_MODELS, and every model is classified', () => {
    for (const model of Prisma.dmmf.datamodel.models) {
      const hasCenterId = model.fields.some((f) => f.name === 'centerId');
      if (hasCenterId) expect({ model: model.name, tenant: TENANT_MODELS.has(model.name) }).toEqual({ model: model.name, tenant: true });
      else expect({ model: model.name, global: GLOBAL_MODELS.has(model.name) }).toEqual({ model: model.name, global: true });
    }
    for (const name of TENANT_MODELS) {
      const model = Prisma.dmmf.datamodel.models.find((m) => m.name === name);
      expect(model?.fields.find((f) => f.name === 'centerId')?.isRequired).toBe(true);
    }
  });

  it('controllers never touch Prisma directly', () => {
    const offenders = files.filter((f) => f.endsWith('.controller.ts') && /prisma/i.test(read(f))).map(rel);
    expect(offenders).toEqual([]);
  });

  it('raw SQL is marked TENANT-SAFE', () => {
    const offenders: string[] = [];
    for (const f of files) {
      const lines = read(f).split('\n');
      lines.forEach((line, i) => {
        if (/\$(queryRaw|executeRaw)(Unsafe)?\b/.test(line) && !/^\s*(\*|\/\/)/.test(line)) {
          const window = lines.slice(Math.max(0, i - 3), i + 1).join('\n');
          if (!window.includes('TENANT-SAFE:')) offenders.push(`${rel(f)}:${i + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('only allow-listed files use withoutTenant()', () => {
    // Every entry here was reviewed: auth, platform admin, global-model reads with explicit filters.
    const allowed = new Set([
      'common/tenancy/tenant-context.ts',
      'common/tenancy/tenant.extension.ts', // only mentions it in error messages
      'common/auth/auth.guard.ts',
      'modules/auth/auth.service.ts',
      'modules/platform/platform.service.ts',
      'modules/members/members.service.ts', // global User lookup/creation; reset only for users of this center alone
      'modules/centers/centers.service.ts', // read the guard-verified Center row
    ]);
    const users = files.filter((f) => /withoutTenant\(/.test(read(f))).map(rel);
    expect(users.filter((f) => !allowed.has(f))).toEqual([]);
  });

  it('errors are thrown only through Errors.* (stable codes)', () => {
    const raw = /new\s+(HttpException|BadRequestException|UnauthorizedException|ForbiddenException|NotFoundException|ConflictException|InternalServerErrorException)\b/;
    const offenders = files.filter((f) => !rel(f).startsWith('common/errors/') && raw.test(read(f))).map(rel);
    expect(offenders).toEqual([]);
  });

  it('every Errors.* code is a known, translated error code', () => {
    const codes = Object.values(Errors).map((make) => make().code);
    const unknown = codes.filter((c) => !(ERROR_CODES as readonly string[]).includes(c));
    expect(unknown).toEqual([]);
  });

  it('no Float or Decimal columns (money is Int piasters)', () => {
    const offenders = Prisma.dmmf.datamodel.models.flatMap((m) =>
      m.fields.filter((f) => f.type === 'Float' || f.type === 'Decimal').map((f) => `${m.name}.${f.name}`),
    );
    expect(offenders).toEqual([]);
  });
});
