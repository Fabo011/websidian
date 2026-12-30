import { Readable } from 'stream';
import { User } from '../../users/user.entity';
import { StorageProvider } from '../storage.interface';
import { StorageConnection } from './storage-connection.entity';
import { StorageConnectionsService } from './storage-connections.service';

/** Tiny in-memory storage provider for copy tests. */
function memStorage(files: Record<string, string> = {}) {
  const data = new Map(Object.entries(files));
  const removed: string[] = [];
  const p = {
    data,
    removed,
    ensureUser: jest.fn(async () => undefined),
    walkFiles: jest.fn(async () =>
      [...data.keys()].map((relPath) => ({ relPath, size: 1, mtimeMs: 0 })),
    ),
    isFile: jest.fn(async (_s: string, rel: string) => data.has(rel)),
    openReadStream: jest.fn(async (_s: string, rel: string) => ({
      stream: Readable.from([Buffer.from(data.get(rel)!)]),
      size: data.get(rel)!.length,
    })),
    writeStream: jest.fn(async (_s: string, rel: string, stream: Readable) => {
      const chunks: Buffer[] = [];
      for await (const c of stream) chunks.push(Buffer.from(c));
      data.set(rel, Buffer.concat(chunks).toString());
    }),
    remove: jest.fn(async (_s: string, rel: string) => {
      removed.push(rel);
    }),
  };
  return p as typeof p & StorageProvider;
}

function make() {
  const rows: StorageConnection[] = [];
  const repo = {
    create: (r: Partial<StorageConnection>) => ({ ...r }) as StorageConnection,
    save: jest.fn(async (r: StorageConnection) => {
      if (!r.id) r.id = `00000000-0000-0000-0000-00000000000${rows.length + 1}`;
      if (!r.createdAt) r.createdAt = new Date();
      const i = rows.findIndex((x) => x.id === r.id);
      if (i >= 0) rows[i] = r;
      else rows.push(r);
      return r;
    }),
    find: jest.fn(async ({ where }: { where: { userId: number } }) =>
      rows.filter((r) => r.userId === where.userId),
    ),
    findOne: jest.fn(
      async ({ where }: { where: { id: string; userId: number } }) =>
        rows.find((r) => r.id === where.id && r.userId === where.userId) ??
        null,
    ),
    delete: jest.fn(async (crit: Partial<StorageConnection>) => {
      for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i];
        if (
          (crit.id === undefined || r.id === crit.id) &&
          (crit.userId === undefined || r.userId === crit.userId)
        ) {
          rows.splice(i, 1);
        }
      }
    }),
  };
  const users = { save: jest.fn(async (u: User) => u) };
  const sessions = { destroyForUser: jest.fn(async () => undefined) };
  const resolver = { invalidate: jest.fn() };
  const migrations = { register: jest.fn() };
  const service = new StorageConnectionsService(
    repo as never,
    users as never,
    sessions as never,
    resolver as never,
    migrations as never,
  );
  return { service, rows, users, sessions, resolver, migrations };
}

const user = (fields: Partial<User> = {}) =>
  Object.assign(new User(), {
    id: 1,
    storageId: 'sid',
    activeConnectionId: null,
    ...fields,
  });

