import { readFileSync } from 'fs';
import { isAbsolute, join, resolve } from 'path';

const DRIVERS = ['local', 's3', 'webdav'] as const;
const WEBDAV_AUTH_TYPES = ['auto', 'password', 'digest', 'none'] as const;

export type DatabaseType = 'sqlite' | 'postgres';
export type StorageDriver = (typeof DRIVERS)[number];

/**
 * The storage plans a user can be on. There is a single paid tier ("plus")
 * on top of the free allowance. Its size and price are configurable via the
 * environment (STORAGE_PLUS_GB / PRICE_PLUS).
 */
export type PlanTier = 'free' | 'plus';
/** Themes the UI ships. Mirrors WOUiState.THEMES in public/js/wo-ui-state.js. */
export type AppTheme = 'light' | 'dark' | 'cat';

const GIB = 1024 * 1024 * 1024;

/** Per-plan storage allowance in bytes. */
export interface TierConfig {
  free: number;
  plus: number;
}

/** Stripe billing configuration (all values come from the environment). */
export interface StripeConfig {
  /** Whether the billing feature is switched on (drives tiers + dashboard UI). */
  enabled: boolean;
  /** Whether Stripe is fully configured so checkout actually works. */
  ready: boolean;
  secretKey: string;
  /** Recurring (annual) price id for the single paid plan. */
  priceIdPlus: string;
  /** Absolute base URL of this app, used to build redirect URLs. */
  appUrl: string;
}

export interface PostgresConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl: boolean;
}

export type StorageConfig =
  | { driver: 'local' }
  | { driver: 's3'; s3: S3Config }
  | { driver: 'webdav'; webdav: WebdavConfig };

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Use path-style addressing (required by MinIO and some S3-compatibles). */
  forcePathStyle: boolean;
  /** Optional key prefix so multiple apps can share one bucket. */
  prefix: string;
}

/** WebDAV auth scheme, mirrors the lib's AuthType (token/ha1 left out for now). */
export type WebdavAuthType = 'auto' | 'password' | 'digest' | 'none';

export interface WebdavConfig {
  /** Server base URL — passed as createClient(remoteURL). */
  url: string;
  /** Basic/Digest username. Empty = unauthenticated connection. */
  username: string;
  /** Basic/Digest password. */
  password: string;
  /**
   * Authentication scheme. The client auto-detects None vs Password when
   * 'auto'; 'digest' must be explicit. Maps to the lib's AuthType.
   */
  authType: WebdavAuthType;
  /**
   * Optional path prefix under the server root for namespacing, so multiple
   * apps can share one WebDAV account. Analogous to S3Config.prefix.
   */
  basePath: string;
}

/**
 * Operator settings for AI Mode. The model itself is always chosen and paid by
 * the user (OpenRouter sign-in or any OpenAI-compatible endpoint); the agent
 * runs in the browser so encrypted notes are never decrypted on the server.
 */
export interface AiConfig {
  /** Master switch for AI Mode (AI_ENABLED). Default true. */
  enabled: boolean;
  /**
   * Allow the optional server relay for model endpoints that do not send CORS
   * headers (AI_RELAY_ENABLED). Prompts then transit this server in plaintext
   * (never stored or logged). Default false.
   */
  relayEnabled: boolean;
  /** Web search backend for the AI web_search tool (AI_SEARCH_PROVIDER). */
  searchProvider: AiSearchProvider;
  /** Base URL of the operator's SearXNG instance (AI_SEARCH_URL). */
  searchUrl: string;
  /** API key for Brave Search / Tavily (AI_SEARCH_API_KEY). */
  searchApiKey: string;
  /**
   * Operator-provided model for all users (AI_PROVIDER_URL): base URL of any
   * OpenAI-compatible server — LM Studio, Ollama, vLLM, LiteLLM, a cloud API.
   * Empty = none offered. Calls are proxied by this server, so the endpoint may
   * be internal and its key never reaches a browser.
   */
  providerUrl: string;
  /** Bearer key for {@link providerUrl} (AI_PROVIDER_API_KEY). Optional. */
  providerApiKey: string;
  /**
   * Models users may pick (AI_PROVIDER_MODELS, comma-separated). Empty = every
   * model the endpoint lists.
   */
  providerModels: string[];
  /** Display name shown to users (AI_PROVIDER_NAME). */
  providerName: string;
}

