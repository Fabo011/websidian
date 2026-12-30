import { CookieOptions, Response } from 'express';
import { STORAGE_SESSION_COOKIE } from './storage-session.context';

/** Cookie options for the storage-session handle (like the auth cookie). */
export function storageCookieOptions(
  secure: boolean,
  maxAgeMs: number,
): CookieOptions {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function setStorageCookie(
  res: Response,
  handle: string,
  secure: boolean,
  maxAgeMs: number,
): void {
  res.cookie(
    STORAGE_SESSION_COOKIE,
    handle,
    storageCookieOptions(secure, maxAgeMs),
  );
}

export function clearStorageCookie(res: Response): void {
  res.clearCookie(STORAGE_SESSION_COOKIE, { path: '/' });
}
