import {
  S3Config,
  WebdavAuthType,
  WebdavConfig,
} from '../config/configuration';
import { assertPublicHttpUrl } from '../common/ssrf-guard';
import type { StorageConfigDto } from './dto/storage-config.dto';
import { S3StorageProvider } from './s3-storage.provider';
import { StorageProvider } from './storage.interface';
import { WebdavStorageProvider } from './webdav-storage.provider';

/**
 * Storage drivers a user can pick. `s3`/`webdav` are credentials the user
 * brings themselves; `managed` uses the app's own S3 backend (the global
 * S3_* provider) namespaced to that user — no credentials to enter.
 */
export type UserStorageDriver = 's3' | 'webdav' | 'managed';

/** S3 credentials as entered/stored for a single user. */
export interface UserS3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
  prefix?: string;
}

/** WebDAV credentials as entered/stored for a single user. */
export interface UserWebdavConfig {
  url: string;
  username: string;
  password: string;
  authType?: WebdavAuthType;
  basePath?: string;
}

/**
 * A user's saved storage configuration — the decrypted shape of the
 * `User.storageConfig` JSON column. Discriminated on the driver so only the
 * relevant credentials are present.
 */
export type UserStorageConfig =
  | { driver: 's3'; s3: UserS3Config }
  | { driver: 'webdav'; webdav: UserWebdavConfig }
  | { driver: 'managed' };

/** Strip leading/trailing slashes from a path prefix. */
function trimPrefix(value: string | undefined): string {
  return (value?.trim() || '').replace(/^\/+|\/+$/g, '');
}

/** Fill a user S3 config into the full {@link S3Config} the provider expects. */
function normalizeS3(c: UserS3Config): S3Config {
  return {
    endpoint: c.endpoint?.trim() || '',
    region: c.region?.trim() || 'us-east-1',
    bucket: c.bucket?.trim() || '',
    accessKeyId: c.accessKeyId?.trim() || '',
    secretAccessKey: c.secretAccessKey ?? '',
    forcePathStyle: c.forcePathStyle ?? true,
    prefix: trimPrefix(c.prefix),
  };
}

/** Fill a user WebDAV config into the full {@link WebdavConfig}. */
function normalizeWebdav(c: UserWebdavConfig): WebdavConfig {
  return {
    url: c.url?.trim() || '',
    username: c.username?.trim() || '',
    password: c.password ?? '',
    authType: c.authType ?? 'auto',
    basePath: trimPrefix(c.basePath),
  };
}

/**
 * Build a live {@link StorageProvider} from a user's own (s3/webdav) saved
 * configuration. The `managed` driver has no credentials of its own — it reuses
 * the app's global provider — so callers must resolve it separately (see
 * {@link StorageResolver}); passing it here is a programming error.
 */
export function buildUserProvider(cfg: UserStorageConfig): StorageProvider {
  if (cfg.driver === 's3') {
    const s3 = normalizeS3(cfg.s3);
    // A custom endpoint is user-controlled; validate + guard egress (SSRF-1).
    // An empty endpoint means the real AWS endpoint, which needs no guard.
    if (s3.endpoint) {
      assertPublicHttpUrl(s3.endpoint, 'S3 endpoint');
    }
    return new S3StorageProvider(s3, { restrictEgress: true });
  }
  if (cfg.driver === 'webdav') {
    const webdav = normalizeWebdav(cfg.webdav);
    assertPublicHttpUrl(webdav.url, 'WebDAV URL');
    return new WebdavStorageProvider(webdav, { restrictEgress: true });
  }
  throw new Error(
    'buildUserProvider cannot build the managed driver; use the global provider.',
  );
}

/**
 * Stable, i18n-friendly codes describing why a storage connection failed. The
 * client maps each to a localized message (see public/js/i18n.js) and appends
 * the support contact.
 */
export type StorageErrorCode =
  'auth' | 'unreachable' | 'notfound' | 'tls' | 'config' | 'unknown';

