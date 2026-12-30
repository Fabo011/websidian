import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiConfig, AppConfig } from '../config/configuration';
import { AiHttpService } from './ai-http.service';

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface FetchedPage {
  url: string;
  title: string;
  text: string;
  truncated: boolean;
}

/** Longest page text handed back to the model. */
export const FETCH_TEXT_MAX = 20_000;
const MAX_REDIRECTS = 3;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Decode the handful of HTML entities that matter for readable text. */
function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n =
        code[1] === 'x' || code[1] === 'X'
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000
        ? String.fromCodePoint(n)
        : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Turn an HTML document into plain readable text plus its <title>. */
export function htmlToText(html: string): { title: string; text: string } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch
    ? decodeEntities(titleMatch[1]).replace(/\s+/g, ' ').trim()
    : '';
  const text = decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(
        /<(script|style|noscript|svg|template|head)[^>]*>[\s\S]*?<\/\1>/gi,
        ' ',
      )
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v\r]+/g, ' ')
    .replace(/\n\s*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text };
}

/**
 * Web access for the in-browser AI agent: a search proxy over the operator's
 * configured backend (so no search API key ever reaches a browser) and a
 * readable-text page fetcher behind the SSRF guard.
 */
@Injectable()
export class AiWebService {
  private readonly logger = new Logger(AiWebService.name);

  constructor(
    private readonly http: AiHttpService,
    private readonly config: ConfigService,
  ) {}

  private get ai(): AiConfig {
    return this.config.get<AppConfig>('app').ai;
  }

  /** Whether a search backend is configured. */
  get searchAvailable(): boolean {
    const ai = this.ai;
    if (ai.searchProvider === 'searxng') return Boolean(ai.searchUrl);
    if (ai.searchProvider === 'brave' || ai.searchProvider === 'tavily') {
      return Boolean(ai.searchApiKey);
    }
    return false;
  }

  async search(query: string, count = 5): Promise<WebSearchResult[]> {
    const q = (query || '').trim();
    if (!q) throw new BadRequestException('query is required.');
    if (!this.searchAvailable) {
      throw new ServiceUnavailableException('Web search is not configured.');
    }
    const n = Math.max(1, Math.min(10, count));
    const ai = this.ai;
    try {
      if (ai.searchProvider === 'searxng') return await this.searxng(q, n);
      if (ai.searchProvider === 'brave') return await this.brave(q, n);
      return await this.tavily(q, n);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      this.logger.warn(`Web search failed: ${String(err)}`);
      throw new BadGatewayException('The web search service failed.');
    }
  }

  private parseJson(res: { status: number; body: Buffer }): unknown {
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`search backend answered ${res.status}`);
    }
    return JSON.parse(res.body.toString('utf8'));
  }

  private async searxng(q: string, n: number): Promise<WebSearchResult[]> {
    const base = this.ai.searchUrl.replace(/\/+$/, '');
    const url = `${base}/search?format=json&q=${encodeURIComponent(q)}`;
    // The operator's own SearXNG may sit on an internal network.
    const data = this.parseJson(
      await this.http.request(url, {
        trusted: true,
        headers: { Accept: 'application/json' },
      }),
    ) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    return (data.results || []).slice(0, n).map((r) => ({
      title: String(r.title || ''),
      url: String(r.url || ''),
      snippet: String(r.content || ''),
    }));
  }

  private async brave(q: string, n: number): Promise<WebSearchResult[]> {
    const url = `https://api.search.brave.com/res/v1/web/search?count=${n}&q=${encodeURIComponent(q)}`;
    const data = this.parseJson(
      await this.http.request(url, {
        trusted: true,
        headers: {
          Accept: 'application/json',
          'X-Subscription-Token': this.ai.searchApiKey,
        },
      }),
    ) as {
      web?: {
        results?: Array<{ title?: string; url?: string; description?: string }>;
      };
    };
    return (data.web?.results || []).slice(0, n).map((r) => ({
      title: String(r.title || ''),
      url: String(r.url || ''),
      snippet: htmlToText(String(r.description || '')).text,
    }));
  }

  private async tavily(q: string, n: number): Promise<WebSearchResult[]> {
    const data = this.parseJson(
      await this.http.request('https://api.tavily.com/search', {
        method: 'POST',
        trusted: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.ai.searchApiKey}`,
        },
        body: JSON.stringify({ query: q, max_results: n }),
      }),
    ) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    return (data.results || []).slice(0, n).map((r) => ({
      title: String(r.title || ''),
      url: String(r.url || ''),
      snippet: String(r.content || ''),
    }));
  }

  /**
   * Fetch a public web page and return its readable text. Every hop of a
   * redirect chain is re-validated against the SSRF guard.
   */
  async fetchPage(rawUrl: string): Promise<FetchedPage> {
    let url = (rawUrl || '').trim();
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      let res;
      try {
        res = await this.http.request(url, {
          headers: { Accept: 'text/html,text/plain,application/json;q=0.9' },
          timeoutMs: 20_000,
        });
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        throw new BadGatewayException('The page could not be fetched.');
      }
      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        url = new URL(String(res.headers.location), url).toString();
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        throw new BadGatewayException(`The page answered ${res.status}.`);
      }
      const type = String(res.headers['content-type'] || '').toLowerCase();
      const raw = res.body.toString('utf8');
      let title = '';
      let text: string;
      if (type.includes('html')) {
        ({ title, text } = htmlToText(raw));
      } else if (
        type.startsWith('text/') ||
        type.includes('json') ||
        type.includes('xml') ||
        !type
      ) {
        text = raw;
      } else {
        throw new BadRequestException('Only text and HTML pages can be read.');
      }
      const truncated = text.length > FETCH_TEXT_MAX;
      return {
        url,
        title,
        text: truncated ? text.slice(0, FETCH_TEXT_MAX) : text,
        truncated,
      };
    }
    throw new BadGatewayException('Too many redirects.');
  }
}
