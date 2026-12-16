import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { loadEnv } from '../../config/env';
import { PrismaService } from '../../common/prisma/prisma.service';
import { runExclusive } from '../../common/jobs/advisory-lock';
import { NotificationsService } from './notifications.service';

const JOB = 'notifications.dispatch';

/** Every minute, one API instance (advisory lock) sends the due guardian notifications. */
@Injectable()
export class NotificationsJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly registry: SchedulerRegistry,
  ) {}

  onModuleInit(): void {
    if (!loadEnv().JOBS_ENABLED) return;
    this.registry.addInterval(JOB, setInterval(() => void this.tick(), 60_000));
  }

  onModuleDestroy(): void {
    if (this.registry.doesExist('interval', JOB)) this.registry.deleteInterval(JOB);
  }

  async tick(): Promise<void> {
    try {
      const r = await runExclusive(this.prisma.db, JOB, () => this.notifications.dispatchDue());
      if (r.ran && (r.result.sent || r.result.failed)) this.logger.log(`absence notices: ${r.result.sent} sent, ${r.result.failed} failed`);
    } catch (e) {
      this.logger.error(`notifications job failed: ${(e as Error).message}`);
    }
  }
}
