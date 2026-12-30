import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * One of a user's storage connections ("vaults"). The user switches between
 * them; the active one is mirrored into the `users` storage columns so the
 * storage resolver keeps working unchanged.
 *
 * Credentials are sealed in the browser with the vault key (`sealed`), so the
 * server cannot read them. Name and description are plain labels chosen by
 * the user, shown in the connection list.
 */
@Entity('storage_connections')
export class StorageConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'integer' })
  userId: number;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16 })
  driver: 's3' | 'webdav' | 'managed';

  /** VK-sealed credentials (base64); null for managed storage. */
  @Column({ type: 'text', nullable: true })
  sealed: string | null;

  /** Self-set cap in bytes for own storage; null = unlimited. */
  @Column({ type: 'bigint', nullable: true })
  quotaBytes: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
