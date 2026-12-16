import { Logger } from '@nestjs/common';

/** One message to one guardian. Names and phones are for the channel only; never log them. */
export interface OutgoingMessage {
  centerId: string;
  notificationId: string;
  to: { guardianId: string; name: string; phone: string };
  title: string;
  body: string;
  /** Deep-link data for the parent app (e.g. open the absence day). */
  data: Record<string, string>;
}

export type SendResult = { ok: true } | { ok: false; error: string };

/**
 * A delivery channel (push now; WhatsApp/SMS later). Real channels need credentials from the
 * owner, so only the mock exists: it records messages and reports success.
 */
export interface NotificationChannel {
  readonly name: string;
  send(message: OutgoingMessage): Promise<SendResult>;
}

export const NOTIFICATION_CHANNEL = Symbol('NOTIFICATION_CHANNEL');

export class MockNotificationChannel implements NotificationChannel {
  readonly name = 'mock';
  private readonly logger = new Logger('MockNotificationChannel');
  /** Last messages "sent" (tests read them). */
  readonly sent: OutgoingMessage[] = [];
  /** Tests: make the next N sends fail. */
  failNext = 0;

  async send(message: OutgoingMessage): Promise<SendResult> {
    if (this.failNext > 0) {
      this.failNext--;
      return { ok: false, error: 'mock failure' };
    }
    this.sent.push(message);
    if (this.sent.length > 500) this.sent.shift();
    this.logger.log(`notification ${message.notificationId} → guardian ${message.to.guardianId}`);
    return { ok: true };
  }
}
