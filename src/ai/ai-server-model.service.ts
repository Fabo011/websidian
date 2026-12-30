import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { AiConfig, AppConfig } from '../config/configuration';
import { AiHttpService, pipeUpstream } from './ai-http.service';

/** Body keys forwarded to the operator's model; everything else is dropped. */
const ALLOWED_KEYS = [
  'model',
  'messages',
  'tools',
  'tool_choice',
  'stream',
  'stream_options',
  'temperature',
  'top_p',
  'max_tokens',
  'stop',
];

const MODELS_TTL_MS = 5 * 60_000;

/**
 * The operator's own model, offered to every user (AI_PROVIDER_URL). Typical
 * setups: LM Studio / Ollama / vLLM on the same host or LAN, or a LiteLLM
 * gateway in front of several providers. Calls are proxied here so the
 * endpoint may be internal and its key stays on the server. The endpoint is
 * operator-configured and therefore trusted (no SSRF guard), like the
 * operator's storage backend. Prompts pass this server in plaintext on their
 * way to the operator's model — the UI tells users so before they pick it.
 */
@Injectable()
export class AiServerModelService {
  private readonly logger = new Logger(AiServerModelService.name);
  private cache: { at: number; models: string[] } | null = null;

  constructor(
    private readonly http: AiHttpService,
    private readonly config: ConfigService,
  ) {}

  private get ai(): AiConfig {
    return this.config.get<AppConfig>('app').ai;
  }

  get available(): boolean {
    return Boolean(this.ai.enabled && this.ai.providerUrl);
  }

  /** Public description for the settings page (no URL, no key). */
  describe(): { name: string } | null {
    return this.available ? { name: this.ai.providerName } : null;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      Accept: 'application/json, text/event-stream',
    };
    if (this.ai.providerApiKey) {
      h.Authorization = `Bearer ${this.ai.providerApiKey}`;
    }
    return h;
  }

  async models(): Promise<string[]> {
    if (!this.available) throw new NotFoundException('No server model.');
    if (this.ai.providerModels.length) return [...this.ai.providerModels];
    if (this.cache && Date.now() - this.cache.at < MODELS_TTL_MS) {
      return this.cache.models;
    }
    let res;
    try {
      res = await this.http.request(`${this.ai.providerUrl}/models`, {
        trusted: true,
        headers: this.headers(),
      });
    } catch (err) {
      this.logger.warn(`Server model list failed: ${String(err)}`);
      throw new BadGatewayException('The server model is not reachable.');
    }
    if (res.status < 200 || res.status >= 300) {
      throw new BadGatewayException('The server model is not reachable.');
    }
    let ids: string[] = [];
    try {
      const data = JSON.parse(res.body.toString('utf8')) as {
        data?: Array<{ id?: string }>;
      };
      ids = (data.data || []).map((m) => String(m.id || '')).filter(Boolean);
    } catch {
      throw new BadGatewayException('The server model answered garbage.');
    }
    this.cache = { at: Date.now(), models: ids };
    return ids;
  }

  /** Keep only known keys and refuse models the operator did not allow. */
  async sanitize(
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const k of ALLOWED_KEYS) if (body[k] !== undefined) out[k] = body[k];
    if (typeof out.model !== 'string' || !out.model) {
      throw new BadRequestException('model is required.');
    }
    if (!Array.isArray(out.messages)) {
      throw new BadRequestException('messages are required.');
    }
    const allowed = await this.models();
    if (allowed.length && !allowed.includes(out.model)) {
      throw new BadRequestException('This model is not offered here.');
    }
    return out;
  }

  async chat(body: Record<string, unknown>, res: Response): Promise<void> {
    if (!this.available) throw new NotFoundException('No server model.');
    const payload = JSON.stringify(await this.sanitize(body || {}));
    let upstream;
    try {
      upstream = await this.http.open(
        `${this.ai.providerUrl}/chat/completions`,
        {
          method: 'POST',
          trusted: true,
          headers: { ...this.headers(), 'Content-Type': 'application/json' },
          body: payload,
          timeoutMs: 300_000,
        },
      );
    } catch (err) {
      this.logger.warn(`Server model call failed: ${String(err)}`);
      throw new BadGatewayException('The server model is not reachable.');
    }
    await pipeUpstream(upstream, res);
  }
}
