import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Version of the per-user database data that this build expects.
 *
 * Read from `database_version.txt` in the app root (shipped in the Docker
 * image). Each user row carries `dataVersion`; when it is lower than this
 * value, the user's pending data migrations run at their next login
 * (see DataMigrationService). `null` in the database means version 1, the
 * state before versioning existed.
 */
export const DATA_VERSION_FILE = 'database_version.txt';

/** The version a user row without `dataVersion` is treated as. */
export const BASE_DATA_VERSION = 1;

/** Parse the file content: one positive integer. */
export function parseDataVersion(text: string): number {
  const n = Number(String(text).trim());
  if (!Number.isInteger(n) || n < BASE_DATA_VERSION) {
    throw new Error(
      `${DATA_VERSION_FILE} must contain one whole number >= ${BASE_DATA_VERSION}, got "${String(text).trim()}"`,
    );
  }
  return n;
}

/** Read the target version from `<root>/database_version.txt`. */
export function readDataVersion(root = process.cwd()): number {
  return parseDataVersion(readFileSync(join(root, DATA_VERSION_FILE), 'utf8'));
}

/** The user's effective version (`null` → 1). */
export function userDataVersion(user: { dataVersion?: number | null }): number {
  return user.dataVersion ?? BASE_DATA_VERSION;
}
