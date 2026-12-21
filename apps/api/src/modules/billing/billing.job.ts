import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { loadEnv } from '../../config/env';
import { PrismaService } from '../../common/prisma/prisma.service';
import { runExclusive } from '../../common/jobs/advisory-lock';
import { BillingService } from './billing.service';

const JOB = 'billing.monthly';

/** Hourly (and at start-up), one API instance (advisory lock) makes sure this month's charges exist. */
@Injectable()
export class BillingJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BillingJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly registry: SchedulerRegistry,
  ) {}

  onModuleInit(): void {
    if (!loadEnv().JOBS_ENABLED) return;
    this.registry.addInterval(JOB, setInterval(() => void this.tick(), 3_600_000));
    setTimeout(() => void this.tick(), 10_000).unref();
  }

  onModuleDestroy(): void {
    if (this.registry.doesExist('interval', JOB)) this.registry.deleteInterval(JOB);
  }

  async tick(): Promise<void> {
    try {
      const r = await runExclusive(this.prisma.db, JOB, () => this.billing.ensureCurrentMonth());
      if (r.ran && r.result) this.logger.log(`monthly charges: ${r.result} created`);
    } catch (e) {
      this.logger.error(`billing job failed: ${(e as Error).message}`);
    }
  }
}