export interface AppConfig {
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  dataRoot: string;
  allowRegistration: boolean;
  /**
   * Maximum number of registered users. 0 means unlimited.
   * Set MAX_REGISTRATIONS to cap sign-ups while the server is still small;
   * raise it or leave it unset as capacity grows.
   */
  maxRegistrations: number;
  cookieSecure: boolean;
  /**
   * Allowed CORS origins. Cross-origin browser requests are only accepted from
   * these origins. Empty means "same-origin only" (CORS is left disabled).
   */
  corsOrigins: string[];
  /** Per-user storage quota in bytes. 0 means unlimited. */
  storageQuotaBytes: number;
  /**
   * Usernames (lowercased) granted the top ("plus") storage tier for free,
   * configured via the PRIVILEGED_USERS env var (comma-separated). These are
   * unioned with the privileged_users DB table. Members are excluded from
   * billing and never see the upgrade button.
   */
  privilegedUsers: string[];
  /**
   * Storage allowance in bytes for privileged users, independent of the free
   * and paid tiers. Configured via STORAGE_PRIVILEGED_USERS_GB (default 20 GB).
   */
  privilegedQuotaBytes: number;
  /**
   * Maximum accepted request body size in megabytes (JSON + urlencoded). This
   * caps the size of a single uploaded file/note since vault content is sent as
   * a base64 JSON payload. Configurable via MAX_UPLOAD_SIZE_MB.
   */
  maxUploadSizeMb: number;
  /**
   * Days a deleted item stays in the per-user trash before it is permanently
   * removed by the purge cron. 0 (or less) disables soft-delete so deletions
   * are immediate.
   */
  trashRetentionDays: number;
  /** Storage allowance for each plan tier. */
  tiers: TierConfig;
  /** Stripe billing settings. */
  stripe: StripeConfig;
  database: { type: DatabaseType; postgres: PostgresConfig };
  storage: StorageConfig;
  /**
   * When true, the server hosts NO default storage: each user connects their
   * own S3-compatible or WebDAV storage (chosen at registration, editable in the
   * dashboard) and their encrypted credentials are stored per-account. The
   * global {@link AppConfig.storage} block is then ignored for vault data.
   * When false (default), the single env-configured backend is used for all
   * users — the original behaviour. Configured via USER_STORAGE_ENABLED.
   */
  userStorageEnabled: boolean;
  /**
   * Whether the "managed" storage option is offered to users. True only when
   * bring-your-own mode is on ({@link AppConfig.userStorageEnabled}) AND the
   * global backend is an S3 bucket (the operator's own S3, connected via the
   * S3_* env vars). Managed users store their encrypted vault on that shared,
   * app-hosted S3 — namespaced by their storageId — instead of connecting their
   * own S3/WebDAV, and are billed/quota-limited like a normal hosted account.
   */
  managedStorageAvailable: boolean;
  /** At-rest encryption of vault contents (AES-256-GCM in Node.js). */
  encryption: { enabled: boolean; key: string };
  /**
   * Auth-endpoint rate limiting (`/auth/*`: login, register, 2fa). Throttles
   * credential-guessing / enumeration attempts. Enabled by default.
   */
  rateLimit: RateLimitConfig;
  /**
   * Dashboard data-API rate limiting (`/api/*`: protects storage/S3 from abuse
   * + reload storms). Disabled by default.
   */
  rateLimitDash: RateLimitConfig;
  /**
   * How long (ms) the server caches a user's flat file list to answer repeated
   * name searches without re-listing the whole vault from storage. 0 disables
   * the cache. Configured via SEARCH_CACHE_TTL_MS.
   */
  searchCacheTtlMs: number;
  /**
   * How long (ms) the client reuses an already-built wikilink graph before
   * rebuilding it from the vault. Lets the user open a note from the graph and
   * return without the whole graph reloading. 0 disables the cache (every open
   * rebuilds). Configured via GRAPH_CACHE_TTL_MS.
   */
  graphCacheTtlMs: number;
  /**
   * Maximum number of file tabs the client keeps open at once. Opening more is
   * refused until a tab is closed. Open tabs are held in the browser's memory so
   * switching between them does not refetch/re-decrypt. Configured via
   * MAX_OPEN_TABS. Default 8.
   */
  maxOpenTabs: number;
  /**
   * Whether the end-to-end encrypted chat feature is enabled. When off, the
   * WebSocket gateway rejects connections and the client hides the Chat UI.
   * Configured via CHAT_ENABLED. Default true.
   */
  chatEnabled: boolean;
  /**
   * Theme applied before a visitor has chosen one (DEFAULT_THEME). Their own
   * choice, once made, always wins and is stored per browser + vault.
   */
  defaultTheme: AppTheme;
  /**
   * How long an undelivered (recipient offline) encrypted chat envelope is kept
   * in the transient server queue before it is purged. The server only ever
   * holds ciphertext it cannot read; this bounds how long that queue can grow.
   * Configured via CHAT_PENDING_TTL_DAYS. Default 30.
   */
  chatPendingTtlDays: number;
  /** AI Mode (bring-your-own model) operator settings. See {@link AiConfig}. */
  ai: AiConfig;
  /** Marketing/pricing copy surfaced on the public landing page. */
  pricing: PricingConfig;
  /** Whether the AGB (terms) page and its footer link are shown. */
  agbEnabled: boolean;
  /** Whether the Imprint page and its footer link are shown. */
  imprintEnabled: boolean;
  /** Whether the Privacy policy page and its footer link are shown. */
  privacyEnabled: boolean;
  /**
   * URL of the CodeTriage contribution badge (SVG), shown in the developer
   * area. Driven by CODETRIAGE_BADGE; falls back to the project's badge.
   */
  codetriageBadge: string;
  /**
   * Invite URL for the project's DeltaChat channel, shown in the developer
   * area. Driven by DELTACHAT_CHANNEL; falls back to the project's channel.
   */
  deltachatChannel: string;
}

