'use strict';

/*
 * Settings → File storage: multiple storage connections ("vaults").
 *
 * Layout (views/app.ejs, #sc-root): status → current connection → other
 * connections → "+ Create new storage connection" wizard
 * (provider → details → what to do with the current vault).
 *
 * Credentials are sealed in this browser with the vault key
 * (WOStorageSeal) before they are stored; the server only sees them in
 * plain form to test a connection or to copy a vault, for that one request.
 * Nothing here ever deletes vault data: removing a connection only forgets
 * the entry, copying never removes files.
 *
 * Pure helpers are exported (module.exports) for tests.
 */
(function (root) {
  /** Provider presets shown in step 1. `tested` ones come first. */
  const PRESETS = [
    {
      id: 'nextcloud',
      driver: 'webdav',
      tested: true,
      icon: 'bi-cloud',
      label: 'Nextcloud',
      fields: { url: 'https://cloud.example.com/remote.php/dav/files/USERNAME', authType: 'auto' },
      hintKey: 'sc_hint_nextcloud',
    },
    {
      id: 'koofr',
      driver: 'webdav',
      tested: true,
      icon: 'bi-cloud-fill',
      label: 'Koofr',
      fields: { url: 'https://app.koofr.net/dav/Koofr', authType: 'auto' },
      value: { url: 'https://app.koofr.net/dav/Koofr' },
      hintKey: 'sc_hint_koofr',
    },
    {
      id: 'megas4',
      driver: 's3',
      tested: true,
      icon: 'bi-bucket',
      label: 'Mega S4',
      fields: { endpoint: 'https://s3.eu-central-2.s4.mega.io', region: 'eu-central-2' },
      hintKey: 'sc_hint_megas4',
    },
    { id: 'webdav', driver: 'webdav', tested: false, icon: 'bi-hdd-network', labelKey: 'sc_other_webdav', hintKey: 'sc_hint_other' },
    { id: 's3', driver: 's3', tested: false, icon: 'bi-hdd-stack', labelKey: 'sc_other_s3', hintKey: 'sc_hint_other' },
  ];
  const MANAGED = { id: 'managed', driver: 'managed', tested: true, icon: 'bi-cloud-check', labelKey: 'storage_type_managed', hintKey: 'sc_hint_managed' };

  /** What step 3 offers: only when a current vault exists and we create. */
  function needsDataStep(state) {
    return Boolean(state.activeId) && !state.editId;
  }

  /** Readable host of a decrypted config, for the connection card. */
  function hostOf(cfg) {
    if (!cfg) return '';
    const raw = cfg.driver === 's3' ? cfg.s3 && cfg.s3.endpoint : cfg.webdav && cfg.webdav.url;
    try {
      const u = new URL(raw);
      const extra = cfg.driver === 's3' && cfg.s3.bucket ? ' · ' + cfg.s3.bucket : '';
      return u.host + extra;
    } catch (e) {
      return '';
    }
  }

  /** Parse NDJSON chunks; returns [objects, remainder]. */
  function parseNdjson(buffer) {
    const lines = buffer.split('\n');
    const rest = lines.pop();
    const out = [];
    for (const l of lines) {
      if (!l.trim()) continue;
      try {
        out.push(JSON.parse(l));
      } catch (e) {
        /* ignore partial garbage */
      }
    }
    return [out, rest];
  }

  /** Whether two decrypted configs carry the same credentials. */
  function sameCreds(a, b) {
    return JSON.stringify(a || null) === JSON.stringify(b || null);
  }

  const helpers = { PRESETS, needsDataStep, hostOf, parseNdjson, sameCreds };
  if (typeof module !== 'undefined' && module.exports) module.exports = helpers;
  if (typeof document === 'undefined') return;

  const $ = (id) => document.getElementById(id);
  const t = (k, v) => (root.I18N && root.I18N.t ? root.I18N.t(k, v) : k);
  const Seal = () => root.WOStorageSeal;

  const state = {
    list: [],
    activeId: null,
    managedAvailable: false,
    plain: {}, // id → decrypted config (memory only, for the cards)
    step: 1,
    preset: null,
    editId: null,
    createdId: null,
    abort: null,
    busy: false,
  };

  async function api(method, url, body) {
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    let res = await fetch(url, opts);
    if (res.status === 423 && Seal() && (await Seal().handleLocked())) {
      res = await fetch(url, opts);
    }
    if (res.status === 401) {
      if (Seal()) Seal().markSessionEnded();
      root.location.href = '/login';
      throw new Error('Not authenticated');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(
        Array.isArray(data.message) ? data.message.join(' ') : data.message || t('storage_save_failed'),
      );
      err.data = data;
      throw err;
    }
    return data;
  }

  function driverLabel(driver) {
    return driver === 'managed'
      ? t('storage_type_managed')
      : driver === 's3'
        ? t('storage_type_s3')
        : t('storage_type_webdav');
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function button(cls, icon, label, onClick) {
    const b = el('button', cls);
    b.type = 'button';
    if (icon) {
      const i = el('i', 'bi ' + icon);
      i.setAttribute('aria-hidden', 'true');
      b.append(i, ' ');
    }
    b.append(el('span', null, label));
    b.addEventListener('click', onClick);
    return b;
  }

  /* ---------- load + render ---------- */

  async function load() {
    if (!$('sc-root')) return;
    try {
      const data = await api('GET', '/api/storage-connections');
      state.list = data.connections || [];
      state.activeId = data.activeId || null;
      state.managedAvailable = !!data.managedAvailable;
      for (const c of state.list) {
        if (c.sealed && !state.plain[c.id] && Seal()) {
          state.plain[c.id] = await Seal().unseal(c.sealed).catch(() => null);
        }
      }
    } catch (e) {
      state.list = [];
    }
    render();
  }

  function active() {
    return state.list.find((c) => c.id === state.activeId) || null;
  }

  function render() {
    const cur = active();
    const status = $('sc-status');
    status.classList.remove('is-unknown', 'is-connected', 'is-disconnected');
    status.classList.add(cur ? 'is-connected' : 'is-disconnected');
    $('sc-status-title').textContent = cur ? t('sc_status_connected', { name: cur.name }) : t('storage_not_connected');
    $('sc-status-sub').textContent = cur ? driverLabel(cur.driver) : t('sc_status_none_hint');

    $('sc-current-group').hidden = !cur;
    const box = $('sc-current');
    box.textContent = '';
    if (cur) box.appendChild(card(cur, true));

    const others = state.list.filter((c) => c.id !== state.activeId);
    $('sc-others-group').hidden = others.length === 0;
    const ul = $('sc-others');
    ul.textContent = '';
    for (const c of others) {
      const li = el('li');
      li.appendChild(card(c, false));
      ul.appendChild(li);
    }
    $('sc-add').hidden = !$('sc-wizard').hidden;
  }

  function card(c, isActive) {
    const wrap = el('div', 'sc-conn' + (isActive ? ' is-active' : ''));
    const info = el('div', 'sc-conn-info');
    const title = el('div', 'sc-conn-title');
    title.append(el('strong', null, c.name));
    if (isActive) title.append(el('span', 'ai-badge is-ok', t('sc_in_use')));
    info.append(title);
    if (c.description) info.append(el('span', 'sc-conn-desc', c.description));
    const meta = [driverLabel(c.driver), hostOf(state.plain[c.id])].filter(Boolean);
    meta.push(c.quotaGb ? t('sc_quota', { gb: c.quotaGb }) : t('sc_quota_none'));
    info.append(el('span', 'sc-conn-meta', meta.join(' · ')));

    const actions = el('div', 'sc-conn-actions');
    if (!isActive) {
      actions.append(button('btn-primary', 'bi-arrow-left-right', t('sc_switch'), () => switchTo(c)));
      actions.append(button('btn-ghost', 'bi-files', t('sc_copy_here'), () => copyInto(c)));
    }
    actions.append(button('btn-ghost', 'bi-pencil', t('sc_edit'), () => openWizard(c)));
    if (!isActive) actions.append(button('btn-ghost', 'bi-x-lg', t('sc_remove'), () => removeConn(c)));
    wrap.append(info, actions);
    return wrap;
  }

  /* ---------- actions on existing connections ---------- */

  function confirm(title, message, okText, danger) {
    return typeof root.uiConfirm === 'function'
      ? root.uiConfirm(title, { message, okText, danger })
      : Promise.resolve(root.confirm(message));
  }

  async function afterSwitch() {
    // New vault: drop caches of the old one and reload the app with it.
    if (Seal()) await Seal().ensure().catch(() => undefined);
    if (typeof root.clearSearchCache === 'function') await root.clearSearchCache().catch(() => undefined);
    root.location.reload();
  }

  async function switchTo(c) {
    const ok = await confirm(t('sc_switch_title', { name: c.name }), t('sc_switch_msg'), t('sc_switch'));
    if (!ok) return;
    try {
      await api('POST', '/api/storage-connections/' + c.id + '/activate');
      await afterSwitch();
    } catch (e) {
      flash(e.message);
    }
  }

  async function removeConn(c) {
    const ok = await confirm(t('sc_remove_title', { name: c.name }), t('sc_remove_msg'), t('sc_remove'));
    if (!ok) return;
    try {
      await api('DELETE', '/api/storage-connections/' + c.id);
      delete state.plain[c.id];
      await load();
    } catch (e) {
      flash(e.message);
    }
  }

  function flash(msg) {
    if (typeof root.flash === 'function') root.flash(msg);
  }

  /** Copy the current vault into an existing connection (from its card). */
  async function copyInto(c) {
    openWizard(null);
    state.createdId = c.id;
    state.preset = presetFor(c.driver);
    setStep(3);
    const add = document.querySelector('input[name="sc-choice"][value="copy"]');
    if (add) add.checked = true;
    $('sc-wizard-title').textContent = t('sc_copy_title', { name: c.name });
  }

  function presetFor(driver) {
    return driver === 'managed' ? MANAGED : PRESETS.find((p) => p.driver === driver && !p.tested);
  }

  /* ---------- wizard ---------- */

  function form() {
    return root.StorageForm && root.StorageForm.get('conn');
  }

  function showError(msg) {
    const e = $('sc-error');
    e.textContent = msg || '';
    e.hidden = !msg;
  }

  function setStep(n) {
    state.step = n;
    document.querySelectorAll('#sc-wizard .sc-step').forEach((s) => {
      s.hidden = Number(s.getAttribute('data-step')) !== n;
    });
    document.querySelectorAll('#sc-wizard .sc-steps li').forEach((li) => {
      const k = Number(li.getAttribute('data-step'));
      li.classList.toggle('is-current', k === n);
      li.classList.toggle('is-done', k < n);
      li.hidden = k === 3 && !needsDataStep(state) && !state.createdId;
    });
    $('sc-back').hidden = n === 1 || !!state.editId || (n === 3 && !!state.createdId);
    $('sc-next').hidden = n === 1;
    $('sc-next').textContent =
      n === 3 ? t('sc_start') : state.editId ? t('save') : needsDataStep(state) ? t('sc_next') : t('sc_create');
    showError('');
  }

  function renderProviders() {
    const box = $('sc-providers');
    const other = $('sc-providers-other');
    box.textContent = '';
    other.textContent = '';
    const list = state.managedAvailable ? [MANAGED].concat(PRESETS) : PRESETS;
    for (const p of list) {
      const b = el('button', 'sc-option sc-provider');
      b.type = 'button';
      const head = el('span', 'sc-option-title');
      const i = el('i', 'bi ' + p.icon);
      i.setAttribute('aria-hidden', 'true');
      head.append(i, ' ', el('span', null, p.label || t(p.labelKey)));
      b.append(head);
      b.append(el('span', 'sc-option-text', driverLabel(p.driver)));
      b.append(el('span', 'ai-badge ' + (p.tested ? 'is-ok' : 'is-warn'), p.tested ? t('sc_tested') : t('sc_not_tested')));
      b.addEventListener('click', () => choosePreset(p));
      (p.tested ? box : other).appendChild(b);
    }
  }

  function setDriver(driver) {
    const r = document.querySelector('input[name="conn-driver"][value="' + driver + '"]');
    if (r) {
      r.checked = true;
      r.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function fieldEl(driver, name) {
    const grp = document.querySelector('#sc-wizard [data-driver="' + driver + '"]');
    return grp ? grp.querySelector('[data-field="' + name + '"]') : null;
  }

  function resetFields() {
    document.querySelectorAll('#sc-wizard [data-field]').forEach((f) => {
      if (f.type === 'checkbox') f.checked = f.getAttribute('data-field') === 'forcePathStyle';
      else if (f.tagName === 'SELECT') f.value = 'auto';
      else f.value = '';
    });
  }

  function choosePreset(p) {
    state.preset = p;
    resetFields();
    setDriver(p.driver);
    for (const [k, v] of Object.entries(p.fields || {})) {
      const f = fieldEl(p.driver, k);
      if (f && f.tagName !== 'SELECT') f.placeholder = v;
    }
    for (const [k, v] of Object.entries(p.value || {})) {
      const f = fieldEl(p.driver, k);
      if (f) f.value = v;
    }
    $('sc-name').value = p.label || '';
    $('sc-desc').value = '';
    $('sc-preset-note').textContent = t(p.hintKey);
    if (form()) form().clearStatus();
    setStep(2);
    $('sc-name').focus();
  }

  function openWizard(edit) {
    state.editId = edit ? edit.id : null;
    state.createdId = null;
    state.preset = null;
    $('sc-wizard').hidden = false;
    $('sc-add').hidden = true;
    $('sc-wizard-title').textContent = edit ? t('sc_edit_title', { name: edit.name }) : t('sc_add');
    $('sc-progress').hidden = true;
    $('sc-conflict').hidden = true;
    setBusy(false);
    if (edit) {
      state.preset = presetFor(edit.driver);
      resetFields();
      setDriver(edit.driver);
      const plain = state.plain[edit.id];
      if (form()) form().prefill(Object.assign({ quotaGb: edit.quotaGb }, Seal() ? Seal().prefillShape(plain) || {} : {}));
      $('sc-name').value = edit.name;
      $('sc-desc').value = edit.description || '';
      $('sc-preset-note').textContent = t('sc_edit_hint');
      setStep(2);
    } else {
      renderProviders();
      setStep(1);
    }
    $('sc-wizard').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function closeWizard() {
    if (state.abort) state.abort.abort();
    $('sc-wizard').hidden = true;
    $('sc-add').hidden = false;
    state.editId = null;
    state.createdId = null;
  }

  function setBusy(on) {
    state.busy = on;
    $('sc-next').disabled = on;
    $('sc-back').disabled = on;
  }

  /** Step 2 → validate, test on the server and save the sealed copy. */
  async function saveDetails() {
    const f = form();
    const name = $('sc-name').value.trim();
    if (!name) {
      showError(t('sc_err_name'));
      $('sc-name').focus();
      return;
    }
    const sel = f.collect();
    if (state.editId) return saveEdit(sel, name);
    if (sel.driver === 'webdav' && (!sel.webdav.url || !sel.webdav.password)) return showError(t('sc_err_fields'));
    if (sel.driver === 's3' && (!sel.s3.endpoint || !sel.s3.bucket || !sel.s3.accessKeyId || !sel.s3.secretAccessKey)) {
      return showError(t('sc_err_fields'));
    }
    const body = Object.assign({}, sel, { name, description: $('sc-desc').value.trim() });
    if (sel.driver !== 'managed') body.sealed = await Seal().seal(sel);
    f.showStatus('pending', t('storage_testing'));
    const res = await api('POST', '/api/storage-connections', body);
    if (!res.ok) {
      f.showStatus('fail', f.errMessage(res.code));
      return;
    }
    f.showStatus('ok', t('storage_test_ok'));
    if (sel.driver !== 'managed') state.plain[res.id] = Seal().clean(sel);
    if (res.active) {
      // First connection: it is in use now (the reload re-checks setup).
      await afterSwitch();
      return;
    }
    state.createdId = res.id;
    setStep(3);
  }

  async function saveEdit(sel, name) {
    const id = state.editId;
    const c = state.list.find((x) => x.id === id);
    const body = { name, description: $('sc-desc').value.trim(), quotaGb: sel.quotaGb || 0 };
    if (c.driver !== 'managed') {
      const merged = Seal().clean(Seal().mergeSecrets(sel, state.plain[id]));
      if (!sameCreds(merged, Seal().clean(state.plain[id]))) {
        body.credentials = Object.assign({}, merged, { sealed: await Seal().seal(merged) });
        form().showStatus('pending', t('storage_testing'));
      }
    }
    const res = await api('PATCH', '/api/storage-connections/' + id, body);
    if (!res.ok) {
      form().showStatus('fail', form().errMessage(res.code));
      return;
    }
    if (body.credentials) state.plain[id] = Seal().clean(body.credentials);
    closeWizard();
    flash(t('storage_saved'));
    if (id === state.activeId && body.credentials) return afterSwitch();
    await load();
  }

  function targetCreds(id) {
    const c = state.list.find((x) => x.id === id);
    if (!c || c.driver === 'managed') return { driver: 'managed' };
    return state.plain[id];
  }

  /** Step 3 → copy / fresh / add only. */
  async function runChoice() {
    const choice = (document.querySelector('input[name="sc-choice"]:checked') || {}).value || 'add';
    const id = state.createdId;
    if (choice === 'add') {
      closeWizard();
      flash(t('sc_added'));
      return load();
    }
    if (choice === 'fresh') {
      await api('POST', '/api/storage-connections/' + id + '/activate');
      return afterSwitch();
    }
    const creds = targetCreds(id);
    if (!creds) return showError(t('sc_err_unseal'));
    const conflict = $('sc-conflict');
    if (conflict.hidden) {
      const info = await api('POST', '/api/storage-connections/' + id + '/inspect', { credentials: creds });
      if (!info.ok) return showError(form() ? form().errMessage(info.code) : t('storage_save_failed'));
      if (info.fileCount > 0) {
        $('sc-conflict-text').textContent = t('sc_conflict_msg', { n: info.fileCount });
        conflict.hidden = false;
        $('sc-next').textContent = t('sc_copy_start');
        return;
      }
    }
    const mode = (document.querySelector('input[name="sc-conflict"]:checked') || {}).value || 'keep';
    return copy(id, creds, conflict.hidden ? 'keep' : mode);
  }

  async function copy(targetId, credentials, mode) {
    $('sc-progress').hidden = false;
    $('sc-choices').hidden = true;
    $('sc-conflict').hidden = true;
    const fill = $('sc-progress-fill');
    const text = $('sc-progress-text');
    text.textContent = t('sc_copy_prepare');
    state.abort = new AbortController();
    $('sc-cancel').textContent = t('sc_copy_stop');
    let last = null;
    let res;
    try {
      res = await fetch('/api/storage-connections/migrate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId, credentials, mode }),
        signal: state.abort.signal,
      });
    } catch (e) {
      return copyEnded(null, e);
    }
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      return copyEnded(null, new Error(data.message || t('sc_copy_failed')));
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        let items;
        [items, buf] = parseNdjson(buf + dec.decode(value, { stream: true }));
        for (const m of items) {
          last = m;
          if (m.total != null) {
            fill.style.width = (m.total ? Math.round((m.done / m.total) * 100) : 100) + '%';
            text.textContent = t('sc_copy_progress', { done: m.done, total: m.total, skipped: m.skipped || 0 });
          }
        }
      }
    } catch (e) {
      return copyEnded(last, e);
    }
    return copyEnded(last, null);
  }

  async function copyEnded(last, err) {
    state.abort = null;
    $('sc-cancel').textContent = t('cancel');
    if (last && last.ok) {
      flash(t('sc_copy_done', { copied: last.copied, skipped: last.skipped }));
      return afterSwitch();
    }
    const aborted = err && err.name === 'AbortError';
    $('sc-choices').hidden = false;
    showError(aborted ? t('sc_copy_stopped') : (last && last.error) || (err && err.message) || t('sc_copy_failed'));
    await load();
  }

  async function next() {
    if (state.busy) return;
    setBusy(true);
    try {
      if (state.step === 2) await saveDetails();
      else if (state.step === 3) await runChoice();
    } catch (e) {
      showError(e.message === 'vault_locked' ? t('sc_err_unseal') : e.message);
    } finally {
      setBusy(false);
    }
  }

  function init() {
    if (!$('sc-root')) return;
    $('sc-add').addEventListener('click', () => openWizard(null));
    $('sc-cancel').addEventListener('click', () => (state.abort ? state.abort.abort() : closeWizard()));
    $('sc-back').addEventListener('click', () => setStep(state.step - 1));
    $('sc-next').addEventListener('click', next);
    $('sc-other-toggle').addEventListener('click', () => {
      const o = $('sc-providers-other');
      o.hidden = !o.hidden;
    });
    // Reload whenever the File storage pane is shown.
    const pane = document.querySelector('.settings-pane[data-pane="storage"]');
    if (pane && root.MutationObserver) {
      new MutationObserver(() => {
        if (!pane.hidden && $('sc-wizard').hidden) load();
      }).observe(pane, { attributes: true, attributeFilter: ['hidden'] });
    }
    load();
  }

  root.WOStorageConnections = Object.assign({ load, render, state }, helpers);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
