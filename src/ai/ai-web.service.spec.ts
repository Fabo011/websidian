import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiConfig } from '../config/configuration';
import { AiHttpService } from './ai-http.service';
import { AiWebService, FETCH_TEXT_MAX, htmlToText } from './ai-web.service';

function makeService(ai: Partial<AiConfig>) {
  const http = { request: jest.fn() };
  const config = {
    get: () => ({
      ai: {
        enabled: true,
        relayEnabled: false,
        searchProvider: 'none',
        searchUrl: '',
        searchApiKey: '',
        ...ai,
      },
    }),
  };
  const service = new AiWebService(
    http as unknown as AiHttpService,
    config as unknown as ConfigService,
  );
  return { service, http };
}

const json = (obj: unknown, status = 200) => ({
  status,
  headers: { 'content-type': 'application/json' },
  body: Buffer.from(JSON.stringify(obj)),
});

describe('htmlToText', () => {
  it('drops scripts/styles, keeps text, decodes entities and the title', () => {
    const { title, text } = htmlToText(
      '<html><head><title>Hi &amp; bye</title><style>x{}</style></head>' +
        '<body><script>alert(1)</script><p>One&nbsp;two</p><p>&#65;&#x42;</p></body></html>',
    );
    expect(title).toBe('Hi & bye');
    expect(text).toContain('One two');
    expect(text).toContain('AB');
    expect(text).not.toContain('alert');
    expect(text).not.toContain('x{}');
  });
});

describe('AiWebService.search', () => {
  it('reports unavailable without a backend', async () => {
    const { service } = makeService({});
    expect(service.searchAvailable).toBe(false);
    await expect(service.search('q')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('rejects an empty query', async () => {
    const { service } = makeService({
      searchProvider: 'brave',
      searchApiKey: 'k',
    });
    await expect(service.search('  ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('queries SearXNG as a trusted operator endpoint', async () => {
    const { service, http } = makeService({
      searchProvider: 'searxng',
      searchUrl: 'http://searx.internal/',
    });
    http.request.mockResolvedValue(
      json({ results: [{ title: 'T', url: 'https://a', content: 'S' }] }),
    );
    await expect(service.search('cats', 3)).resolves.toEqual([
      { title: 'T', url: 'https://a', snippet: 'S' },
    ]);
    const [url, opts] = http.request.mock.calls[0];
    expect(url).toBe('http://searx.internal/search?format=json&q=cats');
    expect(opts.trusted).toBe(true);
  });

  it('queries Brave with the subscription token and caps the count', async () => {
    const { service, http } = makeService({
      searchProvider: 'brave',
      searchApiKey: 'KEY',
    });
    http.request.mockResolvedValue(
      json({
        web: {
          results: [
            { title: 'T', url: 'https://b', description: '<b>bold</b>' },
          ],
        },
      }),
    );
    const out = await service.search('x', 50);
    expect(out[0].snippet).toBe('bold');
    const [url, opts] = http.request.mock.calls[0];
    expect(url).toContain('count=10');
    expect(opts.headers['X-Subscription-Token']).toBe('KEY');
  });

  it('posts to Tavily with a bearer key', async () => {
    const { service, http } = makeService({
      searchProvider: 'tavily',
      searchApiKey: 'TV',
    });
    http.request.mockResolvedValue(json({ results: [] }));
    await service.search('x');
    const [, opts] = http.request.mock.calls[0];
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer TV');
    expect(JSON.parse(opts.body)).toEqual({ query: 'x', max_results: 5 });
  });

  it('maps backend failures to 502', async () => {
    const { service, http } = makeService({
      searchProvider: 'tavily',
      searchApiKey: 'TV',
    });
    http.request.mockResolvedValue(json({}, 500));
    await expect(service.search('x')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });
});

describe('AiWebService.fetchPage', () => {
  it('fetches untrusted URLs through the guard and returns readable text', async () => {
    const { service, http } = makeService({});
    http.request.mockResolvedValue({
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      body: Buffer.from('<title>Page</title><p>Body</p>'),
    });
    await expect(service.fetchPage('https://example.com')).resolves.toEqual({
      url: 'https://example.com',
      title: 'Page',
      text: expect.stringContaining('Body'),
      truncated: false,
    });
    expect(http.request.mock.calls[0][1].trusted).toBeUndefined();
  });

  it('follows redirects hop by hop, each validated again', async () => {
    const { service, http } = makeService({});
    http.request
      .mockResolvedValueOnce({
        status: 301,
        headers: { location: '/next' },
        body: Buffer.alloc(0),
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: { 'content-type': 'text/plain' },
        body: Buffer.from('ok'),
      });
    const page = await service.fetchPage('https://example.com/start');
    expect(page.url).toBe('https://example.com/next');
    expect(http.request).toHaveBeenCalledTimes(2);
  });

  it('gives up after too many redirects', async () => {
    const { service, http } = makeService({});
    http.request.mockResolvedValue({
      status: 302,
      headers: { location: 'https://example.com/loop' },
      body: Buffer.alloc(0),
    });
    await expect(
      service.fetchPage('https://example.com'),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('truncates long pages', async () => {
    const { service, http } = makeService({});
    http.request.mockResolvedValue({
      status: 200,
      headers: { 'content-type': 'text/plain' },
      body: Buffer.from('a'.repeat(FETCH_TEXT_MAX + 10)),
    });
    const page = await service.fetchPage('https://example.com');
    expect(page.truncated).toBe(true);
    expect(page.text.length).toBe(FETCH_TEXT_MAX);
  });

  it('refuses binary content', async () => {
    const { service, http } = makeService({});
    http.request.mockResolvedValue({
      status: 200,
      headers: { 'content-type': 'image/png' },
      body: Buffer.alloc(4),
    });
    await expect(
      service.fetchPage('https://example.com'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('passes the SSRF guard rejection through unchanged', async () => {
    const { service, http } = makeService({});
    http.request.mockRejectedValue(new BadRequestException('private'));
    await expect(
      service.fetchPage('http://169.254.169.254'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
