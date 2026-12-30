import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { UsersModule } from '../../users/users.module';
import { VaultModule } from '../../vault/vault.module';
import { StorageSessionController } from './storage-session.controller';
import { StorageSessionCron } from './storage-session.cron';

/** HTTP + cron side of storage sessions (the service lives in StorageModule). */
@Module({
  imports: [AuthModule, UsersModule, VaultModule],
  controllers: [StorageSessionController],
  providers: [StorageSessionCron],
})
export class StorageSessionModule {}
