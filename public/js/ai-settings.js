'use strict';

/*
 * Settings → AI pane: AI Mode switch, model providers (OpenRouter sign-in and
 * custom OpenAI-compatible endpoints), web search, daily briefing and the
 * monthly soft limit. Also completes the OpenRouter OAuth (PKCE) redirect.
 *
 * Load after ai-store.js / ai-providers.js. Exposes window.WOAiSettings.
 */
(function () {
  const U = window.WOAiUtil;
  const S = window.WOAiStore;
  const P = window.WOAiProviders;
  const PKCE_KEY = 'wo-ai-pkce';
  const OAUTH_FLAG = 'ai_oauth';

  const el = (id) => document.getElementById(id);
  let editingId = null; // provider being edited, or null for a new one
  let editingType = 'openai';

  function newId() {
    const b = new Uint8Array(8);
    window.crypto.getRandomValues(b);
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  }

  function errorMessage(err) {
    if (!err) return t('ai_err_http');
    const key = err.code || 'ai_err_http';
    let msg = t(key, { origin: window.location.origin });
    if (err.detail && key !== 'ai_err_cors') msg += ' — ' + err.detail;
    return msg;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function render() {
    const st = S.state;
    const toggle = el('ai-enabled-toggle');
    if (!toggle) return;
    toggle.checked = st.userEnabled;
    el('ai-enc-note').hidden = !window.WOAiVault.encrypted();
    el('ai-locked-note').hidden = !st.locked;
    el('ai-models-group').classList.toggle('ai-disabled', !st.userEnabled);

    renderList();

    const sBtn = el('ai-server-btn');
    sBtn.hidden = !st.serverModel;
    if (st.serverModel) {
      el('ai-server-btn-label').textContent = t('ai_server_btn', { name: st.serverModel.name });
    }

    el('ai-web-toggle').checked = st.config.webSearch;
    el('ai-web-toggle').disabled = !st.searchAvailable;
    el('ai-web-unavailable').hidden = st.searchAvailable;
    el('ai-briefing-toggle').checked = st.config.briefing.enabled;
    el('ai-savechats-toggle').checked = st.config.saveChats;
    const folder = el('ai-briefing-folder');
    if (document.activeElement !== folder) folder.value = st.config.briefing.folder;
    const budget = el('ai-budget-input');
    if (document.activeElement !== budget) budget.value = String(st.config.budget.monthlyTokens || 0);
    const used = U.usedThisMonth(st.config, new Date());
    el('ai-budget-used').textContent = t('ai_budget_used', {
      used: used.toLocaleString(),
      limit: st.config.budget.monthlyTokens
        ? st.config.budget.monthlyTokens.toLocaleString()
        : t('ai_budget_unlimited'),
    });
  }

  function renderList() {
    const st = S.state;
    const list = el('ai-provider-list');
    if (!list) return;
    list.textContent = '';
    const current = el('ai-current');
    current.textContent = '';
    const active = S.provider();
    // Current connection on top, the rest below.
    if (active) current.appendChild(providerRow(active, active));
    const others = st.config.providers.filter((p) => !active || p.id !== active.id);
    for (const p of others) list.appendChild(providerRow(p, active));
    el('ai-others-group').hidden = others.length === 0;
    el('ai-provider-empty').hidden = Boolean(active);
    renderModeStatus(active);
    // Spell out what "not reachable" means for the model in use.
    const note = el('ai-conn-note');
    const live = active && window.WOAiStatus ? window.WOAiStatus.get(active.id) : null;
    note.hidden = !(live && live.status === 'offline');
    if (!note.hidden) note.textContent = t('ai_conn_offline_msg', { name: active.name || active.baseUrl });
  }

  /** Status line in the AI Mode card: on/off, and is the model reachable? */
  function renderModeStatus(active) {
    const box = el('ai-mode-status');
    if (!box) return;
    const st = S.state;
    const live = active && window.WOAiStatus ? window.WOAiStatus.get(active.id) : null;
    let cls = 'is-disconnected';
    let title = t('ai_mode_off');
    let sub = t('ai_mode_off_hint');
    if (st.userEnabled && !active) {
      title = t('ai_mode_on_nomodel');
      sub = t('ai_mode_on_nomodel_hint');
    } else if (st.userEnabled && active) {
      const name = active.name || active.baseUrl;
      if (live && live.status === 'offline') {
        title = t('ai_mode_offline', { name });
        sub = t('ai_conn_offline_msg', { name });
      } else if (live && live.status === 'online' && !live.error) {
        cls = 'is-connected';
        title = t('ai_mode_connected', { name });
        sub = active.model || '';
      } else {
        cls = 'is-unknown';
        title = t('ai_mode_checking', { name });
        sub = active.model || '';
      }
    }
    box.classList.remove('is-unknown', 'is-connected', 'is-disconnected');
    box.classList.add(cls);
    el('ai-mode-status-title').textContent = title;
    el('ai-mode-status-sub').textContent = sub;
  }

  /** Live badge: reachable right now? Falls back to the saved test result. */
  function liveBadge(p) {
    const live = window.WOAiStatus ? window.WOAiStatus.get(p.id) : { status: 'unknown' };
    const badge = document.createElement('span');
    let cls = 'is-warn';
    let key = 'ai_status_untested';
    if (live.status === 'online') {
      cls = live.error ? 'is-warn' : 'is-ok';
      key = live.error ? 'ai_conn_model_missing' : 'ai_conn_online';
    } else if (live.status === 'offline') {
      cls = 'is-bad';
      key = 'ai_conn_offline';
    } else if (live.status === 'checking') {
      cls = '';
      key = 'ai_conn_checking';
    } else if (U.providerReady(p)) {
      cls = 'is-ok';
      key = 'ai_status_ready';
    }
    badge.className = 'ai-badge ' + cls;
    badge.textContent = t(key);
    if (live.at) badge.title = t('ai_conn_checked', { time: new Date(live.at).toLocaleTimeString() });
    return badge;
  }

  function checkAll() {
    if (!window.WOAiStatus) return;
    for (const p of S.state.config.providers) {
      if (U.providerReady(p)) window.WOAiStatus.check(p, { force: true });
    }
  }

  function providerRow(p, active) {
    const li = document.createElement('li');
    li.className = 'ai-provider' + (active && active.id === p.id ? ' is-active' : '');
    const info = document.createElement('div');
    info.className = 'ai-provider-info';
    const name = document.createElement('strong');
    name.textContent = p.name || (p.type === 'openrouter' ? 'OpenRouter' : p.baseUrl);
    const meta = document.createElement('span');
    meta.className = 'ai-provider-meta';
    meta.textContent = (p.model || t('ai_no_model')) + (p.relay ? ' · ' + t('ai_via_server') : '');
    info.append(name, meta, liveBadge(p));

    const actions = document.createElement('div');
    actions.className = 'ai-provider-btns';
    if (!(active && active.id === p.id)) {
      actions.appendChild(button('ai_use_btn', () => setActive(p.id)));
    }
    if (U.providerReady(p) && window.WOAiStatus) {
      actions.appendChild(button('ai_conn_retry', () => window.WOAiStatus.check(p, { force: true })));
    }
    actions.appendChild(button('ai_edit_btn', () => openForm(p)));
    actions.appendChild(button('ai_remove_btn', () => removeProvider(p), true));
    li.append(info, actions);
    return li;
  }

  function button(key, onClick, danger) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-ghost btn-sm' + (danger ? ' btn-ghost-danger' : '');
    b.textContent = t(key);
    b.addEventListener('click', onClick);
    return b;
  }

  // ---------------------------------------------------------------------------
  // Provider form
  // ---------------------------------------------------------------------------

  function openForm(p) {
    const form = el('ai-provider-form');
    editingId = p ? p.id : null;
    editingType = p ? p.type : 'openai';
    const isOR = editingType === 'openrouter';
    const isServer = editingType === 'server';
    const fixed = isOR || isServer; // endpoint + key are not the user's to set
    el('ai-form-title').textContent = isServer
      ? t('ai_form_title_server', { name: S.state.serverModel ? S.state.serverModel.name : '' })
      : t(isOR ? 'ai_form_title_or' : p ? 'ai_form_title_edit' : 'ai_form_title_add');
    el('ai-f-name').value = p ? p.name : '';
    el('ai-f-url').value = p ? p.baseUrl : '';
    el('ai-f-key').value = p ? p.apiKey : '';
    el('ai-f-model').value = p ? p.model : '';
    el('ai-f-relay').checked = Boolean(p && p.relay);
    el('ai-f-url-row').hidden = fixed;
    el('ai-f-key-row').hidden = fixed;
    el('ai-f-relay-row').hidden = fixed || !S.state.relayAvailable;
    el('ai-f-relay-hint').hidden = fixed || !S.state.relayAvailable;
    el('ai-f-server-note').hidden = !isServer;
    el('ai-f-models').textContent = '';
    setStatus('');
    updateLocalHint();
    showAddOptions(false);
    form.hidden = false;
    el('ai-add-toggle').hidden = true;
    form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    (fixed ? el('ai-f-model') : el('ai-f-name')).focus();
    if (fixed) testConnection(true);
  }

  function closeForm() {
    el('ai-provider-form').hidden = true;
    editingId = null;
    showAddOptions(false);
  }

  /** "+ Add new AI connection" reveals the option cards. */
  function showAddOptions(on) {
    const opts = el('ai-add-options');
    const btn = el('ai-add-toggle');
    if (!opts || !btn) return;
    opts.hidden = !on;
    btn.hidden = on || !el('ai-provider-form').hidden;
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  function setStatus(text, kind) {
    const s = el('ai-f-status');
    s.textContent = text;
    s.classList.toggle('form-error', kind === 'error');
    s.classList.toggle('ai-ok', kind === 'ok');
  }

  function updateLocalHint() {
    const hint = el('ai-f-local-hint');
    const chk = U.checkBaseUrl(el('ai-f-url').value);
    const local = editingType === 'openai' && chk.ok && chk.local;
    hint.hidden = !local;
    if (local) hint.textContent = t('ai_local_hint', { origin: window.location.origin });
    if (local) el('ai-f-relay').checked = false;
  }

  /** Provider object from the form, or {error}. */
  function readForm() {
    const existing = S.state.config.providers.find((x) => x.id === editingId);
    const p = {
      id: editingId || newId(),
      type: editingType,
      name: el('ai-f-name').value.trim(),
      baseUrl: editingType === 'server' ? U.SERVER_BASE : U.OPENROUTER_BASE,
      apiKey:
        editingType === 'server'
          ? ''
          : existing && editingType === 'openrouter'
            ? existing.apiKey
            : el('ai-f-key').value.trim(),
      model: el('ai-f-model').value.trim(),
      relay: editingType === 'openai' && S.state.relayAvailable && el('ai-f-relay').checked,
      tested: false,
    };
    if (editingType === 'openai') {
      const chk = U.checkBaseUrl(el('ai-f-url').value);
      if (!chk.ok) return { error: chk.error };
      p.baseUrl = chk.url;
      if (p.relay && !/^https:/i.test(p.baseUrl)) return { error: 'ai_err_relay_https' };
      if (!p.name) p.name = new URL(p.baseUrl).host;
    } else if (!p.name) {
      p.name =
        editingType === 'server' && S.state.serverModel ? S.state.serverModel.name : 'OpenRouter';
    }
    return { provider: p };
  }

  async function testConnection(silent) {
    const r = readForm();
    if (r.error) {
      setStatus(t(r.error), 'error');
      return null;
    }
    const p = r.provider;
    setStatus(t('ai_testing'));
    try {
      const models = await P.listModels(p);
      const dl = el('ai-f-models');
      dl.textContent = '';
      for (const id of models.slice(0, 500)) {
        const o = document.createElement('option');
        o.value = id;
        dl.appendChild(o);
      }
      if (!el('ai-f-model').value && models.length) {
        el('ai-f-model').value = editingType === 'openrouter' && models.includes('openrouter/auto')
          ? 'openrouter/auto'
          : models[0];
        p.model = el('ai-f-model').value;
      }
      if (p.model && models.length && !models.includes(p.model)) {
        setStatus(t('ai_test_ok_model_missing', { count: models.length }), 'error');
      } else {
        setStatus(t('ai_test_ok', { count: models.length }), 'ok');
      }
      p.tested = Boolean(p.model);
      return p;
    } catch (err) {
      if (!silent || err.code !== 'ai_err_cors') setStatus(errorMessage(err), 'error');
      return null;
    }
  }

  async function saveForm(e) {
    if (e) e.preventDefault();
    const tested = await testConnection(false);
    if (!tested) return;
    if (!tested.model) {
      setStatus(t('ai_err_model_required'), 'error');
      return;
    }
    tested.tested = true;
    try {
      await S.update((cfg) => {
        const i = cfg.providers.findIndex((x) => x.id === tested.id);
        if (i >= 0) cfg.providers[i] = tested;
        else cfg.providers.push(tested);
        if (!cfg.activeProviderId || i < 0) cfg.activeProviderId = tested.id;
      });
      closeForm();
      flash(t('ai_saved'));
    } catch (err) {
      setStatus(err.message || t('ai_err_http'), 'error');
    }
  }

  async function setActive(id) {
    await S.update((cfg) => {
      cfg.activeProviderId = id;
    });
  }

  async function removeProvider(p) {
    const ok = await uiConfirm(t('ai_remove_title'), {
      message: t('ai_remove_msg', { name: p.name || p.baseUrl }),
      okText: t('ai_remove_btn'),
      danger: true,
    });
    if (!ok) return;
    await S.update((cfg) => {
      cfg.providers = cfg.providers.filter((x) => x.id !== p.id);
      if (cfg.activeProviderId === p.id) cfg.activeProviderId = null;
    });
    if (editingId === p.id) closeForm();
  }

  // ---------------------------------------------------------------------------
  // OpenRouter OAuth (PKCE)
  // ---------------------------------------------------------------------------

  async function startOpenRouter() {
    const { verifier, challenge } = await P.createPkce();
    try {
      sessionStorage.setItem(PKCE_KEY, verifier);
    } catch (e) {
      flash(t('ai_err_storage'));
      return;
    }
    const cb = window.location.origin + '/?' + OAUTH_FLAG + '=1';
    window.location.href = U.openRouterAuthUrl(cb, challenge);
  }

  /** Finish the redirect back from OpenRouter (`/?ai_oauth=1&code=…`). */
  async function completeOAuthIfReturning() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has(OAUTH_FLAG)) return;
    const code = params.get('code');
    params.delete(OAUTH_FLAG);
    params.delete('code');
    const qs = params.toString();
    history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash);
    let verifier = null;
    try {
      verifier = sessionStorage.getItem(PKCE_KEY);
      sessionStorage.removeItem(PKCE_KEY);
    } catch (e) {
      /* ignore */
    }
    if (!code || !verifier) {
      await uiAlert(t('ai_oauth_failed_title'), { message: t('ai_oauth_failed_msg') });
      return;
    }
    try {
      const key = await P.exchangeOpenRouterCode(code, verifier);
      const existing = S.state.config.providers.find((x) => x.type === 'openrouter');
      const provider = {
        id: existing ? existing.id : newId(),
        type: 'openrouter',
        name: 'OpenRouter',
        baseUrl: U.OPENROUTER_BASE,
        apiKey: key,
        model: existing ? existing.model : '',
        relay: false,
        tested: false,
      };
      await S.update((cfg) => {
        const i = cfg.providers.findIndex((x) => x.id === provider.id);
        if (i >= 0) cfg.providers[i] = provider;
        else cfg.providers.push(provider);
        cfg.activeProviderId = provider.id;
      });
      if (!S.state.userEnabled) await S.setEnabled(true);
      openAiPane();
      openForm(provider);
    } catch (err) {
      await uiAlert(t('ai_oauth_failed_title'), { message: errorMessage(err) });
    }
  }

  function openAiPane() {
    try {
      openDashboard();
      showSettingsPane('ai', true);
    } catch (e) {
      /* settings unavailable */
    }
  }

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  function wire() {
    el('ai-enabled-toggle').addEventListener('change', async (e) => {
      const want = e.target.checked;
      try {
        await S.setEnabled(want);
      } catch (err) {
        e.target.checked = !want;
        flash(err.message || t('ai_err_http'));
      }
    });
    el('ai-openrouter-btn').addEventListener('click', () => {
      startOpenRouter().catch((err) => flash(errorMessage(err)));
    });
    el('ai-add-custom').addEventListener('click', () => openForm(null));
    el('ai-add-toggle').addEventListener('click', () => showAddOptions(true));
    el('ai-server-btn').addEventListener('click', () => {
      const existing = S.state.config.providers.find((x) => x.type === 'server');
      openForm(
        existing || {
          id: newId(),
          type: 'server',
          name: S.state.serverModel.name,
          baseUrl: U.SERVER_BASE,
          apiKey: '',
          model: '',
          relay: false,
        },
      );
    });
    el('ai-provider-form').addEventListener('submit', saveForm);
    el('ai-f-test').addEventListener('click', () => testConnection(false));
    el('ai-f-cancel').addEventListener('click', () => {
      closeForm();
      el('ai-add-toggle').hidden = false;
    });
    el('ai-f-url').addEventListener('input', updateLocalHint);
    el('ai-web-toggle').addEventListener('change', (e) => {
      const on = e.target.checked;
      S.update((cfg) => {
        cfg.webSearch = on;
      }).catch((err) => flash(err.message));
    });
    el('ai-savechats-toggle').addEventListener('change', (e) => {
      const on = e.target.checked;
      S.update((cfg) => {
        cfg.saveChats = on;
      }).catch((err) => flash(err.message));
    });
    el('ai-briefing-toggle').addEventListener('change', (e) => {
      const on = e.target.checked;
      S.update((cfg) => {
        cfg.briefing.enabled = on;
      }).catch((err) => flash(err.message));
    });
    el('ai-briefing-folder').addEventListener('change', (e) => {
      const v = U.validateAiPath(e.target.value);
      if (!v.ok) {
        flash(t(v.error));
        e.target.value = S.state.config.briefing.folder;
        return;
      }
      S.update((cfg) => {
        cfg.briefing.folder = v.path;
      }).catch((err) => flash(err.message));
    });
    el('ai-budget-save').addEventListener('click', () => {
      const n = Math.max(0, Math.floor(Number(el('ai-budget-input').value) || 0));
      S.update((cfg) => {
        cfg.budget.monthlyTokens = n;
      })
        .then(() => flash(t('ai_saved')))
        .catch((err) => flash(err.message));
    });
  }

  async function init() {
    if (!S.state.serverEnabled || !el('ai-enabled-toggle')) return;
    wire();
    S.onChange(render);
    if (window.WOAiStatus) window.WOAiStatus.onChange(renderList);
    // Check every model whenever the AI pane comes into view.
    const pane = el('ai-enabled-toggle').closest('.settings-pane');
    if (pane && typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => {
        if (!pane.hidden) checkAll();
      }).observe(pane, { attributes: true, attributeFilter: ['hidden'] });
    }
    document.addEventListener('wo-langchange', render);
    try {
      await S.load();
    } catch (e) {
      return; // AI settings unavailable (offline / disabled): nothing to show
    }
    render();
    await completeOAuthIfReturning();
  }

  window.WOAiSettings = { openAiPane, openForm };
  init();
})();