describe('StorageConnectionsService', () => {
  it('registers data migration 3', () => {
    const { service, migrations } = make();
    service.onModuleInit();
    expect(migrations.register).toHaveBeenCalledWith(
      expect.objectContaining({ version: 3 }),
    );
  });

  it('turns the current storage into the first connection (migration 3)', async () => {
    const { service, rows, users } = make();
    const u = user({ storageDriver: 'webdav', storageSealed: 'BLOB' });
    await service.ensureFromUser(u);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      driver: 'webdav',
      sealed: 'BLOB',
      name: 'My storage',
    });
    expect(u.activeConnectionId).toBe(rows[0].id);
    expect(users.save).toHaveBeenCalled();
    // Running again changes nothing.
    await service.ensureFromUser(u);
    expect(rows).toHaveLength(1);
  });

  it('skips accounts without storage and keeps managed without secrets', async () => {
    const { service, rows } = make();
    await service.ensureFromUser(user({ storageDriver: null }));
    expect(rows).toHaveLength(0);
    await service.ensureFromUser(
      user({ storageDriver: 'managed', storageConfig: '{"driver":"managed"}' }),
    );
    expect(rows[0]).toMatchObject({ driver: 'managed', sealed: null });
  });

  it('activates by mirroring into the user row and resetting sessions', async () => {
    const { service, sessions, resolver } = make();
    const u = user({ storageConfig: '{"driver":"managed"}' });
    const c = await service.create(u, {
      name: 'Nextcloud',
      driver: 'webdav',
      sealed: 'S',
      quotaGb: 2,
    });
    await service.activate(u, c);
    expect(u).toMatchObject({
      activeConnectionId: c.id,
      storageDriver: 'webdav',
      storageSealed: 'S',
      storageConfig: null,
      storageQuotaBytes: String(2 * 1024 ** 3),
    });
    expect(resolver.invalidate).toHaveBeenCalledWith('sid');
    expect(sessions.destroyForUser).toHaveBeenCalledWith(1);
  });

  it('requires sealed credentials for own storage', async () => {
    const { service } = make();
    await expect(
      service.create(user(), { name: 'x', driver: 's3', sealed: null }),
    ).rejects.toThrow(/Sealed/);
  });

  it('never removes the active connection and only forgets entries', async () => {
    const { service, rows } = make();
    const u = user();
    const a = await service.create(u, {
      name: 'A',
      driver: 'webdav',
      sealed: 'A',
    });
    const b = await service.create(u, {
      name: 'B',
      driver: 'webdav',
      sealed: 'B',
    });
    u.activeConnectionId = a.id;
    await expect(service.remove(u, a.id)).rejects.toThrow(/Switch/);
    await service.remove(u, b.id);
    expect(rows.map((r) => r.id)).toEqual([a.id]);
    // Another user's id is not found.
    await expect(service.remove(user({ id: 2 }), a.id)).rejects.toThrow(
      /not found/,
    );
  });

  describe('copyVault', () => {
    it('copies every file and never deletes anything', async () => {
      const { service } = make();
      const src = memStorage({ 'a.md': 'A', 'f/b.md': 'B', '.trash/x': 'X' });
      const dst = memStorage();
      const lines: unknown[] = [];
      const p = await service.copyVault(src, dst, 'sid', 'keep', (l) =>
        lines.push(l),
      );
      expect(p).toEqual({ done: 3, total: 3, copied: 3, skipped: 0 });
      expect(Object.fromEntries(dst.data)).toEqual({
        'a.md': 'A',
        'f/b.md': 'B',
        '.trash/x': 'X',
      });
      expect(src.removed).toEqual([]);
      expect(dst.removed).toEqual([]);
      expect(lines[0]).toMatchObject({ done: 0, total: 3 });
    });

    it('keep leaves existing target files, overwrite replaces them', async () => {
      const { service } = make();
      const src = memStorage({ 'a.md': 'new', 'b.md': 'B' });
      const keep = memStorage({ 'a.md': 'old' });
      await expect(
        service.copyVault(src, keep, 'sid', 'keep', () => undefined),
      ).resolves.toMatchObject({ copied: 1, skipped: 1 });
      expect(keep.data.get('a.md')).toBe('old');
      const over = memStorage({ 'a.md': 'old' });
      await service.copyVault(src, over, 'sid', 'overwrite', () => undefined);
      expect(over.data.get('a.md')).toBe('new');
    });

    it('stops when cancelled', async () => {
      const { service } = make();
      const src = memStorage({ 'a.md': 'A', 'b.md': 'B' });
      const dst = memStorage();
      let n = 0;
      const p = await service.copyVault(
        src,
        dst,
        'sid',
        'keep',
        () => n++,
        () => n > 1,
      );
      expect(p.done).toBe(1);
      expect(p.total).toBe(2);
    });

    it('falls back to a recursive listing', async () => {
      const { service } = make();
      const provider = {
        list: jest.fn(async (_s: string, dir: string) =>
          dir === ''
            ? [
                { name: 'f', type: 'dir' },
                { name: 'a.md', type: 'file' },
              ]
            : [{ name: 'b.md', type: 'file' }],
        ),
      } as unknown as StorageProvider;
      await expect(service.listFiles(provider, 'sid')).resolves.toEqual([
        'f/b.md',
        'a.md',
      ]);
    });
  });
});
