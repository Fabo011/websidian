'use strict';

const { TextEncoder, TextDecoder } = require('util');
if (typeof global.TextEncoder === 'undefined') global.TextEncoder = TextEncoder;
if (typeof global.TextDecoder === 'undefined') global.TextDecoder = TextDecoder;
const { webcrypto } = require('crypto');
if (!window.crypto || !window.crypto.subtle) {
  Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true });
}

require('../public/js/crypto.js');
const Seal = require('../public/js/storage-seal.js');
const hasSubtle = !!(window.crypto && window.crypto.subtle);
const cryptoIt = hasSubtle ? it : it.skip;

const S3 = {
  driver: 's3',
  s3: {
    endpoint: 'https://s3.example.com',
    region: 'eu',
    bucket: 'b',
    accessKeyId: 'AK',
    secretAccessKey: 'SK',
    forcePathStyle: true,
  },
};

async function unlockWithTestKey() {
  const { material } = await window.WOCrypto.createVaultKeyMaterial('pw');
  await window.WOCrypto.unlockVaultKey('pw', material.kdfSalt, material.wrappedVaultKey);
}

function mockFetch(routes) {
  const calls = [];
  global.fetch = jest.fn(async (url, opts) => {
    const method = (opts && opts.method) || 'GET';
    calls.push({ url, method, body: opts && opts.body ? JSON.parse(opts.body) : undefined });
    const r = routes[method + ' ' + url];
    const status = r ? r.status || 200 : 404;
    return { ok: status < 400, status, json: async () => (r ? r.body : {}) };
  });
  return calls;
}

describe('WOStorageSeal', () => {
  afterEach(() => {
    window.WOCrypto.clearVaultKey();
    delete global.fetch;
  });

  cryptoIt('seals with the vault key and unseals back', async () => {
    await unlockWithTestKey();
    const b64 = await Seal.seal(S3);
    expect(b64).not.toContain('SK');
    expect(atob(b64)).not.toContain('SK');
    await expect(Seal.unseal(b64)).resolves.toEqual(S3);
  });

  it('refuses to seal without a vault key', async () => {
    await expect(Seal.seal(S3)).rejects.toMatchObject({ code: 'vault_locked' });
  });

  it('keeps stored secrets when the form leaves them blank', () => {
    const sel = { driver: 's3', s3: { ...S3.s3, secretAccessKey: '' } };
    expect(Seal.mergeSecrets(sel, S3).s3.secretAccessKey).toBe('SK');
    const dav = { driver: 'webdav', webdav: { url: 'https://d', password: '' } };
    const old = { driver: 'webdav', webdav: { url: 'https://d', password: 'pw' } };
    expect(Seal.mergeSecrets(dav, old).webdav.password).toBe('pw');
    // Different driver: nothing carried over.
    expect(Seal.mergeSecrets(dav, S3).webdav.password).toBe('');
  });

  it('builds a prefill without secrets', () => {
    const p = Seal.prefillShape(S3);
    expect(p.s3.secretAccessKey).toBeUndefined();
    expect(p.s3.hasSecret).toBe(true);
  });

  cryptoIt('opens a storage session from the sealed copy', async () => {
    await unlockWithTestKey();
    const sealed = await Seal.seal(S3);
    const calls = mockFetch({
      'GET /api/storage-session': { body: { needed: true, sealed } },
      'POST /api/storage-session': { body: { ok: true } },
    });
    await expect(Seal.ensure()).resolves.toEqual({ opened: true });
    expect(calls[1].body).toEqual(S3);
  });

  cryptoIt('migrates a legacy config by sealing it', async () => {
    await unlockWithTestKey();
    const calls = mockFetch({
      'GET /api/storage-session': { body: { needed: true, legacy: S3 } },
      'POST /api/storage-session/migrate': { body: { ok: true } },
    });
    await expect(Seal.ensure()).resolves.toMatchObject({ migrated: true });
    const body = calls[1].body;
    expect(body.driver).toBe('s3');
    await expect(Seal.unseal(body.sealed)).resolves.toEqual(S3);
  });

  it('does nothing when no session is needed', async () => {
    const calls = mockFetch({ 'GET /api/storage-session': { body: { needed: false } } });
    await expect(Seal.ensure()).resolves.toEqual({ opened: false });
    expect(calls).toHaveLength(1);
  });

  cryptoIt('adds the sealed copy (with kept secrets) to a save', async () => {
    await unlockWithTestKey();
    const stored = await Seal.seal(S3);
    mockFetch({ 'GET /api/account/storage': { body: { sealed: stored } } });
    const body = await Seal.withSealed({ driver: 's3', s3: { ...S3.s3, secretAccessKey: '' } });
    expect(body.s3.secretAccessKey).toBe('SK');
    await expect(Seal.unseal(body.sealed)).resolves.toEqual(S3);
    // Managed storage passes through untouched.
    await expect(Seal.withSealed({ driver: 'managed' })).resolves.toEqual({ driver: 'managed' });
  });

  it('marks the session as ended for the login page', () => {
    Seal.markSessionEnded();
    expect(sessionStorage.getItem('wo_session_ended')).toBe('1');
  });
});

describe('i18n-security strings', () => {
  it('has every key in en and de', () => {
    let packs = null;
    window.I18N = { extend: (p) => (packs = p) };
    jest.isolateModules(() => require('../public/js/i18n-security.js'));
    delete window.I18N;
    expect(Object.keys(packs.de).sort()).toEqual(Object.keys(packs.en).sort());
    for (const k of Object.keys(packs.en)) {
      expect(packs.de[k]).toBeTruthy();
    }
  });
});
