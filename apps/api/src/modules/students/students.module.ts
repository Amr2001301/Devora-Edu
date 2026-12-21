import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { GuardiansController, StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Module({ imports: [BillingModule], controllers: [StudentsController, GuardiansController], providers: [StudentsService] })
export class StudentsModule {}