/**
 * Per-user (or per-IP for anonymous callers) rate limit. Two independent
 * instances exist: one for the auth endpoints (`/auth/*`) and one for the
 * dashboard data API (`/api/*`). Keys per-user so one abusive client cannot
 * lock out everyone behind a NAT.
 */
export interface RateLimitConfig {
  /** Whether the limiter is active. */
  enabled: boolean;
  /** Length of the rolling window in milliseconds. */
  windowMs: number;
  /** Maximum allowed requests per window, per user/IP. */
  max: number;
}

/** Display-only pricing shown on the landing page (set via environment). */
export interface PricingConfig {
  /**
   * Human-readable suggested donation for the paid plan, e.g. "€10 / year".
   * Framed as a voluntary contribution towards storage/server costs, not a
   * commercial price (the project is non-profit).
   */
  pricePlus: string;
  /** Storage size of the paid plan, in whole GB (set via STORAGE_PLUS_GB). */
  planGb: number;
  /** Contact address shown for support / help requests (CONTACT_EMAIL). */
  contactEmail: string;
  /**
   * Optional donation URL (e.g. PayPal) shown on the landing page. Empty hides
   * the donation button. Set via DONATION_LINK.
   */
  donationLink: string;
}

/**
 * Read a secret, preferring a Docker secret file over a plain env var.
 *
 * When `${name}_FILE` is set (e.g. `DB_PASSWORD_FILE=/run/secrets/db_password`)
 * the value is read directly from that file — the way production supplies
 * secrets in Docker Swarm, so they never appear in `docker inspect` or the
 * process environment. When it is not set, the plain `${name}` env var is used,
 * which keeps local development on a simple `.env` with no container required.
 *
 * A single trailing newline (common when a secret file is created with an
 * editor) is stripped; the value is otherwise returned verbatim so passwords
 * with surrounding characters are preserved. See INFRA-3 in the 2026-07-23 audit.
 */