/** Classify a connection error into a short, user-facing {@link StorageErrorCode}. */
export function mapStorageError(err: unknown): StorageErrorCode {
  const e = err as {
    name?: string;
    code?: string;
    status?: number;
    message?: string;
    $metadata?: { httpStatusCode?: number };
  };
  const status = e?.status ?? e?.$metadata?.httpStatusCode;
  const code = (e?.code || '').toUpperCase();
  const name = e?.name || '';
  const msg = (e?.message || '').toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    name === 'AccessDenied' ||
    code === 'ACCESSDENIED' ||
    /invalidaccesskey|signaturedoesnotmatch/.test(msg)
  ) {
    return 'auth';
  }
  if (
    status === 404 ||
    name === 'NoSuchBucket' ||
    /nosuchbucket|not\s*found/.test(msg)
  ) {
    return 'notfound';
  }
  if (
    /cert|tls|ssl/.test(code.toLowerCase()) ||
    /cert|self.signed|tls|ssl/.test(msg)
  ) {
    return 'tls';
  }
  if (
    [
      'ENOTFOUND',
      'ECONNREFUSED',
      'ETIMEDOUT',
      'EAI_AGAIN',
      'ECONNRESET',
      'EHOSTUNREACH',
    ].includes(code) ||
    /timeout|network|getaddrinfo|econnrefused/.test(msg)
  ) {
    return 'unreachable';
  }
  return 'unknown';
}

/** Marker object written then removed to prove a storage backend is reachable. */
const CONNTEST_FILE = '.wo-conntest';

/**
 * Round-trip a tiny object through a freshly built provider to confirm the
 * credentials work end to end (namespace create + write + read-back + delete).
 * Throws the underlying error on failure so the caller can {@link mapStorageError}.
 */
export async function probeProvider(
  provider: StorageProvider,
  storageId: string,
): Promise<void> {
  await provider.ensureUser(storageId);
  const payload = Buffer.from(`websidian connection test ${Date.now()}`);
  await provider.writeBytes(storageId, CONNTEST_FILE, payload);
  try {
    await provider.readBytes(storageId, CONNTEST_FILE);
  } finally {
    await provider.remove(storageId, CONNTEST_FILE).catch(() => {});
  }
}

/** Whether a user has any storage connected (sealed, legacy or managed). */
export function hasStorageConfigured(
  user: { storageConfig?: string | null; storageSealed?: string | null } | null,
): boolean {
  return Boolean(user && (user.storageSealed || user.storageConfig));
}

/** Map a validated storage DTO into the internal {@link UserStorageConfig}. */
export function dtoToUserConfig(dto: StorageConfigDto): UserStorageConfig {
  if (dto.driver === 'managed') {
    return { driver: 'managed' };
  }
  if (dto.driver === 's3') {
    const s = dto.s3!;
    return {
      driver: 's3',
      s3: {
        endpoint: s.endpoint,
        region: s.region,
        bucket: s.bucket,
        accessKeyId: s.accessKeyId,
        secretAccessKey: s.secretAccessKey,
        forcePathStyle: s.forcePathStyle ?? true,
        prefix: s.prefix,
      },
    };
  }
  const w = dto.webdav!;
  return {
    driver: 'webdav',
    webdav: {
      url: w.url,
      username: w.username ?? '',
      password: w.password ?? '',
      authType: w.authType ?? 'auto',
      basePath: w.basePath,
    },
  };
}

/** Stable comparison of two configs (used when migrating legacy configs). */
export function sameStorageConfig(
  a: UserStorageConfig,
  b: UserStorageConfig,
): boolean {
  const norm = (c: UserStorageConfig): string => {
    if (c.driver === 's3') {
      const n = normalizeS3(c.s3);
      return JSON.stringify([
        's3',
        n.endpoint,
        n.region,
        n.bucket,
        n.accessKeyId,
        n.secretAccessKey,
        n.forcePathStyle,
        n.prefix,
      ]);
    }
    if (c.driver === 'webdav') {
      const n = normalizeWebdav(c.webdav);
      return JSON.stringify([
        'webdav',
        n.url,
        n.username,
        n.password,
        n.authType,
        n.basePath,
      ]);
    }
    return 'managed';
  };
  return norm(a) === norm(b);
}
