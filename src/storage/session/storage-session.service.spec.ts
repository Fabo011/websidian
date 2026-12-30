import { ConfigService } from '@nestjs/config';
import { StorageSession } from './storage-session.entity';
import { StorageSessionService } from './storage-session.service';

/** In-memory stand-in for the TypeORM repository. */
function makeRepo() {
  const rows = new Map<string, StorageSession>();
  return {
    rows,
    create: (r: StorageSession) => ({ ...r }),
    save: jest.fn(async (r: StorageSession) => {
      rows.set(r.id, { ...r });
      return r;
    }),
    findOne: jest.fn(async ({ where }: { where: { id: string } }) =>
      rows.has(where.id) ? { ...rows.get(where.id)! } : null,
    ),
    delete: jest.fn(async (crit: Record<string, unknown>) => {
      let affected = 0;
      for (const [id, r] of rows) {
        const exp = crit.expiresAt as { _value?: string } | undefined;
        const match =
          (crit.id !== undefined && r.id === crit.id) ||
          (crit.userId !== undefined && r.userId === crit.userId) ||
          (exp !== undefined && Number(r.expiresAt) < Number(exp._value));
        if (match) {
          rows.delete(id);
          affected++;
        }
      }
      return { affected };
    }),
  };
}

const CFG = {
  driver: 'webdav' as const,
  webdav: { url: 'https://dav.example', username: 'u', password: 'secret' },
};

function makeService(expiresIn = '7d') {
  const repo = makeRepo();
  const config = {
    get: jest.fn().mockReturnValue({ jwtExpiresIn: expiresIn }),
  } as unknown as ConfigService;
  const service = new StorageSessionService(repo as never, config);
  return { service, repo };
}

describe('StorageSessionService', () => {
  it('round-trips credentials through the cookie handle', async () => {
    const { service, repo } = makeService();
    const handle = await service.create(7, 'sid-1', CFG);
    expect(handle).toMatch(/^[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
    const open = await service.open(handle, 'sid-1');
    expect(open).toMatchObject({ userId: 7, storageId: 'sid-1', config: CFG });
    // The stored row never contains the secret in readable form.
    const row = [...repo.rows.values()][0];
    expect(row.sealed).not.toContain('secret');
    expect(JSON.stringify(row)).not.toContain(handle.split('.')[1]);
  });

  it('rejects a wrong key, a wrong namespace and malformed handles', async () => {
    const { service } = makeService();
    const handle = await service.create(7, 'sid-1', CFG);
    const [id] = handle.split('.');
    const otherKey = Buffer.alloc(32, 1).toString('base64url');
    await expect(service.open(`${id}.${otherKey}`)).resolves.toBeNull();
    await expect(service.open(handle, 'sid-2')).resolves.toBeNull();
    await expect(service.open('nope')).resolves.toBeNull();
    await expect(service.open(undefined)).resolves.toBeNull();
  });

  it('rejects a tampered row', async () => {
    const { service, repo } = makeService();
    const handle = await service.create(7, 'sid-1', CFG);
    const row = [...repo.rows.values()][0];
    const buf = Buffer.from(row.sealed, 'base64');
    buf[buf.length - 1] ^= 0xff;
    row.sealed = buf.toString('base64');
    repo.rows.set(row.id, row);
    await expect(service.open(handle)).resolves.toBeNull();
  });

  it('expires sessions and deletes them on open', async () => {
    const { service, repo } = makeService('1s');
    const handle = await service.create(7, 'sid-1', CFG);
    const row = [...repo.rows.values()][0];
    row.expiresAt = String(Date.now() - 1);
    repo.rows.set(row.id, row);
    await expect(service.open(handle)).resolves.toBeNull();
    expect(repo.rows.size).toBe(0);
  });

  it('destroys one session or all of a user', async () => {
    const { service, repo } = makeService();
    const a = await service.create(7, 'sid-1', CFG);
    await service.create(7, 'sid-1', CFG);
    await service.create(8, 'sid-2', CFG);
    await service.destroy(a);
    expect(repo.rows.size).toBe(2);
    await service.destroyForUser(7);
    expect(repo.rows.size).toBe(1);
  });

  it('uses the login lifetime', () => {
    expect(makeService('12h').service.lifetimeMs).toBe(12 * 3600 * 1000);
  });
});
