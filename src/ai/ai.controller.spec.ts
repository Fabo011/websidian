import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { AuthenticatedUser } from '../auth/auth.types';
import { AiController } from './ai.controller';
import { AiRelayService } from './ai-relay.service';
import { AiServerModelService } from './ai-server-model.service';
import { AiSettingsService } from './ai-settings.service';
import { AiWebService } from './ai-web.service';

const USER: AuthenticatedUser = { id: 7, username: 'alice', storageId: 'sid' };

function make(enabled = true) {
  const settings = {
    get: jest.fn().mockResolvedValue({
      enabled: true,
      config: 'BLOB',
      lastBriefingDay: null,
    }),
    update: jest.fn().mockResolvedValue({ enabled: false }),
    claimBriefing: jest.fn().mockResolvedValue(true),
    releaseBriefing: jest.fn().mockResolvedValue(undefined),
  };
  const web = {
    searchAvailable: true,
    search: jest.fn().mockResolvedValue([{ title: 't' }]),
    fetchPage: jest.fn().mockResolvedValue({ url: 'u' }),
  };
  const relay = { enabled: false, forward: jest.fn() };
  const serverModel = {
    describe: jest.fn().mockReturnValue({ name: 'LM Studio' }),
    models: jest.fn().mockResolvedValue(['qwen']),
    chat: jest.fn(),
  };
  const config = { get: () => ({ ai: { enabled } }) };
  const controller = new AiController(
    settings as unknown as AiSettingsService,
    web as unknown as AiWebService,
    relay as unknown as AiRelayService,
    serverModel as unknown as AiServerModelService,
    config as unknown as ConfigService,
  );
  return { controller, settings, web, relay, serverModel };
}

describe('AiController', () => {
  it('returns settings plus server capabilities', async () => {
    const { controller, settings } = make();
    await expect(controller.get(USER)).resolves.toEqual({
      enabled: true,
      config: 'BLOB',
      lastBriefingDay: null,
      relayAvailable: false,
      searchAvailable: true,
      serverModel: { name: 'LM Studio' },
    });
    expect(settings.get).toHaveBeenCalledWith(7);
  });

  it('updates settings for the current user only', async () => {
    const { controller, settings } = make();
    await controller.update(USER, { enabled: false, config: 'X' });
    expect(settings.update).toHaveBeenCalledWith(7, {
      enabled: false,
      config: 'X',
    });
  });

  it('claims and releases briefings', async () => {
    const { controller, settings } = make();
    await expect(
      controller.claim(USER, { day: '2026-12-30' }),
    ).resolves.toEqual({ claimed: true });
    await controller.release(USER, { day: '2026-12-30' });
    expect(settings.releaseBriefing).toHaveBeenCalledWith(7, '2026-12-30');
  });

  it('proxies search and fetch', async () => {
    const { controller, web } = make();
    await expect(controller.search({ query: 'q', count: 2 })).resolves.toEqual({
      results: [{ title: 't' }],
    });
    expect(web.search).toHaveBeenCalledWith('q', 2);
    await controller.fetch({ url: 'https://a' });
    expect(web.fetchPage).toHaveBeenCalledWith('https://a');
  });

  it('lists and calls the server model in OpenAI shape', async () => {
    const { controller, serverModel } = make();
    await expect(controller.serverModels()).resolves.toEqual({
      data: [{ id: 'qwen' }],
    });
    const res = {} as Response;
    await controller.serverChat({ model: 'qwen' }, res);
    expect(serverModel.chat).toHaveBeenCalledWith({ model: 'qwen' }, res);
  });

  it('refuses every route when AI Mode is disabled by the operator', async () => {
    const { controller, relay } = make(false);
    await expect(controller.get(USER)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(controller.update(USER, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(controller.search({ query: 'q' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(controller.fetch({ url: 'https://a' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      controller.relayCall({ url: 'https://a' }, {} as Response),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.serverModels()).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(relay.forward).not.toHaveBeenCalled();
  });
});
