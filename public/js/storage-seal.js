'use strict';

/*
 * End-to-end sealed storage credentials (bring-your-own S3 / WebDAV).
 *
 * The account's storage credentials are encrypted here with the vault key
 * before they are saved, so the copy in the database is unreadable for the
 * server. After login this browser decrypts them and opens a *storage
 * session*: the server keeps them only for this login (encrypted with a key
 * that lives in an httpOnly cookie) and forgets them at logout or expiry.
 *
 *   WOStorageSeal.seal(cfg)          -> base64 ciphertext (vault key)
 *   WOStorageSeal.unseal(b64)        -> cfg
 *   WOStorageSeal.ensure()           -> open the storage session if needed
 *                                       (also migrates a legacy config once)
 *   WOStorageSeal.withSealed(sel)    -> selection + `sealed`, secrets merged
 *   WOStorageSeal.prefillShape(cfg)  -> form prefill without secrets
 *   WOStorageSeal.handleLocked()     -> recover from a 423, or tell the user
 *                                       to sign in again
 *
 * The vault key itself never leaves the browser.
 */
(function (root) {
  const FORMAT = 'wo-storage-v1';

  function t(key, fallback) {
    const v = root.I18N && root.I18N.t ? root.I18N.t(key) : key;
    return v && v !== key ? v : fallback || key;
  }

  async function vaultKey() {
    const key = root.WOCrypto && (await root.WOCrypto.getVaultKey());
    if (!key) {
      const err = new Error('vault_locked');
      err.code = 'vault_locked';
      throw err;
    }
    return key;
  }

  /** Keep only the fields the server understands, per driver. */
  function clean(cfg) {
    if (!cfg || typeof cfg !== 'object') return null;
    if (cfg.driver === 's3' && cfg.s3) {
      const s = cfg.s3;
      return {
        driver: 's3',
        s3: {
          endpoint: s.endpoint || '',
          region: s.region || '',
          bucket: s.bucket || '',
          accessKeyId: s.accessKeyId || '',
          secretAccessKey: s.secretAccessKey || '',
          forcePathStyle: s.forcePathStyle !== false,
          prefix: s.prefix || undefined,
        },
      };
    }
    if (cfg.driver === 'webdav' && cfg.webdav) {
      const w = cfg.webdav;
      return {
        driver: 'webdav',
        webdav: {
          url: w.url || '',
          username: w.username || '',
          password: w.password || '',
          authType: w.authType || 'auto',
          basePath: w.basePath || undefined,
        },
      };
    }
    return null;
  }

  async function seal(cfg) {
    const c = clean(cfg);
    if (!c) throw new Error('Unsupported storage type');
    const key = await vaultKey();
    return root.WOCrypto.encryptTextToB64(
      key,
      JSON.stringify({ format: FORMAT, config: c }),
    );
  }

  async function unseal(b64) {
    const key = await vaultKey();
    const json = await root.WOCrypto.decryptB64ToText(key, b64);
    const obj = JSON.parse(json);
    if (!obj || obj.format !== FORMAT) throw new Error('Unknown format');
    return clean(obj.config);
  }

  /**
   * Fill blank secrets of a form selection from the stored config (the form
   * never shows saved secrets; blank means "keep the current one").
   */
  function mergeSecrets(sel, existing) {
    const out = JSON.parse(JSON.stringify(sel || {}));
    if (!existing) return out;
    if (out.driver === 's3' && existing.driver === 's3' && out.s3 && !out.s3.secretAccessKey) {
      out.s3.secretAccessKey = existing.s3.secretAccessKey;
    }
    if (
      out.driver === 'webdav' &&
      existing.driver === 'webdav' &&
      out.webdav &&
      !out.webdav.password
    ) {
      out.webdav.password = existing.webdav.password;
    }
    return out;
  }

  /** Form prefill: everything but the secrets, which become has* flags. */
  function prefillShape(cfg) {
    if (!cfg) return null;
    if (cfg.driver === 's3') {
      const s = Object.assign({}, cfg.s3);
      const has = Boolean(s.secretAccessKey);
      delete s.secretAccessKey;
      return { driver: 's3', s3: Object.assign(s, { hasSecret: has }) };
    }
    if (cfg.driver === 'webdav') {
      const w = Object.assign({}, cfg.webdav);
      const has = Boolean(w.password);
      delete w.password;
      return { driver: 'webdav', webdav: Object.assign(w, { hasPassword: has }) };
    }
    return null;
  }

  async function request(method, url, body) {
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }
    if (!res.ok) {
      const err = new Error((data && data.message) || 'Request failed');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /** The storage config currently stored for the account (decrypted). */
  async function currentConfig() {
    const cfg = await request('GET', '/api/account/storage');
    if (cfg && cfg.sealed) return unseal(cfg.sealed);
    return null;
  }

  /**
   * Selection from the storage form → body for PUT /api/account/storage.
   * Own storage is sent together with its sealed copy; managed is unchanged.
   */
  async function withSealed(sel) {
    if (!sel || (sel.driver !== 's3' && sel.driver !== 'webdav')) return sel;
    let existing = null;
    try {
      existing = await currentConfig();
    } catch (e) {
      existing = null;
    }
    const full = mergeSecrets(sel, existing);
    const body = Object.assign({}, full);
    body.sealed = await seal(full);
    return body;
  }

  let pending = null;

  /** Open this login's storage session if the account needs one. */
  function ensure() {
    if (!pending) {
      pending = doEnsure().finally(() => {
        pending = null;
      });
    }
    return pending;
  }

  async function doEnsure() {
    const st = await request('GET', '/api/storage-session');
    if (!st || !st.needed) return { opened: false };
    if (st.sealed) {
      const cfg = await unseal(st.sealed);
      await request('POST', '/api/storage-session', cfg);
      return { opened: true };
    }
    if (st.legacy) {
      // One-time move: seal the server-readable copy with the vault key; the
      // server then deletes its readable copy.
      const cfg = clean(st.legacy);
      const body = Object.assign({}, cfg, { sealed: await seal(cfg) });
      await request('POST', '/api/storage-session/migrate', body);
      return { opened: true, migrated: true };
    }
    return { opened: false };
  }

  /** Tell the login page why the user landed there. */
  function markSessionEnded() {
    try {
      sessionStorage.setItem('wo_session_ended', '1');
    } catch (e) {
      /* storage unavailable */
    }
  }

  let lockedNotice = null;

  /**
   * A request came back 423 (storage locked). Try to unlock silently; if that
   * is impossible, explain it and send the user to sign in again.
   * Resolves true when the request can be retried.
   */
  async function handleLocked() {
    try {
      await ensure();
      return true;
    } catch (e) {
      if (e && e.status === 401) {
        markSessionEnded();
        root.location.href = '/login';
        return false;
      }
    }
    if (!lockedNotice) {
      lockedNotice = (async () => {
        const title = t('storage_locked_title', 'Your storage is locked');
        const message = t(
          'storage_locked_msg',
          'For your security, websidian only keeps your storage credentials while you are signed in, and this sign-in can no longer open them. Please sign in again to continue.',
        );
        if (typeof root.uiAlert === 'function') {
          await root.uiAlert(title, {
            message,
            okText: t('storage_locked_action', 'Sign in again'),
          });
        }
        try {
          await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' });
        } catch (e) {
          /* ignore */
        }
        if (root.WOCrypto && root.WOCrypto.clearVaultKey) root.WOCrypto.clearVaultKey();
        markSessionEnded();
        root.location.href = '/login';
      })();
    }
    await lockedNotice;
    return false;
  }

  const api = {
    seal,
    unseal,
    clean,
    mergeSecrets,
    prefillShape,
    withSealed,
    ensure,
    handleLocked,
    markSessionEnded,
  };
  root.WOStorageSeal = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
