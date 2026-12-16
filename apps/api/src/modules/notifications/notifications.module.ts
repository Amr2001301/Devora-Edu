import { Module } from '@nestjs/common';
import { MockNotificationChannel, NOTIFICATION_CHANNEL } from './notification-channel';
import { NotificationsJob } from './notifications.job';
import { NotificationsService } from './notifications.service';

@Module({
  // Only the mock channel exists until real push credentials are provided (NOTIFICATION_CHANNEL=mock).
  providers: [{ provide: NOTIFICATION_CHANNEL, useClass: MockNotificationChannel }, NotificationsService, NotificationsJob],
  exports: [NotificationsService, NOTIFICATION_CHANNEL],
})
export class NotificationsModule {}
