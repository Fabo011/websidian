import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { UsersService } from '../../users/users.service';
import { StorageConfigDto } from '../dto/storage-config.dto';
import { StorageProvider } from '../storage.interface';
import {
  buildUserProvider,
  dtoToUserConfig,
  mapStorageError,
  probeProvider,
  UserStorageConfig,
} from '../storage-config';
import { StorageResolver } from '../storage-resolver.service';
import {
  ConnectionCredsDto,
  CreateStorageConnectionDto,
  MigrateStorageDto,
  UpdateStorageConnectionDto,
} from './dto/storage-connection.dto';
import { StorageConnectionsService } from './storage-connections.service';

/**
 * Storage connections ("vaults") of the signed-in user.
 *
 *   GET    /api/storage-connections               list + active id
 *   POST   /api/storage-connections               create (tested first)
 *   PATCH  /api/storage-connections/:id           labels, quota, credentials
 *   POST   /api/storage-connections/:id/activate  switch to it
 *   POST   /api/storage-connections/:id/inspect   how many files it holds
 *   DELETE /api/storage-connections/:id           forget entry (data stays)
 *   POST   /api/storage-connections/migrate       copy active vault → target
 *
 * Credentials arrive decrypted only for testing / copying and are used in
 * memory for that request; only the vault-key-sealed copy is stored.
 */
@Controller('api/storage-connections')
@UseGuards(JwtAuthGuard)
export class StorageConnectionsController {
  private readonly logger = new Logger(StorageConnectionsController.name);

  constructor(
    private readonly connections: StorageConnectionsService,
    private readonly users: UsersService,
    private readonly resolver: StorageResolver,
    private readonly config: ConfigService,
  ) {}

  private get app(): AppConfig {
    return this.config.get<AppConfig>('app');
  }

  private async userOf(current: AuthenticatedUser): Promise<User> {
    if (!this.app.userStorageEnabled) {
      throw new ForbiddenException('Storage connections are not enabled.');
    }
    const user = await this.users.findById(current.id);
    if (!user) throw new UnauthorizedException('Account no longer exists.');
    return user;
  }

  private assertManagedAllowed(driver: string): void {
    if (driver === 'managed' && !this.app.managedStorageAvailable) {
      throw new BadRequestException(
        'Managed storage is not available on this instance.',
      );
    }
  }

  /** Provider for a set of decrypted credentials (managed → operator's). */
  private providerFor(cfg: UserStorageConfig): StorageProvider {
    return cfg.driver === 'managed'
      ? this.resolver.globalStorageProvider
      : buildUserProvider(cfg);
  }

  /** Test credentials; `{ ok:false, code }` on a connection problem. */
  private async probe(
    user: User,
    cfg: UserStorageConfig,
  ): Promise<{ ok: boolean; code?: string }> {
    try {
      await probeProvider(this.providerFor(cfg), user.storageId);
      return { ok: true };
    } catch (err) {
      if (err instanceof HttpException) throw err;
      return { ok: false, code: mapStorageError(err) };
    }
  }

  @Get()
  async list(@CurrentUser() current: AuthenticatedUser) {
    const user = await this.userOf(current);
    await this.connections.ensureFromUser(user);
    const rows = await this.connections.list(user.id);
    return {
      activeId: user.activeConnectionId,
      managedAvailable: this.app.managedStorageAvailable,
      connections: rows.map((c) => this.connections.view(c)),
    };
  }

  @Post()
  @HttpCode(200)
  async create(
    @CurrentUser() current: AuthenticatedUser,
    @Body() dto: CreateStorageConnectionDto,
  ) {
    const user = await this.userOf(current);
    this.assertManagedAllowed(dto.driver);
    const cfg = dtoToUserConfig(dto);
    const result = await this.probe(user, cfg);
    if (!result.ok) return result;
    const c = await this.connections.create(user, {
      name: dto.name,
      description: dto.description,
      driver: dto.driver,
      sealed: dto.sealed ?? null,
      quotaGb: dto.quotaGb,
    });
    // The very first connection becomes active right away.
    const first = !user.activeConnectionId;
    if (first) await this.connections.activate(user, c);
    return { ok: true, id: c.id, active: first };
  }

