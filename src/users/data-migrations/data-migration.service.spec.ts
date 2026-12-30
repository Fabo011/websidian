import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { User } from '../user.entity';
import { UsersService } from '../users.service';
import { DataMigrationService } from './data-migration.service';
import { DATA_MIGRATIONS, hasLegacyStorageSecrets } from './data-migrations';
import { parseDataVersion, readDataVersion } from './data-version';

function makeService(target: number, steps = DATA_MIGRATIONS) {
  const users = {
    setDataVersion: jest.fn(async (u: User, v: number) => {
      u.dataVersion = v;
    }),
  };
  const service = new DataMigrationService(users as unknown as UsersService);
  service.steps = steps;
  service.loadTarget = () => target;
  service.init();
  return { service, users };
}

const user = (fields: Partial<User>): User =>
  Object.assign(new User(), { id: 1, dataVersion: null, ...fields });

describe('data version file', () => {
  it('parses one whole number', () => {
    expect(parseDataVersion('2\n')).toBe(2);
    expect(() => parseDataVersion('two')).toThrow();
    expect(() => parseDataVersion('0')).toThrow();
    expect(() => parseDataVersion('2.5')).toThrow();
  });

  it('reads database_version.txt from the app root', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wo-dv-'));
    writeFileSync(join(dir, 'database_version.txt'), '3\n');
    expect(readDataVersion(dir)).toBe(3);
  });

  it('ships the newest version (2 here, 3 registered by storage connections)', () => {
    const shipped = readDataVersion(join(__dirname, '..', '..', '..'));
    const max = Math.max(...DATA_MIGRATIONS.map((m) => m.version));
    expect(max).toBe(2);
    expect(shipped).toBe(3);
  });

  it('accepts registered steps and refuses gaps or duplicates', () => {
    const { service } = makeService(2);
    service.register({ version: 3, description: 'x', run: () => 'done' });
    service.loadTarget = () => 3;
    expect(() => service.init()).not.toThrow();
    expect(() =>
      service.register({ version: 3, description: 'y', run: () => 'done' }),
    ).toThrow(/twice/);
    service.register({ version: 5, description: 'gap', run: () => 'done' });
    expect(() => service.init()).toThrow(/numbered/);
  });
});

describe('DataMigrationService', () => {
  it('refuses a target without a migration', () => {
    expect(() => makeService(3)).toThrow(/newest data migration is 2/);
  });

  it('runs nothing for users already at the target', async () => {
    const run = jest.fn();
    const { service, users } = makeService(2, [
      { version: 2, description: 'x', run },
    ]);
    await expect(service.runForUser(user({ dataVersion: 2 }))).resolves.toBe(2);
    expect(run).not.toHaveBeenCalled();
    expect(users.setDataVersion).not.toHaveBeenCalled();
  });

  it('runs every pending step in order and stores each version', async () => {
    const order: number[] = [];
    const steps = [2, 3, 4].map((v) => ({
      version: v,
      description: String(v),
      run: () => {
        order.push(v);
        return 'done' as const;
      },
    }));
    const { service, users } = makeService(3, steps);
    const u = user({});
    await expect(service.runForUser(u)).resolves.toBe(3);
    expect(order).toEqual([2, 3]); // 4 is newer than the target
    expect(users.setDataVersion.mock.calls.map((c) => c[1])).toEqual([2, 3]);
    expect(u.dataVersion).toBe(3);
  });

  it('stops at a pending or failing step and keeps the version', async () => {
    const later = jest.fn().mockReturnValue('done');
    const { service, users } = makeService(3, [
      { version: 2, description: 'p', run: () => 'pending' },
      { version: 3, description: 'l', run: later },
    ]);
    await expect(service.runForUser(user({}))).resolves.toBe(1);
    expect(later).not.toHaveBeenCalled();
    expect(users.setDataVersion).not.toHaveBeenCalled();

    const failing = makeService(2, [
      {
        version: 2,
        description: 'f',
        run: () => {
          throw new Error('boom');
        },
      },
    ]);
    await expect(failing.service.runForUser(user({}))).resolves.toBe(1);
  });

  describe('migration 2: no ENCRYPTION_KEY storage secrets left', () => {
    it('waits while own-storage secrets are still server-readable', async () => {
      const { service } = makeService(2);
      const u = user({ storageConfig: '{"driver":"webdav","webdav":{}}' });
      expect(hasLegacyStorageSecrets(u)).toBe(true);
      await expect(service.runForUser(u)).resolves.toBe(1);
    });

    it('completes for sealed, managed and unconnected accounts', async () => {
      const { service } = makeService(2);
      for (const fields of [
        { storageSealed: 'BLOB', storageConfig: null },
        { storageConfig: '{"driver":"managed"}' },
        { storageConfig: null },
      ]) {
        await expect(service.runForUser(user(fields))).resolves.toBe(2);
      }
    });
  });
});
