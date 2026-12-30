import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { AppConfig } from '../config/configuration';
import { UsersService } from '../users/users.service';
import { LocalStorageProvider } from './local-storage.provider';
import { S3StorageProvider } from './s3-storage.provider';
import { currentStorageHandle } from './session/storage-session.context';
import { StorageLockedException } from './session/storage-locked.exception';
import { StorageSessionService } from './session/storage-session.service';
import { buildUserProvider, UserStorageConfig } from './storage-config';
import { StorageProvider } from './storage.interface';
import { WebdavStorageProvider } from './webdav-storage.provider';

/**
 * Resolves the {@link StorageProvider} that owns a given storage namespace.
 *
 * - Default mode (USER_STORAGE_ENABLED off): every namespace maps to the single
 *   provider built once from the global env config — the original behaviour.
 * - Bring-your-own mode (USER_STORAGE_ENABLED on): each namespace maps to a
 *   provider built from that user's credentials. Built providers are cached
 *   and rebuilt when the credentials change.
 *
 * Credentials come from one of two places:
 * - End-to-end sealed (`User.storageSealed`, the default for s3/webdav): the
 *   server cannot read the stored copy. It uses the credentials only through
 *   the caller's storage session (cookie handle + `storage_sessions` row, see
 *   StorageSessionService). No session → 423 Locked, the browser unlocks.
 * - Legacy (`User.storageConfig`, server-encrypted with ENCRYPTION_KEY): kept
 *   working until the user's next login migrates it to the sealed form.
 */
@Injectable()
export class StorageResolver {
  private readonly logger = new Logger(StorageResolver.name);
  private readonly enabled: boolean;
  private readonly globalProvider: StorageProvider;
  private readonly cache = new Map<
    string,
    { hash: string; provider: StorageProvider }
  >();
  /** Providers built from storage sessions: session id → provider. */
  private readonly sessionCache = new Map<
    string,
    { storageId: string; provider: StorageProvider; until: number }
  >();
  private static readonly SESSION_CACHE_MS = 5 * 60 * 1000;
  private static readonly SESSION_CACHE_MAX = 2000;

  constructor(
    config: ConfigService,
    private readonly users: UsersService,
    private readonly local: LocalStorageProvider,
    private readonly sessions: StorageSessionService,
  ) {
    const app = config.get<AppConfig>('app');
    this.enabled = app.userStorageEnabled;
    this.globalProvider = this.buildGlobal(app);
  }

  /**
   * The single shared provider built from the global env config (e.g. the
   * operator's S3_* bucket). This is what "managed" users store their vault on,
   * namespaced by their storageId. Also used to probe managed connectivity.
   */
  get globalStorageProvider(): StorageProvider {
    return this.globalProvider;
  }

  /** Build the single shared provider from the global env configuration. */
  private buildGlobal(app: AppConfig): StorageProvider {
    switch (app.storage.driver) {
      case 's3':
        return new S3StorageProvider(app.storage.s3);
      case 'webdav':
        return new WebdavStorageProvider(app.storage.webdav);
      default:
        return this.local;
    }
  }

  /** Resolve the provider for a storage namespace (the user's storageId). */
  async getForStorageId(storageId: string): Promise<StorageProvider> {
    if (!this.enabled) {
      return this.globalProvider;
    }
    const user = await this.users.findByStorageId(storageId);
    if (user && user.storageSealed) {
      return this.fromSession(storageId);
    }
    if (!user || !user.storageConfig) {
      throw new ServiceUnavailableException(
        'No storage provider is connected for this account. Connect your ' +
          'storage in the dashboard to continue.',
      );
    }
    const hash = createHash('sha1').update(user.storageConfig).digest('hex');
    const cached = this.cache.get(storageId);
    if (cached && cached.hash === hash) {
      return cached.provider;
    }
    let cfg: UserStorageConfig;
    try {
      cfg = JSON.parse(user.storageConfig) as UserStorageConfig;
    } catch {
      this.logger.error(
        `Stored storage config for namespace ${storageId} is not valid JSON.`,
      );
      throw new ServiceUnavailableException(
        'Your stored storage configuration is corrupted. Reconnect your ' +
          'storage in the dashboard.',
      );
    }
    // Managed users share the app's global backend (namespaced by storageId);
    // there are no per-user credentials to build a provider from.
    if (cfg.driver === 'managed') {
      return this.globalProvider;
    }
    const provider = buildUserProvider(cfg);
    this.cache.set(storageId, { hash, provider });
    return provider;
  }

  /** Provider for an end-to-end sealed account, via the caller's session. */
  private async fromSession(storageId: string): Promise<StorageProvider> {
    const handle = currentStorageHandle();
    const id = this.sessions.idOf(handle);
    if (!id) {
      throw new StorageLockedException();
    }
    const hit = this.sessionCache.get(id);
    if (hit && hit.storageId === storageId && hit.until > Date.now()) {
      return hit.provider;
    }
    // Re-open (and so re-verify expiry and key) at least every few minutes.
    const session = await this.sessions.open(handle, storageId);
    if (!session || session.config.driver === 'managed') {
      this.sessionCache.delete(id);
      throw new StorageLockedException();
    }
    const provider = buildUserProvider(session.config);
    if (this.sessionCache.size >= StorageResolver.SESSION_CACHE_MAX) {
      const oldest = this.sessionCache.keys().next().value;
      if (oldest) this.sessionCache.delete(oldest);
    }
    this.sessionCache.set(id, {
      storageId,
      provider,
      until: Date.now() + StorageResolver.SESSION_CACHE_MS,
    });
    return provider;
  }

  /** Drop the cached provider for a namespace after its credentials change. */
  invalidate(storageId: string): void {
    this.cache.delete(storageId);
    for (const [id, entry] of this.sessionCache) {
      if (entry.storageId === storageId) this.sessionCache.delete(id);
    }
  }

  /** Forget one storage session's provider (logout). */
  forgetSession(sessionId: string | null): void {
    if (sessionId) this.sessionCache.delete(sessionId);
  }
}
