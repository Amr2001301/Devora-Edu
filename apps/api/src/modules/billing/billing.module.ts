import { Module } from '@nestjs/common';
import { BillingJob } from './billing.job';
import { BillingService } from './billing.service';

@Module({ providers: [BillingService, BillingJob], exports: [BillingService] })
export class BillingModule {}
