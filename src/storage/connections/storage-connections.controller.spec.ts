import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { EventEmitter } from 'events';
import { StorageConnectionsController } from './storage-connections.controller';

const CURRENT = { id: 1, username: 'alice', storageId: 'sid' };
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

function make(opts: { userStorageEnabled?: boolean } = {}) {
  const user = { id: 1, storageId: 'sid', activeConnectionId: A };
  const conns: Record<string, { id: string; driver: string; sealed: string }> =
    {
      [A]: { id: A, driver: 'webdav', sealed: 'SA' },
      [B]: { id: B, driver: 'webdav', sealed: 'SB' },
    };
  const service = {
    ensureFromUser: jest.fn(),
    list: jest.fn(async () => Object.values(conns)),
    view: jest.fn((c) => c),
    get: jest.fn(async (_u: number, id: string) => {
      if (!conns[id]) throw new BadRequestException('nf');
      return conns[id];
    }),
    create: jest.fn(async () => ({ id: B })),
    activate: jest.fn(async () => undefined),
    copyVault: jest.fn(async (_s, _t, _sid, _m, onProgress) => {
      onProgress({ done: 1, total: 1, copied: 1, skipped: 0 });
      return { done: 1, total: 1, copied: 1, skipped: 0 };
    }),
    listFiles: jest.fn(async () => ['a.md', 'b.md']),
  };
  const users = { findById: jest.fn(async () => user) };
  const source = {};
  const resolver = {
    getForStorageId: jest.fn(async () => source),
    globalStorageProvider: {},
  };
  const config = {
    get: jest.fn().mockReturnValue({
      userStorageEnabled: opts.userStorageEnabled ?? true,
      managedStorageAvailable: false,
    }),
  } as unknown as ConfigService;
  const controller = new StorageConnectionsController(
    service as never,
    users as never,
    resolver as never,
    config,
  );
  return { controller, service, user, resolver, source };
}

const DAV = {
  driver: 'webdav' as const,
  webdav: {
    url: 'https://dav.example.com/remote.php/dav',
    username: 'u',
    password: 'p',
  },
};

function streamRes() {
  const out: string[] = [];
  const res = {
    setHeader: jest.fn(),
    write: (s: string) => out.push(s),
    end: jest.fn(),
  };
  return { res: res as unknown as Response, out };
}

describe('StorageConnectionsController', () => {
  it('is off without bring-your-own storage', async () => {
    const { controller } = make({ userStorageEnabled: false });
    await expect(controller.list(CURRENT)).rejects.toThrow(ForbiddenException);
  });

  it('lists connections with the active id', async () => {
    const { controller, service } = make();
    const r = await controller.list(CURRENT);
    expect(r.activeId).toBe(A);
    expect(r.connections).toHaveLength(2);
    expect(service.ensureFromUser).toHaveBeenCalled();
  });

  it('refuses managed storage when the operator has not enabled it', async () => {
    const { controller } = make();
    await expect(
      controller.create(CURRENT, { driver: 'managed', name: 'x' } as never),
    ).rejects.toThrow(BadRequestException);
  });

  it('counts files in a target storage', async () => {
    const { controller } = make();
    await expect(
      controller.inspect(CURRENT, B, { credentials: DAV } as never),
    ).resolves.toEqual({ ok: true, fileCount: 2 });
  });

  it('refuses credentials of another storage type', async () => {
    const { controller } = make();
    await expect(
      controller.inspect(CURRENT, B, {
        credentials: { driver: 's3', s3: {} },
      } as never),
    ).rejects.toThrow(/do not match/);
  });

  it('refuses to copy into the connection already in use', async () => {
    const { controller } = make();
    const { res } = streamRes();
    await expect(
      controller.migrate(
        CURRENT,
        { targetId: A, mode: 'keep', credentials: DAV } as never,
        new EventEmitter() as unknown as Request,
        res,
      ),
    ).rejects.toThrow(/already in use/);
  });

  it('copies from the active storage, streams progress and switches', async () => {
    const { controller, service, source, user } = make();
    const { res, out } = streamRes();
    await controller.migrate(
      CURRENT,
      { targetId: B, mode: 'overwrite', credentials: DAV } as never,
      new EventEmitter() as unknown as Request,
      res,
    );
    expect(service.copyVault.mock.calls[0][0]).toBe(source);
    expect(service.copyVault.mock.calls[0][3]).toBe('overwrite');
    expect(service.activate).toHaveBeenCalledWith(
      user,
      expect.objectContaining({ id: B }),
    );
    const lines = out.map((l) => JSON.parse(l));
    expect(lines[0]).toMatchObject({ done: 1, total: 1 });
    expect(lines[lines.length - 1]).toMatchObject({ ok: true, copied: 1 });
  });

  it('does not switch when the copy stopped early', async () => {
    const { controller, service } = make();
    service.copyVault.mockResolvedValueOnce({
      done: 1,
      total: 3,
      copied: 1,
      skipped: 0,
    });
    const { res, out } = streamRes();
    await controller.migrate(
      CURRENT,
      { targetId: B, mode: 'keep', credentials: DAV } as never,
      new EventEmitter() as unknown as Request,
      res,
    );
    expect(service.activate).not.toHaveBeenCalled();
    expect(out.some((l) => l.includes('"ok":true'))).toBe(false);
  });
});
