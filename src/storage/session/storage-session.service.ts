import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { LessThan, Repository } from 'typeorm';
import { parseDurationMs } from '../../common/duration';
import { AppConfig } from '../../config/configuration';
import { UserStorageConfig } from '../storage-config';
import { StorageSession } from './storage-session.entity';

const ID_BYTES = 16;
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HANDLE_RE = /^([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/;

/** An open session: the decrypted credentials plus where they belong. */
export interface OpenStorageSession {
  id: string;
  userId: number;
  storageId: string;
  config: UserStorageConfig;
}

/**
 * Per-login storage sessions for accounts whose storage credentials are
 * end-to-end encrypted (sealed with the user's vault key, which the server
 * never has).
 *
 * After login the browser decrypts the credentials and hands them over once.
 * They are encrypted here with a fresh random 256-bit key: the ciphertext is
 * stored in `storage_sessions`, the key goes back to the browser in an
 * httpOnly cookie and is never stored server-side. Each request combines the
 * two. A database dump or backup therefore holds nothing usable, sessions
 * work across several app instances, and they survive restarts. Logout,
 * expiry (same lifetime as the login) or account deletion removes them.
 */
@Injectable()
export class StorageSessionService {
  constructor(
    @InjectRepository(StorageSession)
    private readonly repo: Repository<StorageSession>,
    private readonly config: ConfigService,
  ) {}

  /** Session lifetime: the same as the login (JWT_EXPIRES_IN). */
  get lifetimeMs(): number {
    return parseDurationMs(
      this.config.get<AppConfig>('app')?.jwtExpiresIn || '7d',
    );
  }

  /** Create a session and return the cookie handle (`<id>.<key>`). */
  async create(
    userId: number,
    storageId: string,
    config: UserStorageConfig,
  ): Promise<string> {
    const id = randomBytes(ID_BYTES).toString('hex');
    const key = randomBytes(KEY_BYTES);
    const sealed = this.seal(key, id, storageId, JSON.stringify(config));
    await this.repo.save(
      this.repo.create({
        id,
        userId,
        storageId,
        sealed,
        expiresAt: String(Date.now() + this.lifetimeMs),
      }),
    );
    const handle = `${id}.${key.toString('base64url')}`;
    key.fill(0);
    return handle;
  }

  /**
   * Open a session from its cookie handle. Returns null when the handle is
   * malformed, unknown, expired, tampered with, or not for `storageId`
   * (when given).
   */
  async open(
    handle: string | undefined,
    storageId?: string,
  ): Promise<OpenStorageSession | null> {
    const parsed = this.parse(handle);
    if (!parsed) return null;
    const row = await this.repo.findOne({ where: { id: parsed.id } });
    if (!row) return null;
    if (Number(row.expiresAt) <= Date.now()) {
      await this.repo.delete({ id: row.id }).catch(() => undefined);
      return null;
    }
    if (storageId && row.storageId !== storageId) return null;
    try {
      const json = this.unseal(parsed.key, row.id, row.storageId, row.sealed);
      return {
        id: row.id,
        userId: row.userId,
        storageId: row.storageId,
        config: JSON.parse(json) as UserStorageConfig,
      };
    } catch {
      // Wrong key or tampered row: treat as no session.
      return null;
    } finally {
      parsed.key.fill(0);
    }
  }

  /** The session id inside a handle (no lookup), or null. */
  idOf(handle: string | undefined): string | null {
    const m = HANDLE_RE.exec(handle || '');
    return m ? m[1] : null;
  }

  /** Remove the session behind a cookie handle (logout). */
  async destroy(handle: string | undefined): Promise<void> {
    const id = this.idOf(handle);
    if (id) await this.repo.delete({ id });
  }

  /** Remove every session of a user (account deletion, storage change). */
  async destroyForUser(userId: number): Promise<void> {
    await this.repo.delete({ userId });
  }

  /** Drop expired sessions. Returns how many were removed. */
  async purgeExpired(): Promise<number> {
    const res = await this.repo.delete({
      expiresAt: LessThan(String(Date.now())),
    });
    return res.affected ?? 0;
  }

  private parse(
    handle: string | undefined,
  ): { id: string; key: Buffer } | null {
    const m = HANDLE_RE.exec(handle || '');
    if (!m) return null;
    const key = Buffer.from(m[2], 'base64url');
    if (key.length !== KEY_BYTES) return null;
    return { id: m[1], key };
  }

  /** AES-256-GCM, bound to the session id and namespace (AAD). */
  private seal(
    key: Buffer,
    id: string,
    storageId: string,
    plaintext: string,
  ): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(`${id}:${storageId}`, 'utf8'));
    const ct = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString('base64');
  }

  private unseal(
    key: Buffer,
    id: string,
    storageId: string,
    sealed: string,
  ): string {
    const buf = Buffer.from(sealed, 'base64');
    const iv = buf.subarray(0, IV_BYTES);
    const tag = buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
    const ct = buf.subarray(IV_BYTES + TAG_BYTES);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(`${id}:${storageId}`, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString(
      'utf8',
    );
  }
}
