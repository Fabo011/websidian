import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module';
import { EncryptionService } from './encryption.service';
import { LocalStorageProvider } from './local-storage.provider';
import { RoutingStorageProvider } from './routing-storage.provider';
import { StorageSession } from './session/storage-session.entity';
import { StorageSessionService } from './session/storage-session.service';
import { StorageResolver } from './storage-resolver.service';
import { STORAGE_PROVIDER } from './storage.interface';

/**
 * Wires up vault storage. The {@link STORAGE_PROVIDER} token resolves to the
 * {@link RoutingStorageProvider}, which forwards each call to the right backend
 * for the namespace: the single env-configured provider in the default mode, or
 * a per-user provider built from that user's saved credentials when
 * USER_STORAGE_ENABLED is on (see {@link StorageResolver}).
 *
 * File *contents* are end-to-end encrypted on the client (zero-knowledge), so
 * the server stores opaque ciphertext blobs and performs no file encryption of
 * its own. {@link EncryptionService} is still provided here because it encrypts
 * sensitive *database columns* (password hash, TOTP secrets, Stripe ids and
 * legacy storage credentials) at rest. Current storage credentials are sealed
 * with the user's vault key instead (see StorageSessionService).
 */
@Global()
@Module({
  imports: [UsersModule, TypeOrmModule.forFeature([StorageSession])],
  providers: [
    LocalStorageProvider,
    StorageSessionService,
    StorageResolver,
    EncryptionService,
    {
      provide: STORAGE_PROVIDER,
      useClass: RoutingStorageProvider,
    },
  ],
  exports: [
    STORAGE_PROVIDER,
    StorageResolver,
    EncryptionService,
    StorageSessionService,
  ],
})
export class StorageModule {}
