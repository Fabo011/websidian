import { HttpException } from '@nestjs/common';

/**
 * 423 Locked: the account keeps its storage credentials end-to-end encrypted
 * and this request carries no (valid) storage session. The browser answers by
 * unlocking (it re-sends the credentials decrypted with the vault key), or —
 * if the login itself ended — by asking the user to sign in again.
 */
export class StorageLockedException extends HttpException {
  constructor() {
    super(
      {
        statusCode: 423,
        code: 'storage_locked',
        message:
          'Your storage is locked. Unlock it again, or sign in again if your session has ended.',
      },
      423,
    );
  }
}
