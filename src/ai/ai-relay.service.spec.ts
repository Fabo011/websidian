import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { EventEmitter } from 'events';
import { AiHttpService } from './ai-http.service';
import { AiRelayService, assertRelayTarget } from './ai-relay.service';

function makeService(relayEnabled: boolean) {
  const http = { open: jest.fn() };
  const config = {
    get: () => ({ ai: { enabled: true, relayEnabled } }),
  };
  return {
    service: new AiRelayService(
      http as unknown as AiHttpService,
      config as unknown as ConfigService,
    ),
    http,
  };
}

function fakeRes() {
  const res = new EventEmitter() as EventEmitter & {
    status: jest.Mock;
    setHeader: jest.Mock;
    write: jest.Mock;
    end: jest.Mock;
    writableEnded: boolean;
  };
  res.status = jest.fn().mockReturnValue(res);
  res.setHeader = jest.fn();
  res.write = jest.fn();
  res.writableEnded = false;
  res.end = jest.fn(() => {
    res.writableEnded = true;
  });
  return res;
}

describe('assertRelayTarget', () => {
  it('accepts the OpenAI-compatible paths with the right method', () => {
    expect(
      assertRelayTarget('https://api.example.com/v1/chat/completions', 'POST')
        .hostname,
    ).toBe('api.example.com');
    expect(() =>
      assertRelayTarget('https://api.example.com/v1/models', 'GET'),
    ).not.toThrow();
  });

  it.each([
    ['http://api.example.com/v1/chat/completions', 'POST'],
    ['https://api.example.com/v1/files', 'POST'],
    ['https://u:p@api.example.com/v1/models', 'GET'],
    ['https://api.example.com/v1/models', 'POST'],
    ['https://api.example.com/v1/chat/completions', 'GET'],
    ['not a url', 'GET'],
  ])('refuses %s (%s)', (url, method) => {
    expect(() => assertRelayTarget(url, method)).toThrow(BadRequestException);
  });
});

describe('AiRelayService.forward', () => {
  it('refuses when the operator disabled the relay', async () => {
    const { service } = makeService(false);
    expect(service.enabled).toBe(false);
    await expect(
      service.forward(
        { url: 'https://a.example/v1/models', method: 'GET' },
        fakeRes() as unknown as Response,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forwards with a bearer key and streams the answer back', async () => {
    const { service, http } = makeService(true);
    const up = new EventEmitter() as EventEmitter & {
      statusCode: number;
      headers: Record<string, string>;
    };
    up.statusCode = 200;
    up.headers = { 'content-type': 'text/event-stream' };
    http.open.mockResolvedValue({ res: up, abort: jest.fn() });
    const res = fakeRes();
    const done = service.forward(
      {
        url: 'https://a.example/v1/chat/completions',
        apiKey: 'sk-1',
        payload: { model: 'm', stream: true },
      },
      res as unknown as Response,
    );
    await new Promise((r) => setImmediate(r));
    up.emit('data', Buffer.from('data: 1\n\n'));
    up.emit('end');
    await done;
    const [url, opts] = http.open.mock.calls[0];
    expect(url).toBe('https://a.example/v1/chat/completions');
    expect(opts.headers.Authorization).toBe('Bearer sk-1');
    expect(JSON.parse(opts.body)).toEqual({ model: 'm', stream: true });
    expect(opts.trusted).toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.write).toHaveBeenCalledWith(Buffer.from('data: 1\n\n'));
    expect(res.end).toHaveBeenCalled();
  });

  it('aborts the upstream call when the browser goes away', async () => {
    const { service, http } = makeService(true);
    const up = new EventEmitter() as EventEmitter & {
      statusCode: number;
      headers: Record<string, string>;
    };
    up.statusCode = 200;
    up.headers = {};
    const abort = jest.fn();
    http.open.mockResolvedValue({ res: up, abort });
    const res = fakeRes();
    const done = service.forward(
      { url: 'https://a.example/v1/models', method: 'GET' },
      res as unknown as Response,
    );
    await new Promise((r) => setImmediate(r));
    res.emit('close');
    expect(abort).toHaveBeenCalled();
    up.emit('end');
    await done;
  });
});
