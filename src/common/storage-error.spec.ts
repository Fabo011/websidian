import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { mapStorageError, storageErrorStatus } from './storage-error';

describe('storageErrorStatus', () => {
  it('reads the status a WebDAV driver reports', () => {
    expect(storageErrorStatus({ status: 423 })).toBe(423);
  });

  it('reads the status an S3 driver reports', () => {
    expect(storageErrorStatus({ $metadata: { httpStatusCode: 503 } })).toBe(
      503,
    );
  });

  it('reads statusCode and nested response statuses', () => {
    expect(storageErrorStatus({ statusCode: 401 })).toBe(401);
    expect(storageErrorStatus({ response: { status: 507 } })).toBe(507);
  });

  it('returns undefined when there is no status at all', () => {
    expect(storageErrorStatus(new Error('socket hang up'))).toBeUndefined();
    expect(storageErrorStatus(null)).toBeUndefined();
  });
});

describe('mapStorageError', () => {
  const log = jest.fn();
  beforeEach(() => log.mockClear());

  it('keeps 404 as Not Found and does not log it', () => {
    const mapped = mapStorageError({ status: 404 }, log, 'WebDAV');
    expect(mapped).toBeInstanceOf(NotFoundException);
    expect(mapped.message).toBe('File or folder not found.');
    expect(log).not.toHaveBeenCalled();
  });

  it('turns a locked file into an actionable 503 instead of a bare 500', () => {
    // Regression: a WebDAV 423 on a file being rewritten in quick succession
    // (every link add/edit/delete rewrites the same weblinks.csv) came back as
    // the driver's raw error, which Nest rendered as "Internal server error".
    const mapped = mapStorageError({ status: 423 }, log, 'WebDAV');
    expect(mapped).toBeInstanceOf(ServiceUnavailableException);
    expect(mapped.message).toMatch(/locked/i);
    expect(mapped.message).toMatch(/try again/i);
  });

  it('explains rejected credentials and a full backend', () => {
    expect(mapStorageError({ status: 403 }, log, 'S3').message).toMatch(
      /credentials/i,
    );
    expect(mapStorageError({ status: 401 }, log, 'S3').message).toMatch(
      /credentials/i,
    );
    expect(mapStorageError({ status: 507 }, log, 'WebDAV').message).toMatch(
      /out of space/i,
    );
  });

  it('names the upstream status for anything else', () => {
    const mapped = mapStorageError({ status: 502 }, log, 'WebDAV');
    expect(mapped).toBeInstanceOf(ServiceUnavailableException);
    expect(mapped.message).toContain('HTTP 502');
  });

  it('handles a failure with no status (connection reset, DNS, timeout)', () => {
    const mapped = mapStorageError(new Error('socket hang up'), log, 'S3');
    expect(mapped).toBeInstanceOf(ServiceUnavailableException);
    expect(mapped.message).not.toContain('HTTP');
    expect(mapped.message).toMatch(/could not complete/i);
  });

  it('logs the cause but never returns it to the client', () => {
    const mapped = mapStorageError(
      { status: 500, message: 'https://user:secret@dav.example/x failed' },
      log,
      'WebDAV',
    );
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain('WebDAV operation failed');
    expect(mapped.message).not.toContain('secret');
  });

  it('passes our own deliberate HTTP errors straight through', () => {
    const own = new BadRequestException('Not a file.');
    expect(mapStorageError(own, log, 'WebDAV')).toBe(own);
    expect(log).not.toHaveBeenCalled();
  });
});
