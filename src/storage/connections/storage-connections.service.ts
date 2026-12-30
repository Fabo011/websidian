import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DataMigrationService } from '../../users/data-migrations/data-migration.service';
import { User } from '../../users/user.entity';
import { UsersService } from '../../users/users.service';
import { StorageSessionService } from '../session/storage-session.service';
import { StorageProvider } from '../storage.interface';
import { StorageResolver } from '../storage-resolver.service';
import { StorageConnection } from './storage-connection.entity';

const GIB = 1024 ** 3;
const MANAGED_CONFIG = '{"driver":"managed"}';

/** Public shape of a connection (sealed blob included: only the browser can
 *  open it). */
export interface ConnectionView {
  id: string;
  name: string;
  description: string;
  driver: 's3' | 'webdav' | 'managed';
  sealed: string | null;
  quotaGb: number;
  createdAt: string;
}

/** Progress of a vault copy. */
export interface CopyProgress {
  done: number;
  total: number;
  copied: number;
  skipped: number;
}

/**
 * A user's storage connections ("vaults") and switching between them.
 *
 * The active connection is mirrored into the `users` storage columns
 * (`storageDriver`, `storageSealed` / managed `storageConfig`,
 * `storageQuotaBytes`), so the storage resolver, quota and account code keep
 * working unchanged. Nothing here ever deletes vault data in a storage:
 * removing a connection only forgets the entry.
 */
@Injectable()
export class StorageConnectionsService implements OnModuleInit {
  private readonly logger = new Logger(StorageConnectionsService.name);

  constructor(
    @InjectRepository(StorageConnection)
    private readonly repo: Repository<StorageConnection>,
    private readonly users: UsersService,
    private readonly sessions: StorageSessionService,
    private readonly resolver: StorageResolver,
    private readonly dataMigrations: DataMigrationService,
  ) {}

  /** Data version 3: give every connected account its first connection row. */
  onModuleInit(): void {
    this.dataMigrations.register({
      version: 3,
      description:
        'Storage connections: the current storage becomes the first named connection.',
      run: async (user) => {
        await this.ensureFromUser(user);
        return 'done' as const;
      },
    });
  }

  view(c: StorageConnection): ConnectionView {
    const bytes = c.quotaBytes ? Number(c.quotaBytes) : 0;
    return {
      id: c.id,
      name: c.name,
      description: c.description || '',
      driver: c.driver,
      sealed: c.sealed,
      quotaGb: bytes > 0 ? Math.round((bytes / GIB) * 100) / 100 : 0,
      createdAt: new Date(c.createdAt).toISOString(),
    };
  }

  list(userId: number): Promise<StorageConnection[]> {
    return this.repo.find({ where: { userId }, order: { createdAt: 'ASC' } });
  }

  async get(userId: number, id: string): Promise<StorageConnection> {
    const c = await this.repo.findOne({ where: { id, userId } });
    if (!c) throw new NotFoundException('Storage connection not found.');
    return c;
  }

  static quotaBytes(quotaGb: number | undefined): string | null {
    return quotaGb && quotaGb > 0 ? String(Math.round(quotaGb * GIB)) : null;
  }

  async create(
    user: User,
    data: {
      name: string;
      description?: string;
      driver: 's3' | 'webdav' | 'managed';
      sealed: string | null;
      quotaGb?: number;
    },
  ): Promise<StorageConnection> {
    if (data.driver !== 'managed' && !data.sealed) {
      throw new BadRequestException('Sealed credentials are required.');
    }
    return this.repo.save(
      this.repo.create({
        userId: user.id,
        name: data.name.trim(),
        description: (data.description || '').trim(),
        driver: data.driver,
        sealed: data.driver === 'managed' ? null : data.sealed,
        quotaBytes:
          data.driver === 'managed'
            ? null
            : StorageConnectionsService.quotaBytes(data.quotaGb),
      }),
    );
  }

  async save(c: StorageConnection): Promise<StorageConnection> {
    return this.repo.save(c);
  }

