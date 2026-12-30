import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards';
import { AppConfig } from '../../config/configuration';
import { User } from '../../users/user.entity';
import { DataMigrationService } from '../../users/data-migrations/data-migration.service';
import { UsersService } from '../../users/users.service';
import { VaultService } from '../../vault/vault.service';
import { StorageConfigDto } from '../dto/storage-config.dto';
import {
  buildUserProvider,
  dtoToUserConfig,
  sameStorageConfig,
  UserStorageConfig,
} from '../storage-config';
import { StorageResolver } from '../storage-resolver.service';
import {
  runWithStorageSession,
  STORAGE_SESSION_COOKIE,
} from './storage-session.context';
import { setStorageCookie } from './storage-session.cookie';
import { StorageSessionService } from './storage-session.service';

/**
 * Unlocking end-to-end sealed storage credentials for this login.
 *
 *   GET  /api/storage-session          does this browser need to unlock?
 *   POST /api/storage-session          open a session (credentials decrypted
 *                                      in the browser with the vault key)
 *   POST /api/storage-session/migrate  one-time move of a legacy,
 *                                      server-readable config to the sealed form
 */
@Controller('api/storage-session')
@UseGuards(JwtAuthGuard)
export class StorageSessionController {
  private readonly logger = new Logger(StorageSessionController.name);

  constructor(
    private readonly users: UsersService,
    private readonly sessions: StorageSessionService,
    private readonly resolver: StorageResolver,
    private readonly vault: VaultService,
    private readonly config: ConfigService,
    private readonly dataMigrations: DataMigrationService,
  ) {}

  private get app(): AppConfig {
    return this.config.get<AppConfig>('app');
  }

  private handleOf(req: Request): string | undefined {
    const c = (req as Request & { cookies?: Record<string, string> }).cookies;
    return c ? c[STORAGE_SESSION_COOKIE] : undefined;
  }

  private async userOf(current: AuthenticatedUser): Promise<User> {
    const user = await this.users.findById(current.id);
    if (!user) throw new UnauthorizedException('Account no longer exists.');
    return user;
  }

  @Get()
  async status(@CurrentUser() current: AuthenticatedUser, @Req() req: Request) {
    if (!this.app.userStorageEnabled) return { needed: false };
    const user = await this.userOf(current);
    if (user.storageSealed) {
      const open = await this.sessions.open(this.handleOf(req), user.storageId);
      if (open && open.userId === user.id) return { needed: false };
      return { needed: true, sealed: user.storageSealed };
    }
    const legacy = this.legacyConfig(user);
    if (legacy) {
      // Sent once, to the signed-in owner, so the browser can seal it with the
      // vault key. Afterwards the server-readable copy is deleted.
      return { needed: true, legacy };
    }
    return { needed: false };
  }

  @Post()
  @HttpCode(200)
  async open(
    @CurrentUser() current: AuthenticatedUser,
    @Body() dto: StorageConfigDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.userOf(current);
    if (!user.storageSealed) {
      throw new BadRequestException('No sealed storage to unlock.');
    }
    const cfg = dtoToUserConfig(dto);
    if (cfg.driver === 'managed' || cfg.driver !== user.storageDriver) {
      throw new BadRequestException('Storage type does not match the account.');
    }
    buildUserProvider(cfg); // validates URLs (SSRF guard) before storing
    await this.start(user, cfg, req, res);
    return { ok: true };
  }

  @Post('migrate')
  @HttpCode(200)
  async migrate(
    @CurrentUser() current: AuthenticatedUser,
    @Body() dto: StorageConfigDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.userOf(current);
    const legacy = this.legacyConfig(user);
    if (!legacy || user.storageSealed) {
      throw new BadRequestException('Nothing to migrate.');
    }
    if (!dto.sealed) {
      throw new BadRequestException('Sealed credentials are required.');
    }
    const cfg = dtoToUserConfig(dto);
    // The browser must seal exactly what was stored, not swap credentials.
    if (cfg.driver === 'managed' || !sameStorageConfig(cfg, legacy)) {
      throw new BadRequestException(
        'Credentials do not match the stored ones.',
      );
    }
    await this.users.setSealedStorage(user, cfg.driver, dto.sealed, undefined);
    this.resolver.invalidate(user.storageId);
    // The ENCRYPTION_KEY copy is gone: finish data migration 2 (and any later
    // steps) for this user.
    await this.dataMigrations.runForUser(user);
    this.logger.log(
      `Storage credentials of user ${user.id} are now end-to-end sealed.`,
    );
    await this.start(user, cfg, req, res);
    return { ok: true };
  }

  /** Open a session, set the cookie, and run the trash cleanup once. */
  private async start(
    user: User,
    cfg: UserStorageConfig,
    req: Request,
    res: Response,
  ): Promise<void> {
    const previous = this.handleOf(req);
    if (previous) {
      this.resolver.forgetSession(this.sessions.idOf(previous));
      await this.sessions.destroy(previous);
    }
    const handle = await this.sessions.create(user.id, user.storageId, cfg);
    setStorageCookie(
      res,
      handle,
      this.app.cookieSecure,
      this.sessions.lifetimeMs,
    );
    // Expired trash used to be purged at night; for sealed storage the server
    // can only reach it while the user is signed in, so purge now.
    void runWithStorageSession(handle, () =>
      this.vault.purgeExpiredTrash(user.username),
    ).catch((err) =>
      this.logger.warn(
        `Trash purge on unlock failed for user ${user.id}: ${String(err)}`,
      ),
    );
  }

  private legacyConfig(user: User): UserStorageConfig | null {
    if (!user.storageConfig) return null;
    try {
      const cfg = JSON.parse(user.storageConfig) as UserStorageConfig;
      return cfg.driver === 's3' || cfg.driver === 'webdav' ? cfg : null;
    } catch {
      return null;
    }
  }
}