  @Patch(':id')
  @HttpCode(200)
  async update(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStorageConnectionDto,
  ) {
    const user = await this.userOf(current);
    const c = await this.connections.get(user.id, id);
    if (dto.credentials) {
      const creds = dto.credentials;
      if (creds.driver !== c.driver) {
        throw new BadRequestException(
          'Create a new connection to use another storage type.',
        );
      }
      if (c.driver !== 'managed') {
        if (!creds.sealed) {
          throw new BadRequestException('Sealed credentials are required.');
        }
        const result = await this.probe(user, dtoToUserConfig(creds));
        if (!result.ok) return result;
        c.sealed = creds.sealed;
      }
    }
    if (dto.name !== undefined) c.name = dto.name.trim();
    if (dto.description !== undefined) c.description = dto.description.trim();
    if (dto.quotaGb !== undefined && c.driver !== 'managed') {
      c.quotaBytes = StorageConnectionsService.quotaBytes(dto.quotaGb);
    }
    await this.connections.save(c);
    await this.connections.refreshActive(user, c);
    return { ok: true };
  }

  @Post(':id/activate')
  @HttpCode(200)
  async activate(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const user = await this.userOf(current);
    const c = await this.connections.get(user.id, id);
    this.assertManagedAllowed(c.driver);
    await this.connections.activate(user, c);
    return { ok: true };
  }

  @Post(':id/inspect')
  @HttpCode(200)
  async inspect(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConnectionCredsDto,
  ) {
    const user = await this.userOf(current);
    const c = await this.connections.get(user.id, id);
    const cfg = this.credsFor(c.driver, dto.credentials);
    try {
      const files = await this.connections.listFiles(
        this.providerFor(cfg),
        user.storageId,
      );
      return { ok: true, fileCount: files.length };
    } catch (err) {
      if (err instanceof HttpException) throw err;
      return { ok: false, code: mapStorageError(err) };
    }
  }

  @Delete(':id')
  async remove(
    @CurrentUser() current: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const user = await this.userOf(current);
    await this.connections.remove(user, id);
    return { ok: true };
  }

  /**
   * Copy the active vault into another connection, then switch to it.
   * Streams NDJSON progress lines: {done,total,copied,skipped}, then
   * {ok:true,...} or {error}. Closing the request stops further copying;
   * files already copied stay. Nothing is deleted anywhere.
   */
  @Post('migrate')
  async migrate(
    @CurrentUser() current: AuthenticatedUser,
    @Body() dto: MigrateStorageDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = await this.userOf(current);
    const target = await this.connections.get(user.id, dto.targetId);
    if (target.id === user.activeConnectionId) {
      throw new BadRequestException('This connection is already in use.');
    }
    this.assertManagedAllowed(target.driver);
    const targetCfg = this.credsFor(target.driver, dto.credentials);
    // Source: the active storage, opened through this login's session.
    const source = await this.resolver.getForStorageId(user.storageId);
    const targetProvider = this.providerFor(targetCfg);

    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    let closed = false;
    req.on('close', () => {
      closed = true;
    });
    const write = (obj: Record<string, unknown>) => {
      if (!closed) res.write(`${JSON.stringify(obj)}\n`);
    };
    try {
      const p = await this.connections.copyVault(
        source,
        targetProvider,
        user.storageId,
        dto.mode,
        (progress) => write({ ...progress }),
        () => closed,
      );
      if (closed || p.done < p.total) {
        this.logger.log(
          `Vault copy for user ${user.id} stopped at ${p.done}/${p.total}.`,
        );
      } else {
        await this.connections.activate(user, target);
        write({ ok: true, ...p });
      }
    } catch (err) {
      const code =
        err instanceof HttpException ? undefined : mapStorageError(err);
      write({ error: (err as Error)?.message || 'Copy failed.', code });
    } finally {
      res.end();
    }
  }

  private credsFor(
    driver: StorageConfigDto['driver'],
    creds: StorageConfigDto,
  ): UserStorageConfig {
    if (creds.driver !== driver) {
      throw new BadRequestException('Credentials do not match the connection.');
    }
    return dtoToUserConfig(creds);
  }
}
