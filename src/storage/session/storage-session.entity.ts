import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * One login's storage credentials, sealed with a key that only the user's
 * browser cookie holds (see StorageSessionService). The database alone — or a
 * backup of it, even together with ENCRYPTION_KEY — cannot decrypt a row.
 */
@Entity('storage_sessions')
export class StorageSession {
  /** Random id (hex), also the first half of the cookie. */
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id: string;

  @Index()
  @Column({ type: 'integer' })
  userId: number;

  /** The storage namespace this session may open. */
  @Column({ type: 'varchar' })
  storageId: string;

  /** base64(iv | tag | AES-256-GCM ciphertext of the config JSON). */
  @Column({ type: 'text' })
  sealed: string;

  /** Expiry as epoch milliseconds (bigint comes back as a string). */
  @Index()
  @Column({ type: 'bigint' })
  expiresAt: string;
}
