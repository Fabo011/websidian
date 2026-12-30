import { BadRequestException } from '@nestjs/common';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { AiHttpService } from './ai-http.service';

describe('AiHttpService', () => {
  const http = new AiHttpService();

  it.each([
    'http://127.0.0.1/',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.1/',
    'http://[::1]/',
    'file:///etc/passwd',
  ])('refuses untrusted internal target %s before connecting', async (url) => {
    await expect(http.request(url)).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('trusted operator endpoint', () => {
    let server: Server;
    let base: string;

    beforeAll(async () => {
      server = createServer((req, res) => {
        if (req.url === '/big') {
          res.end('x'.repeat(5000));
          return;
        }
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ method: req.method, body }));
        });
      });
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterAll(() => new Promise<void>((r) => server.close(() => r())));

    it('reaches a local address only when trusted, and sends the body', async () => {
      const res = await http.request(`${base}/echo`, {
        trusted: true,
        method: 'POST',
        body: 'hello',
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body.toString())).toEqual({
        method: 'POST',
        body: 'hello',
      });
    });

    it('aborts a body larger than maxBytes', async () => {
      await expect(
        http.request(`${base}/big`, { trusted: true, maxBytes: 100 }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
