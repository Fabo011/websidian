import { BadRequestException, Injectable } from '@nestjs/common';
import {
  IncomingHttpHeaders,
  IncomingMessage,
  request as httpRequest,
} from 'http';
import { request as httpsRequest } from 'https';
import type { Response } from 'express';
import {
  assertPublicHttpUrl,
  guardedHttpAgent,
  guardedHttpsAgent,
} from '../common/ssrf-guard';

export interface AiHttpOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  /** Abort the whole exchange after this many milliseconds. */
  timeoutMs?: number;
  /** Refuse (and abort) a response body larger than this. */
  maxBytes?: number;
  /**
   * Operator-configured endpoint (e.g. their own SearXNG). Trusted like the
   * operator's storage backend: it may live on an internal address, so the SSRF
   * guard is skipped. Never set for a URL a user supplied.
   */
  trusted?: boolean;
}

export interface AiHttpResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Outbound HTTP for AI Mode (web search, page fetch, model relay). Every
 * user-supplied URL goes through the SSRF guard: a synchronous scheme/IP-literal
 * check and agents that re-resolve DNS at connect time and refuse private
 * addresses. Redirects are never followed implicitly; callers that want them
 * re-enter {@link request} so each hop is validated again.
 */
@Injectable()
export class AiHttpService {
  /** Open a request and resolve with the upstream response stream. */
  open(
    rawUrl: string,
    opts: AiHttpOptions = {},
  ): Promise<{ res: IncomingMessage; abort: () => void }> {
    if (!opts.trusted) assertPublicHttpUrl(rawUrl, 'URL');
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      throw new BadRequestException('URL is not a valid URL.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new BadRequestException('URL must use http or https.');
    }
    const isHttps = url.protocol === 'https:';
    const agent = opts.trusted
      ? undefined
      : isHttps
        ? guardedHttpsAgent
        : guardedHttpAgent;
    const send = isHttps ? httpsRequest : httpRequest;
    const headers: Record<string, string> = {
      'User-Agent': 'websidian-ai/1.0',
      ...(opts.headers || {}),
    };
    if (opts.body !== undefined) {
      headers['Content-Length'] = String(Buffer.byteLength(opts.body));
    }
    return new Promise((resolve, reject) => {
      const req = send(url, { method: opts.method || 'GET', headers, agent });
      const timer = setTimeout(
        () => req.destroy(new Error('Upstream request timed out.')),
        opts.timeoutMs || DEFAULT_TIMEOUT_MS,
      );
      const abort = () => {
        clearTimeout(timer);
        req.destroy();
      };
      req.on('response', (res) => {
        res.on('end', () => clearTimeout(timer));
        res.on('close', () => clearTimeout(timer));
        resolve({ res, abort });
      });
      req.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      if (opts.body !== undefined) req.write(opts.body);
      req.end();
    });
  }

  /** Perform a request and buffer the (size-capped) response body. */
  async request(
    rawUrl: string,
    opts: AiHttpOptions = {},
  ): Promise<AiHttpResponse> {
    const { res, abort } = await this.open(rawUrl, opts);
    const max = opts.maxBytes || DEFAULT_MAX_BYTES;
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > max) {
          abort();
          reject(new BadRequestException('Upstream response is too large.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () =>
        resolve({
          status: res.statusCode || 0,
          headers: res.headers,
          body: Buffer.concat(chunks),
        }),
      );
      res.on('error', reject);
    });
  }
}

/**
 * Stream an upstream (model) response straight back to the browser: status,
 * content type and body chunks, nothing buffered or logged. Aborts the
 * upstream call when the browser goes away so no tokens are wasted.
 */
export async function pipeUpstream(
  upstream: { res: IncomingMessage; abort: () => void },
  res: Response,
): Promise<void> {
  const { res: up, abort } = upstream;
  res.status(up.statusCode || 502);
  res.setHeader(
    'Content-Type',
    String(up.headers['content-type'] || 'application/json'),
  );
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.on('close', () => {
    if (!res.writableEnded) abort();
  });
  await new Promise<void>((resolve) => {
    up.on('data', (chunk: Buffer) => res.write(chunk));
    up.on('end', () => {
      res.end();
      resolve();
    });
    up.on('error', () => {
      res.end();
      resolve();
    });
  });
}
