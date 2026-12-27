import {
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

/**
 * Translate a storage-backend failure into an HTTP error the client can act on.
 *
 * Both remote providers used to map only 404 and hand *every other* failure back
 * as the raw driver error. Nest has no idea what that is, so it rendered the
 * generic `500 Internal server error` — which is all the user ever saw when
 * their provider rejected one request (a WebDAV `423 Locked` on a file being
 * rewritten in quick succession, an expired credential, a full bucket). The
 * message named neither the cause nor anything the user could do, and because a
 * write re-reads the file's metadata *after* the bytes are stored, it could
 * even report "Internal server error" for a save that had already succeeded.
 *
 * So: keep 404 as Not Found, turn everything else into a 503 that says the
 * storage backend — not websidian — refused, and keep the upstream status in the
 * message so the cause is visible in the UI and in a bug report. The raw driver
 * error is only logged (it can carry URLs and headers), never returned.
 */
export function mapStorageError(
  err: unknown,
  log: (message: string) => void,
  backend: string,
): Error {
  // Already a deliberate HTTP error from our own code — pass it through.
  if (err instanceof HttpException) {
    return err;
  }
  const status = storageErrorStatus(err);
  if (status === 404) {
    return new NotFoundException('File or folder not found.');
  }
  log(
    `${backend} operation failed (status ${status ?? 'none'}): ${String(err)}`,
  );
  return new ServiceUnavailableException(storageErrorMessage(status));
}

/** HTTP status a storage driver reported, if it reported one. */
export function storageErrorStatus(err: unknown): number | undefined {
  const e = err as {
    status?: number;
    statusCode?: number;
    response?: { status?: number };
    $metadata?: { httpStatusCode?: number };
  };
  return (
    e?.status ??
    e?.statusCode ??
    e?.response?.status ??
    e?.$metadata?.httpStatusCode
  );
}

/** A user-facing explanation for an upstream storage status. */
function storageErrorMessage(status?: number): string {
  switch (status) {
    case 423:
      return (
        'Your storage provider currently has this file locked. ' +
        'Please try again in a moment.'
      );
    case 401:
    case 403:
      return (
        'Your storage provider rejected the credentials for this request. ' +
        'Check your storage settings.'
      );
    case 507:
      return 'Your storage provider reported that it is out of space.';
    default:
      break;
  }
  const detail = status ? ` (HTTP ${status})` : '';
  return (
    `Your storage provider could not complete this request${detail}. ` +
    'Please try again.'
  );
}
