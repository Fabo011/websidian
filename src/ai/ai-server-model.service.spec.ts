import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { EventEmitter } from 'events';
import { AiConfig } from '../config/configuration';
import { AiHttpService } from './ai-http.service';
import { AiServerModelService } from './ai-server-model.service';

function make(ai: Partial<AiConfig>) {
  const http = { request: jest.fn(), open: jest.fn() };
  const config = {
    get: () => ({
      ai: {
        enabled: true,
        providerUrl: 'http://lmstudio.lan:1234/v1',
        providerApiKey: '',
        providerModels: [],
        providerName: 'LM Studio',
        ...ai,
      },
    }),
  };
  return {
    service: new AiServerModelService(
      http as unknown as AiHttpService,
      config as unknown as ConfigService,
    ),
    http,
  };
}

const modelsRes = (ids: string[]) => ({
  status: 200,
  headers: {},
  body: Buffer.from(JSON.stringify({ data: ids.map((id) => ({ id })) })),
});

describe('AiServerModelService', () => {
  it('is unavailable without AI_PROVIDER_URL and never leaks the URL', async () => {
    const off = make({ providerUrl: '' });
    expect(off.service.available).toBe(false);
    expect(off.service.describe()).toBeNull();
    await expect(off.service.models()).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(make({}).service.describe()).toEqual({ name: 'LM Studio' });
  });

  it('uses the configured allow-list without calling upstream', async () => {
    const { service, http } = make({ providerModels: ['a', 'b'] });
    await expect(service.models()).resolves.toEqual(['a', 'b']);
    expect(http.request).not.toHaveBeenCalled();
  });

  it('lists upstream models as a trusted internal endpoint, with the key, and caches', async () => {
    const { service, http } = make({ providerApiKey: 'SECRET' });
    http.request.mockResolvedValue(modelsRes(['qwen', 'llama']));
    await expect(service.models()).resolves.toEqual(['qwen', 'llama']);
    await service.models();
    expect(http.request).toHaveBeenCalledTimes(1);
    const [url, opts] = http.request.mock.calls[0];
    expect(url).toBe('http://lmstudio.lan:1234/v1/models');
    expect(opts.trusted).toBe(true);
    expect(opts.headers.Authorization).toBe('Bearer SECRET');
  });

  it('maps an unreachable upstream to 502', async () => {
    const { service, http } = make({});
    http.request.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(service.models()).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('drops unknown body keys and refuses models outside the allow-list', async () => {
    const { service } = make({ providerModels: ['qwen'] });
    await expect(
      service.sanitize({ model: 'qwen', messages: [], evil: 1, stream: true }),
    ).resolves.toEqual({ model: 'qwen', messages: [], stream: true });
    await expect(
      service.sanitize({ model: 'gpt-x', messages: [] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.sanitize({ messages: [] })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('streams the chat answer back from the operator endpoint', async () => {
    const { service, http } = make({ providerModels: ['qwen'] });
    const up = new EventEmitter() as EventEmitter & {
      statusCode: number;
      headers: Record<string, string>;
    };
    up.statusCode = 200;
    up.headers = { 'content-type': 'text/event-stream' };
    http.open.mockResolvedValue({ res: up, abort: jest.fn() });
    const res = Object.assign(new EventEmitter(), {
      status: jest.fn(),
      setHeader: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
      writableEnded: false,
    });
    res.status.mockReturnValue(res);
    const done = service.chat(
      { model: 'qwen', messages: [{ role: 'user', content: 'hi' }] },
      res as unknown as Response,
    );
    await new Promise((r) => setImmediate(r));
    up.emit('data', Buffer.from('data: x\n\n'));
    up.emit('end');
    await done;
    const [url, opts] = http.open.mock.calls[0];
    expect(url).toBe('http://lmstudio.lan:1234/v1/chat/completions');
    expect(opts.trusted).toBe(true);
    expect(res.write).toHaveBeenCalledWith(Buffer.from('data: x\n\n'));
  });
});
