import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { AppConfig } from '../config/configuration';
import { AiHttpService, pipeUpstream } from './ai-http.service';
import { RelayDto } from './dto/ai.dto';

/** Upstream paths the relay will forward to; anything else is refused. */
const ALLOWED_SUFFIXES = ['/chat/completions', '/models'];

/** Validate a relay target and return it parsed. Exported for tests. */
export function assertRelayTarget(rawUrl: string, method: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new BadRequestException('url is not a valid URL.');
  }
  if (url.protocol !== 'https:') {
    throw new BadRequestException('The relay only forwards to https URLs.');
  }
  if (url.username || url.password) {
    throw new BadRequestException('Credentials in the URL are not allowed.');
  }
  const path = url.pathname.replace(/\/+$/, '');
  const suffix = ALLOWED_SUFFIXES.find((s) => path.endsWith(s));
  if (!suffix) {
    throw new BadRequestException(
      'The relay only forwards to /chat/completions or /models.',
    );
  }
  if (suffix === '/models' && method !== 'GET') {
    throw new BadRequestException('/models is read with GET.');
  }
  if (suffix === '/chat/completions' && method !== 'POST') {
    throw new BadRequestException('/chat/completions is called with POST.');
  }
  return url;
}

/**
 * Optional pass-through for model endpoints that do not answer browser CORS
 * preflights. Off unless the operator sets AI_RELAY_ENABLED. It is deliberately
 * narrow: https only, public addresses only (SSRF guard), only the two
 * OpenAI-compatible paths, no request or response is ever stored or logged,
 * and the streamed answer is piped straight back to the browser.
 */
@Injectable()
export class AiRelayService {
  constructor(
    private readonly http: AiHttpService,
    private readonly config: ConfigService,
  ) {}

  get enabled(): boolean {
    const ai = this.config.get<AppConfig>('app').ai;
    return ai.enabled && ai.relayEnabled;
  }

  async forward(dto: RelayDto, res: Response): Promise<void> {
    if (!this.enabled) {
      throw new ForbiddenException('The AI relay is disabled on this server.');
    }
    const method = dto.method || 'POST';
    const url = assertRelayTarget(dto.url, method);
    const headers: Record<string, string> = {
      Accept: 'application/json, text/event-stream',
    };
    if (dto.apiKey) headers.Authorization = `Bearer ${dto.apiKey}`;
    let body: string | undefined;
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(dto.payload || {});
    }
    let upstream;
    try {
      upstream = await this.http.open(url.toString(), {
        method,
        headers,
        body,
        timeoutMs: 300_000,
      });
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadGatewayException('The model endpoint could not be reached.');
    }
    await pipeUpstream(upstream, res);
  }
}
