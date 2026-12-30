'use strict';

/*
 * AI Mode settings store. The provider list (endpoint, model, API key),
 * briefing and budget settings are sealed with the vault key in this browser
 * before they are sent, so the server keeps an opaque blob it cannot read —
 * the same zero-knowledge rule as the vault itself. The blob is always
 * encrypted, even when the user stores their notes in plaintext.
 *
 * Exposes window.WOAiStore. Load after wo-ai-util.js, before the AI UI files.
 */
(function () {
  const U = window.WOAiUtil;
  const listeners = new Set();
  const state = {
    serverEnabled: window.__WO_AI_ENABLED__ === true,
    loaded: false,
    userEnabled: false,
    config: U.defaultConfig(),
    relayAvailable: false,
    searchAvailable: false,
    serverModel: null,
    lastBriefingDay: null,
    locked: false,
  };
  let usageTimer = null;

  function emit() {
    for (const fn of listeners) {
      try {
        fn(state);
      } catch (e) {
        /* a broken listener must not break the others */
      }
    }
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  /** The vault key without prompting (app.js owns the unlock prompt). */
  async function waitForVaultKey(timeoutMs) {
    const end = Date.now() + (timeoutMs || 120000);
    while (Date.now() < end) {
      if (typeof vaultKey !== 'undefined' && vaultKey) return vaultKey;
      const key = await window.WOCrypto.getVaultKey();
      if (key) return key;
      await new Promise((r) => setTimeout(r, 1000));
    }
    return null;
  }

  async function load() {
    if (!state.serverEnabled) return state;
    const data = await api('GET', '/api/ai/settings');
    state.userEnabled = Boolean(data.enabled);
    state.relayAvailable = Boolean(data.relayAvailable);
    state.searchAvailable = Boolean(data.searchAvailable);
    state.serverModel = data.serverModel || null;
    state.lastBriefingDay = data.lastBriefingDay || null;
    state.config = U.defaultConfig();
    state.locked = false;
    if (data.config) {
      const key = await waitForVaultKey();
      if (!key) {
        state.locked = true;
      } else {
        try {
          const json = await window.WOCrypto.decryptB64ToText(key, data.config);
          state.config = U.normalizeConfig(JSON.parse(json));
        } catch (e) {
          // Unreadable blob (e.g. written under another vault key): start over
          // rather than locking the user out of AI Mode.
          state.config = U.defaultConfig();
        }
      }
    }
    state.loaded = true;
    emit();
    return state;
  }

  async function sealConfig(config) {
    const key = await ensureVaultKey();
    return window.WOCrypto.encryptTextToB64(key, JSON.stringify(config));
  }

  /** Replace the whole config and persist it (encrypted). */
  async function saveConfig(config) {
    const next = U.normalizeConfig(config);
    await api('PUT', '/api/ai/settings', { config: await sealConfig(next) });
    state.config = next;
    emit();
    return next;
  }

  async function update(mutator) {
    const draft = JSON.parse(JSON.stringify(state.config));
    const result = mutator(draft) || draft;
    return saveConfig(result);
  }

  async function setEnabled(on) {
    await api('PUT', '/api/ai/settings', { enabled: Boolean(on) });
    state.userEnabled = Boolean(on);
    emit();
  }

  /** Count tokens towards the monthly soft budget (persisted lazily). */
  function recordUsage(tokens) {
    if (!tokens) return;
    state.config = U.addUsage(state.config, tokens, new Date());
    emit();
    clearTimeout(usageTimer);
    usageTimer = setTimeout(() => {
      saveConfig(state.config).catch(() => {});
    }, 3000);
  }

  function provider() {
    return U.activeProvider(state.config);
  }

  function fabVisible() {
    return state.loaded && U.isFabVisible(state);
  }

  window.WOAiStore = {
    state,
    onChange,
    load,
    saveConfig,
    update,
    setEnabled,
    recordUsage,
    provider,
    fabVisible,
  };
})();
