import { User } from '../user.entity';

/**
 * Result of one migration step for one user:
 * - `done`:    the user's data is in the new shape; the version advances.
 * - `pending`: the step needs the user's browser (e.g. the vault key) and is
 *              finished later in this login; the version stays and later
 *              steps wait.
 */
export type MigrationResult = 'done' | 'pending';

export interface DataMigration {
  /** The version this step brings a user to (previous version + 1). */
  version: number;
  description: string;
  run(user: User): Promise<MigrationResult> | MigrationResult;
}

/** Whether `storageConfig` still holds server-readable own-storage secrets. */
export function hasLegacyStorageSecrets(user: User): boolean {
  if (!user.storageConfig) return false;
  try {
    const cfg = JSON.parse(user.storageConfig) as { driver?: string };
    return cfg.driver === 's3' || cfg.driver === 'webdav';
  } catch {
    return false;
  }
}

/**
 * Data migrations defined here, in order. Steps that need another module's
 * services register themselves via DataMigrationService.register (version 3:
 * StorageConnectionsService). Add a new step together with raising
 * `database_version.txt`. Steps must be idempotent: they can run again if a
 * login is interrupted.
 */
export const DATA_MIGRATIONS: DataMigration[] = [
  {
    version: 2,
    description:
      'Storage credentials end-to-end sealed with the vault key; the ENCRYPTION_KEY copy in users.storageConfig is removed.',
    // The sealing itself happens in the browser (POST
    // /api/storage-session/migrate), which also clears storageConfig. This
    // step only confirms nothing server-readable is left.
    run: (user) => (hasLegacyStorageSecrets(user) ? 'pending' : 'done'),
  },
];
