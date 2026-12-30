import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { StorageSessionService } from './storage-session.service';

/** Hourly removal of expired storage sessions (no storage access needed). */
@Injectable()
export class StorageSessionCron {
  private readonly logger = new Logger('StorageSessionCron');

  constructor(private readonly sessions: StorageSessionService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async purge(): Promise<void> {
    const n = await this.sessions.purgeExpired();
    if (n > 0) this.logger.log(`Removed ${n} expired storage session(s).`);
  }
}
