import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { loadEnv } from './config/env';
import { PrismaModule } from './common/prisma/prisma.module';
import { AuditModule } from './common/audit/audit.module';
import { AuthGuard } from './common/auth/auth.guard';
import { AuthCoreModule } from './common/auth/auth-core.module';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';
import { RequestContextMiddleware } from './common/tenancy/request-context.middleware';
import { AuthModule } from './modules/auth/auth.module';
import { MembersModule } from './modules/members/members.module';
import { CentersModule } from './modules/centers/centers.module';
import { BranchesModule } from './modules/branches/branches.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { StudentsModule } from './modules/students/students.module';
import { GroupsModule } from './modules/groups/groups.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { BillingModule } from './modules/billing/billing.module';
import { FinanceModule } from './modules/finance/finance.module';
import { CashModule } from './modules/cash/cash.module';
import { PlatformModule } from './modules/platform/platform.module';
import { HealthController } from './modules/health/health.controller';

@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({ secret: loadEnv().JWT_ACCESS_SECRET, signOptions: { algorithm: 'HS256' } }),
    }),
    ThrottlerModule.forRootAsync({
      useFactory: () => [{ name: 'default', ttl: 60_000, limit: loadEnv().RATE_LIMIT_PER_MINUTE }],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthCoreModule,
    AuditModule,
    AuthModule,
    MembersModule,
    CentersModule,
    BranchesModule,
    RoomsModule,
    StudentsModule,
    GroupsModule,
    NotificationsModule,
    AttendanceModule,
    BillingModule,
    FinanceModule,
    CashModule,
    PlatformModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Order matters: rate limit first, then authentication/authorization (default deny).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