  /** Make a connection the active one and mirror it into the user row. */
  async activate(user: User, c: StorageConnection): Promise<void> {
    user.activeConnectionId = c.id;
    user.storageDriver = c.driver;
    user.storageQuotaBytes = c.quotaBytes;
    if (c.driver === 'managed') {
      user.storageSealed = null;
      user.storageConfig = MANAGED_CONFIG;
    } else {
      user.storageSealed = c.sealed;
      user.storageConfig = null;
    }
    await this.users.save(user);
    this.resolver.invalidate(user.storageId);
    // Sessions carry the previous storage's credentials.
    await this.sessions.destroyForUser(user.id);
  }

  /** Re-mirror after the active connection itself was edited. */
  async refreshActive(user: User, c: StorageConnection): Promise<void> {
    if (user.activeConnectionId === c.id) await this.activate(user, c);
  }

  /** Forget a connection entry. The data in that storage is never touched. */
  async remove(user: User, id: string): Promise<void> {
    const c = await this.get(user.id, id);
    if (user.activeConnectionId === c.id) {
      throw new BadRequestException(
        'Switch to another connection before removing this one.',
      );
    }
    await this.repo.delete({ id: c.id, userId: user.id });
  }

  async removeAllForUser(userId: number): Promise<void> {
    await this.repo.delete({ userId });
  }

  /**
   * Keep the connection list in step with the user row (first login after
   * the upgrade, or storage saved through PUT /api/account/storage): the
   * current storage becomes / updates the active connection.
   */
  async ensureFromUser(user: User, name = 'My storage'): Promise<void> {
    const driver = user.storageDriver as 's3' | 'webdav' | 'managed' | null;
    const sealed = user.storageSealed;
    const managed = !sealed && user.storageConfig === MANAGED_CONFIG;
    if (!driver || (!sealed && !managed)) return;
    let c = user.activeConnectionId
      ? await this.repo.findOne({
          where: { id: user.activeConnectionId, userId: user.id },
        })
      : null;
    if (!c) {
      const existing = await this.list(user.id);
      c = existing.length === 1 ? existing[0] : null;
    }
    if (!c) {
      c = this.repo.create({ userId: user.id, name, description: '' });
    }
    c.driver = managed ? 'managed' : driver;
    c.sealed = managed ? null : sealed;
    c.quotaBytes = managed ? null : user.storageQuotaBytes;
    c = await this.repo.save(c);
    if (user.activeConnectionId !== c.id) {
      user.activeConnectionId = c.id;
      await this.users.save(user);
    }
    this.logger.log(`Storage connection list synced for user ${user.id}.`);
  }

  /** Every file of a vault namespace (fast path when the provider has one). */
  async listFiles(provider: StorageProvider, storageId: string) {
    const fast = provider.walkFiles
      ? await provider.walkFiles(storageId)
      : undefined;
    if (fast) return fast.map((f) => f.relPath);
    const out: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      let entries: Awaited<ReturnType<StorageProvider['list']>>;
      try {
        entries = await provider.list(storageId, dir);
      } catch {
        return;
      }
      for (const e of entries) {
        const rel = dir ? `${dir}/${e.name}` : e.name;
        if (e.type === 'dir') await walk(rel);
        else out.push(rel);
      }
    };
    await walk('');
    return out;
  }

  /**
   * Copy a vault namespace from one storage to another. Files are copied
   * byte for byte (they stay encrypted as they are). Nothing is removed in
   * either storage. `keep` leaves files that already exist in the target.
   */
  async copyVault(
    source: StorageProvider,
    target: StorageProvider,
    storageId: string,
    mode: 'keep' | 'overwrite',
    onProgress: (p: CopyProgress) => void,
    cancelled: () => boolean = () => false,
  ): Promise<CopyProgress> {
    await target.ensureUser(storageId);
    const files = await this.listFiles(source, storageId);
    const p: CopyProgress = {
      done: 0,
      total: files.length,
      copied: 0,
      skipped: 0,
    };
    onProgress({ ...p });
    for (const rel of files) {
      if (cancelled()) break;
      if (mode === 'keep' && (await target.isFile(storageId, rel))) {
        p.skipped++;
      } else {
        const { stream, size } = await source.openReadStream(storageId, rel);
        await target.writeStream(storageId, rel, stream, size);
        p.copied++;
      }
      p.done++;
      onProgress({ ...p });
    }
    return p;
  }
}
