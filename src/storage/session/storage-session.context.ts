import { AsyncLocalStorage } from 'async_hooks';
import { NextFunction, Request, Response } from 'express';

/**
 * Cookie that carries the per-login storage session handle: `<id>.<key>`.
 * The id points at a row in `storage_sessions`; the key (32 random bytes,
 * base64url) decrypts that row. Neither half alone reveals the credentials.
 */
export const STORAGE_SESSION_COOKIE = 'wo_ss';

/** What the request context carries for storage access. */
export interface StorageSessionContext {
  /** Raw cookie value (`<id>.<key>`), if the browser sent one. */
  handle?: string;
}

/**
 * Request-scoped context so the storage resolver — which is called deep
 * inside services with only a storageId — can find the caller's storage
 * session without threading the request through every call.
 */
export const storageSessionContext =
  new AsyncLocalStorage<StorageSessionContext>();

/** Express middleware: expose the storage-session cookie to the resolver. */
export function storageSessionMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const cookies = (req as Request & { cookies?: Record<string, string> })
    .cookies;
  const handle =
    cookies && typeof cookies[STORAGE_SESSION_COOKIE] === 'string'
      ? cookies[STORAGE_SESSION_COOKIE]
      : undefined;
  storageSessionContext.run({ handle }, () => next());
}

/** Run `fn` as if the request carried this storage session handle. */
export function runWithStorageSession<T>(
  handle: string,
  fn: () => Promise<T>,
): Promise<T> {
  return storageSessionContext.run({ handle }, fn);
}

/** The handle of the current request, if any. */
export function currentStorageHandle(): string | undefined {
  return storageSessionContext.getStore()?.handle;
}
