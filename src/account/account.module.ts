import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { StorageConnectionsModule } from '../storage/connections/storage-connections.module';
import { UsersModule } from '../users/users.module';
import { VaultModule } from '../vault/vault.module';
import { AccountController } from './account.controller';

@Module({
  imports: [
    AuthModule,
    UsersModule,
    VaultModule,
    BillingModule,
    StorageConnectionsModule,
  ],
  controllers: [AccountController],
})
export class AccountModule {}
