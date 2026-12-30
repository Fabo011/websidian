import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { STORAGE_SESSION_COOKIE } from './storage-session.context';
import { StorageSessionController } from './storage-session.controller';

const S3 = {
  driver: 's3' as const,
  s3: {
    endpoint: 'https://s3.example.com',
    region: 'eu',
    bucket: 'b',
    accessKeyId: 'AK',
    secretAccessKey: 'SK',
    forcePathStyle: true,
  },
};
const CURRENT = { id: 1, username: 'alice', storageId: 'sid-1' };

function makeRes() {
  const res = {
    cookies: [] as Array<{ name: string; value: string }>,
    cookie(name: string, value: string) {
      this.cookies.push({ name, value });
    },
  };
  return res as unknown as Response & typeof res;
}

function make(user: Record<string, unknown>) {
  const dbUser = { id: 1, username: 'alice', storageId: 'sid-1', ...user };
  const users = {
    findById: jest.fn().mockResolvedValue(dbUser),
    setSealedStorage: jest.fn().mockResolvedValue(dbUser),
  };
  const sessions = {
    open: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue('new-handle'),
    destroy: jest.fn().mockResolvedValue(undefined),
    idOf: jest.fn().mockReturnValue('old-id'),
    lifetimeMs: 1000,
  };
  const resolver = { invalidate: jest.fn(), forgetSession: jest.fn() };
  const vault = { purgeExpiredTrash: jest.fn().mockResolvedValue(0) };
  const migrations = { runForUser: jest.fn().mockResolvedValue(2) };
  const config = {
    get: jest
      .fn()
      .mockReturnValue({ userStorageEnabled: true, cookieSecure: true }),
  } as unknown as ConfigService;
  const controller = new StorageSessionController(
    users as never,
    sessions as never,
    resolver as never,
    vault as never,
    config,
    migrations as never,
  );
  return { controller, users, sessions, resolver, vault, migrations };
}

const req = (handle?: string) =>
  ({
    cookies: handle ? { [STORAGE_SESSION_COOKIE]: handle } : {},
  }) as unknown as Request;

describe('StorageSessionController', () => {
  it('needs nothing for managed accounts', async () => {
    const { controller } = make({
      storageDriver: 'managed',
      storageConfig: '{"driver":"managed"}',
    });
    await expect(controller.status(CURRENT, req())).resolves.toEqual({
      needed: false,
    });
  });

  it('asks a sealed account without a session to unlock', async () => {
    const { controller } = make({ storageDriver: 's3', storageSealed: 'BLOB' });
    await expect(controller.status(CURRENT, req())).resolves.toEqual({
      needed: true,
      sealed: 'BLOB',
    });
  });

  it('reports an open session as not needed', async () => {
    const { controller, sessions } = make({
      storageDriver: 's3',
      storageSealed: 'BLOB',
    });
    sessions.open.mockResolvedValue({ userId: 1, config: S3 });
    await expect(controller.status(CURRENT, req('h'))).resolves.toEqual({
      needed: false,
    });
  });

  it('hands a legacy config to its owner once for sealing', async () => {
    const { controller } = make({
      storageDriver: 's3',
      storageConfig: JSON.stringify(S3),
    });
    await expect(controller.status(CURRENT, req())).resolves.toEqual({
      needed: true,
      legacy: S3,
    });
  });

  it('opens a session, sets the cookie and purges trash', async () => {
    const { controller, sessions, vault } = make({
      storageDriver: 's3',
      storageSealed: 'BLOB',
    });
    const res = makeRes();
    await expect(
      controller.open(CURRENT, S3 as never, req('old'), res),
    ).resolves.toEqual({ ok: true });
    expect(sessions.destroy).toHaveBeenCalledWith('old');
    expect(sessions.create).toHaveBeenCalledWith(1, 'sid-1', S3);
    expect(res.cookies).toEqual([
      { name: STORAGE_SESSION_COOKIE, value: 'new-handle' },
    ]);
    await new Promise((r) => setImmediate(r));
    expect(vault.purgeExpiredTrash).toHaveBeenCalledWith('alice');
  });

  it('refuses a driver that does not match the account', async () => {
    const { controller } = make({
      storageDriver: 'webdav',
      storageSealed: 'B',
    });
    await expect(
      controller.open(CURRENT, S3 as never, req(), makeRes()),
    ).rejects.toThrow(BadRequestException);
  });

  it('migrates only the exact stored credentials', async () => {
    const { controller, users } = make({
      storageDriver: 's3',
      storageConfig: JSON.stringify(S3),
    });
    const swapped = { ...S3, s3: { ...S3.s3, bucket: 'other' }, sealed: 'X' };
    await expect(
      controller.migrate(CURRENT, swapped as never, req(), makeRes()),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.migrate(CURRENT, { ...S3 } as never, req(), makeRes()),
    ).rejects.toThrow(BadRequestException);
    expect(users.setSealedStorage).not.toHaveBeenCalled();
  });

  it('migrates a legacy config to the sealed form', async () => {
    const { controller, users, resolver, migrations } = make({
      storageDriver: 's3',
      storageConfig: JSON.stringify(S3),
    });
    const res = makeRes();
    await controller.migrate(
      CURRENT,
      { ...S3, sealed: 'SEALED' } as never,
      req(),
      res,
    );
    expect(users.setSealedStorage).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1 }),
      's3',
      'SEALED',
      undefined,
    );
    expect(resolver.invalidate).toHaveBeenCalledWith('sid-1');
    expect(migrations.runForUser).toHaveBeenCalled();
    expect(res.cookies[0].name).toBe(STORAGE_SESSION_COOKIE);
  });
});