function readSecret(name: string): string | undefined {
  const filePath = process.env[`${name}_FILE`]?.trim();
  if (filePath) {
    try {
      return readFileSync(filePath, 'utf8').replace(/\r?\n$/, '');
    } catch (err) {
      throw new Error(
        `Failed to read secret file for ${name} at ${filePath}: ${String(err)}`,
      );
    }
  }
  return process.env[name];
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

function parseNumber(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Parse a comma-separated list into trimmed, non-empty entries. */
function parseList(value: string | undefined): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter((v) => v.length > 0);
}

function parseDatabaseType(value: string | undefined): DatabaseType {
  const v = (value ?? 'sqlite').trim().toLowerCase();
  if (v === 'postgres' || v === 'postgresql' || v === 'pg') {
    return 'postgres';
  }
  return 'sqlite';
}

/**
 * Themes an operator may pre-select with DEFAULT_THEME. The env names are
 * spelled out for self-hosters (`standard_dark`) while the app works in the
 * short `data-theme` values (`dark`), so the mapping lives here.
 */
const DEFAULT_THEMES: Record<string, AppTheme> = {
  standard_dark: 'dark',
  standard_light: 'light',
  cat: 'cat',
};

/**
 * The theme new visitors get before they pick one themselves. Defaults to the
 * maine coon `cat` theme; an unknown value falls back to it rather than
 * leaving the page with no palette.
 */
/** Web search backends the AI search proxy can use. */
export type AiSearchProvider = 'none' | 'searxng' | 'brave' | 'tavily';

function parseAiSearchProvider(value: string | undefined): AiSearchProvider {
  const v = (value || '').trim().toLowerCase();
  return v === 'searxng' || v === 'brave' || v === 'tavily' ? v : 'none';
}

function parseDefaultTheme(value: string | undefined): AppTheme {
  const v = (value ?? '').trim().toLowerCase();
  return DEFAULT_THEMES[v] ?? 'cat';
}

function parseStorageDriver(value: string | undefined): StorageDriver {
  const v = (value ?? 'local').trim().toLowerCase();
  return (DRIVERS as readonly string[]).includes(v)
    ? (v as StorageDriver)
    : 'local';
}

function parseWebdavAuthType(value: string | undefined): WebdavAuthType {
  const v = (value ?? 'auto').trim().toLowerCase();
  return (WEBDAV_AUTH_TYPES as readonly string[]).includes(v)
    ? (v as WebdavAuthType)
    : 'auto';
}

/** Strip leading/trailing slashes from a path prefix (S3 prefix / WebDAV base). */
function trimPrefix(value: string | undefined): string {
  return (value?.trim() || '').replace(/^\/+|\/+$/g, '');
}

/**
 * Build the active storage configuration as a discriminated union keyed on the
 * driver. Only the selected driver's settings are read from the environment, so
 * e.g. an S3 deployment never needs WEBDAV_* set and vice versa.
 */
function buildStorageConfig(driver: StorageDriver): StorageConfig {
  if (driver === 's3') {
    return {
      driver,
      s3: {
        endpoint: process.env.S3_ENDPOINT?.trim() || '',
        region: process.env.S3_REGION?.trim() || 'us-east-1',
        bucket: process.env.S3_BUCKET?.trim() || '',
        accessKeyId: process.env.S3_ACCESS_KEY_ID?.trim() || '',
        secretAccessKey: readSecret('S3_SECRET_ACCESS_KEY') ?? '',
        forcePathStyle: parseBool(process.env.S3_FORCE_PATH_STYLE, true),
        prefix: trimPrefix(process.env.S3_PREFIX),
      },
    };
  }
  if (driver === 'webdav') {
    return {
      driver,
      webdav: {
        url: process.env.WEBDAV_URL?.trim() || '',
        username: process.env.WEBDAV_USERNAME?.trim() || '',
        password: process.env.WEBDAV_PASSWORD ?? '',
        authType: parseWebdavAuthType(process.env.WEBDAV_AUTH_TYPE),
        basePath: trimPrefix(process.env.WEBDAV_BASE_PATH),
      },
    };
  }
  return { driver: 'local' };
}

export default (): { app: AppConfig } => {
  const rawDataRoot = process.env.DATA_ROOT?.trim() || './data';
  const dataRoot = isAbsolute(rawDataRoot)
    ? rawDataRoot
    : resolve(process.cwd(), rawDataRoot);

  // Quota: STORAGE_QUOTA_GB (default 8). 0 (or empty) means unlimited.
  // Fractional values are allowed, e.g. 0.5 = 512 MB, 0.8 ≈ 819 MB.
  const quotaGb = parseNumber(process.env.STORAGE_QUOTA_GB, 8);
  const storageQuotaBytes =
    quotaGb <= 0 ? 0 : Math.round(quotaGb * 1024 * 1024 * 1024);
  // Whether STORAGE_QUOTA_GB was explicitly provided. When set it also defines
  // the free tier under billing (otherwise the free tier defaults to 1 GB).
  const quotaEnvSet = (process.env.STORAGE_QUOTA_GB ?? '').trim() !== '';

  // Legal pages are opt-in: each is hidden unless its flag is explicitly turned
  // on. When a page is disabled, its route redirects home and the footer link
  // is hidden.
  //   AGB=true           -> AGB (terms) page
  //   IMPRINT=true       -> Imprint page
  //   LEGAL_NOTICE=true  -> Privacy policy page
  const agbEnabled = parseBool(process.env.AGB, false);
  const imprintEnabled = parseBool(process.env.IMPRINT, false);
  const privacyEnabled = parseBool(process.env.LEGAL_NOTICE, false);

  // Developer/contributor links surfaced in the footer, account dashboard and
  // docs. Each is overridable via env, but falls back to the upstream project's
  // own badge/channel so a stock deployment still points contributors here.
  const codetriageBadge =
    process.env.CODETRIAGE_BADGE?.trim() ||
    'https://www.codetriage.com/fabo011/websidian/badges/users.svg';
  const deltachatChannel =
    process.env.DELTACHAT_CHANNEL?.trim() ||
    'https://i.delta.chat/#7361B6FDF86DB28C280288C059A8AEEB279F90A5&v=3&x=3YAGrusAf0NRp4uTHqyaf4vC&j=9WYUR47cJ6DKWB3GytfcLjje&s=B8fc0tnlW04RBr9JR-5-v_IJ&a=yqudjn6h8%40nine.testrun.org&n=Seb0011&b=Websidian';

  // Billing can be switched off entirely (self-hosting). The feature flag
  // (BILLING_ENABLED) drives the tier structure and dashboard UI. Defaults to
  // on only when a Stripe secret key is present. When billing is off,
  // STORAGE_QUOTA_GB is the allowance every account gets (free == max vault).
  const stripeSecretKey = readSecret('STRIPE_SECRET_KEY')?.trim() || '';
  const hasStripeSecret = Boolean(stripeSecretKey);
  const billingEnabled = parseBool(
    process.env.BILLING_ENABLED,
    hasStripeSecret,
  );

  // Single paid plan ("plus"): its size (GB) and suggested donation are
  // configurable. STORAGE_PLUS_GB defaults to 3 GB. The donation is a voluntary
  // contribution towards storage/server costs (non-profit), shown as-is.
  const planGb = Math.max(1, parseNumber(process.env.STORAGE_PLUS_GB, 3));
  const plusBytes = Math.round(planGb * GIB);

  // Public base URL of this app, used for redirects and as the default CORS
  // origin when CORS_ORIGINS is not explicitly set.
  const appUrl = (
    process.env.APP_URL?.trim() || 'http://localhost:3065'
  ).replace(/\/+$/, '');

  // Allowed cross-origin browser origins. Defaults to the app's own URL so
  // only this domain can call the backend from a browser.
  const corsOrigins = parseList(process.env.CORS_ORIGINS);
  const resolvedCorsOrigins = corsOrigins.length > 0 ? corsOrigins : [appUrl];

  const storageDriver = parseStorageDriver(process.env.STORAGE_DRIVER);
  const userStorageEnabled = parseBool(process.env.USER_STORAGE_ENABLED, false);
  // Managed storage is offered only when bring-your-own is on and the global
  // backend is an S3 bucket the operator connected via the S3_* env vars.
  const managedStorageAvailable = userStorageEnabled && storageDriver === 's3';

  return {
    app: {
      port: parseInt(process.env.PORT ?? '3065', 10),
      jwtSecret:
        readSecret('JWT_SECRET')?.trim() || 'insecure-dev-secret-change-me',
      jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
      dataRoot,
      allowRegistration: parseBool(process.env.ALLOW_REGISTRATION, true),
      maxRegistrations: parseNumber(process.env.MAX_REGISTRATIONS, 0),
      cookieSecure: parseBool(process.env.COOKIE_SECURE, false),
      corsOrigins: resolvedCorsOrigins,
      storageQuotaBytes,
      privilegedUsers: parseList(process.env.PRIVILEGED_USERS).map((u) =>
        u.toLowerCase(),
      ),
      privilegedQuotaBytes: Math.round(
        Math.max(0, parseNumber(process.env.STORAGE_PRIVILEGED_USERS_GB, 20)) *
          GIB,
      ),
      maxUploadSizeMb: Math.max(
        1,
        parseNumber(process.env.MAX_UPLOAD_SIZE_MB, 25),
      ),
      trashRetentionDays: parseNumber(process.env.TRASH_RETENTION_DAYS, 7),
      tiers: {
        // Free tier allowance. With billing off, every account gets
        // STORAGE_QUOTA_GB (0 == unlimited). With billing on it defaults to a
        // fixed 1 GB, but an explicit STORAGE_QUOTA_GB still overrides it so the
        // operator can offer a smaller (or larger) free plan, e.g. 0.5 GB.
        free: quotaEnvSet
          ? storageQuotaBytes
          : billingEnabled
            ? 1 * GIB
            : storageQuotaBytes,
        plus: plusBytes,
      },
      stripe: {
        enabled: billingEnabled,
        ready: billingEnabled && hasStripeSecret,
        secretKey: stripeSecretKey,
        priceIdPlus:
          process.env.STRIPE_PRICE_PLUS?.trim() ||
          process.env.STRIPE_PRICE_5GB?.trim() ||
          '',
        appUrl,
      },
      database: {
        type: parseDatabaseType(process.env.DB_TYPE),
        postgres: {
          host: process.env.DB_HOST?.trim() || 'localhost',
          port: parseInt(process.env.DB_PORT ?? '5432', 10),
          username: process.env.DB_USERNAME?.trim() || 'postgres',
          password: readSecret('DB_PASSWORD') ?? '',
          database: process.env.DB_DATABASE?.trim() || 'web_obsidian',
          ssl: parseBool(process.env.DB_SSL, false),
        },
      },
      encryption: {
        enabled: parseBool(process.env.ENCRYPTION_ENABLED, true),
        key: readSecret('ENCRYPTION_KEY')?.trim() || '',
      },
      storage: buildStorageConfig(storageDriver),
      userStorageEnabled,
      managedStorageAvailable,
      rateLimit: {
        enabled: parseBool(process.env.RATE_LIMIT_ENABLED, true),
        // Window length in seconds (default 60s = "per minute").
        windowMs:
          Math.max(1, parseNumber(process.env.RATE_LIMIT_WINDOW_SECONDS, 60)) *
          1000,
        // Max requests per window, per user (default 60/min ≈ 1 req/sec).
        max: Math.max(1, parseNumber(process.env.RATE_LIMIT_MAX, 60)),
      },
      rateLimitDash: {
        // Disabled by default; opt in via RATE_LIMIT_DASH_ENABLED.
        enabled: parseBool(process.env.RATE_LIMIT_DASH_ENABLED, false),
        // Window length in seconds (default 60s = "per minute").
        windowMs:
          Math.max(
            1,
            parseNumber(process.env.RATE_LIMIT_DASH_WINDOW_SECONDS, 60),
          ) * 1000,
        // Max requests per window, per user (default 60/min ≈ 1 req/sec).
        max: Math.max(1, parseNumber(process.env.RATE_LIMIT_DASH_MAX, 60)),
      },
      // Server-side flat file-list cache TTL for name search. Default 15s; set
      // to 0 to disable (every search re-lists the vault from storage).
      searchCacheTtlMs: Math.max(
        0,
        parseNumber(process.env.SEARCH_CACHE_TTL_MS, 15000),
      ),
      // Client-side wikilink-graph reuse window. Default 5 min; set to 0 to
      // rebuild on every open.
      graphCacheTtlMs: Math.max(
        0,
        parseNumber(process.env.GRAPH_CACHE_TTL_MS, 300000),
      ),
      // Max file tabs the client keeps open at once. Default 8; floor of 1.
      maxOpenTabs: Math.max(1, parseNumber(process.env.MAX_OPEN_TABS, 8)),
      // End-to-end encrypted chat. On by default; the gateway only relays
      // ciphertext it cannot read. Undelivered envelopes for offline recipients
      // are purged after CHAT_PENDING_TTL_DAYS (floor of 1).
      chatEnabled: parseBool(process.env.CHAT_ENABLED, true),
      defaultTheme: parseDefaultTheme(process.env.DEFAULT_THEME),
      chatPendingTtlDays: Math.max(
        1,
        parseNumber(process.env.CHAT_PENDING_TTL_DAYS, 30),
      ),
      ai: {
        enabled: parseBool(process.env.AI_ENABLED, true),
        relayEnabled: parseBool(process.env.AI_RELAY_ENABLED, false),
        searchProvider: parseAiSearchProvider(process.env.AI_SEARCH_PROVIDER),
        searchUrl: process.env.AI_SEARCH_URL?.trim() || '',
        searchApiKey: process.env.AI_SEARCH_API_KEY?.trim() || '',
        providerUrl: (process.env.AI_PROVIDER_URL?.trim() || '')
          .replace(/\/+$/, '')
          .replace(/\/(chat\/completions|models)$/i, ''),
        providerApiKey: process.env.AI_PROVIDER_API_KEY?.trim() || '',
        providerModels: parseList(process.env.AI_PROVIDER_MODELS),
        providerName: process.env.AI_PROVIDER_NAME?.trim() || 'Server AI',
      },
      pricing: {
        pricePlus:
          process.env.PRICE_PLUS?.trim() || process.env.PRICE_5GB?.trim() || '',
        planGb,
        contactEmail: process.env.CONTACT_EMAIL?.trim() || '',
        donationLink: process.env.DONATION_LINK?.trim() || '',
      },
      agbEnabled,
      imprintEnabled,
      privacyEnabled,
      codetriageBadge,
      deltachatChannel,
    },
  };
};

/** Absolute path to the sqlite database file. */
export function databaseFile(dataRoot: string): string {
  return join(dataRoot, 'app.db');
}

/** Resolve the storage allowance (bytes) for a plan tier. */
export function bytesForTier(tiers: TierConfig, tier: PlanTier): number {
  return tiers[tier] ?? tiers.free;
}
