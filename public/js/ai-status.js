'use strict';

/*
 * Live connection status of the AI models.
 *
 * A model may run on another machine (e.g. LM Studio on a laptop that goes to
 * sleep), so "configured and tested once" says nothing about "reachable now".
 * This module probes the active model with a cheap GET /models, keeps the
 * result per provider, and lets the chat panel and the settings pane show it.
 *
 * When it probes:
 *   - when the chat panel or the AI settings pane opens (force),
 *   - every 20 s while the panel is open, every 60 s otherwise (tab visible),
 *     every 8 s while the panel is open and the model is unreachable,
 *   - when the tab becomes visible again or the device comes back online,
 *   - after every chat turn (report()).
 *
 * Load after ai-providers.js and ai-store.js. Exposes window.WOAiStatus.
 */
(function () {
  const S = window.WOAiStore;
  const P = () => window.WOAiProviders;
  const PROBE_TIMEOUT_MS = 5000;
  const MIN_GAP_MS = 4000;

  /** provider id → {status, at, error, detail, count} */
  const byId = new Map();
  const listeners = new Set();
  const inflight = new Map();
  let panelOpen = false;
  let timer = null;

  function emit() {
    for (const fn of listeners) {
      try {
        fn();
      } catch (e) {
        /* ignore */
      }
    }
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  /** 'unknown' | 'checking' | 'online' | 'offline' */
  function get(providerId) {
    return byId.get(providerId) || { status: 'unknown' };
  }

  function set(id, next) {
    byId.set(id, Object.assign({}, get(id), next));
    emit();
  }

  function timeoutSignal(ms) {
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  }

  /** Probe one provider. Resolves with its new status object. */
  async function check(provider, opts) {
    if (!provider || !provider.id) return { status: 'unknown' };
    const cur = get(provider.id);
    if (inflight.has(provider.id)) return inflight.get(provider.id);
    if (!(opts && opts.force) && cur.at && Date.now() - cur.at < MIN_GAP_MS) return cur;
    // Keep showing the last known state while re-checking, so the badge
    // doesn't flicker every few seconds; only a first check says "checking".
    if (cur.status === 'unknown') set(provider.id, { status: 'checking' });
    const run = (async () => {
      try {
        const models = await P().listModels(provider, timeoutSignal(PROBE_TIMEOUT_MS));
        const hasModel = !provider.model || provider.type === 'openrouter' || models.includes(provider.model);
        set(provider.id, {
          status: 'online',
          at: Date.now(),
          error: hasModel ? null : 'ai_conn_model_missing',
          count: models.length,
        });
      } catch (e) {
        const timedOut = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
        set(provider.id, {
          status: 'offline',
          at: Date.now(),
          error: timedOut ? 'ai_err_network' : (e && e.code) || 'ai_err_network',
          detail: (e && e.detail) || '',
        });
      } finally {
        inflight.delete(provider.id);
      }
      return get(provider.id);
    })();
    inflight.set(provider.id, run);
    return run;
  }

  function checkActive(opts) {
    const p = S.provider();
    return p ? check(p, opts) : Promise.resolve({ status: 'unknown' });
  }

  /** Feed the outcome of a real request into the status. */
  function report(providerId, ok, errorCode) {
    if (!providerId) return;
    if (ok) {
      set(providerId, { status: 'online', at: Date.now(), error: null });
    } else if (errorCode === 'ai_err_cors' || errorCode === 'ai_err_network') {
      set(providerId, { status: 'offline', at: Date.now(), error: errorCode });
    }
  }

  function interval() {
    if (!panelOpen) return 60000;
    const p = S.provider();
    return p && get(p.id).status === 'offline' ? 8000 : 20000;
  }

  function schedule() {
    clearTimeout(timer);
    if (!S.fabVisible || !S.fabVisible()) return;
    timer = setTimeout(async () => {
      if (document.visibilityState !== 'hidden') await checkActive();
      schedule();
    }, interval());
  }

  function setPanelOpen(open) {
    panelOpen = Boolean(open);
    if (panelOpen) checkActive({ force: true });
    schedule();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.fabVisible && S.fabVisible()) {
      checkActive({ force: true });
      schedule();
    }
  });
  window.addEventListener('online', () => checkActive({ force: true }));
  window.addEventListener('offline', () => {
    const p = S.provider();
    if (p) set(p.id, { status: 'offline', at: Date.now(), error: 'ai_err_network' });
  });
  S.onChange(() => {
    // First sight of a (new) active model: check it right away.
    const p = S.provider();
    if (p && S.fabVisible && S.fabVisible() && get(p.id).status === 'unknown') checkActive();
    schedule();
  });

  window.WOAiStatus = { get, check, checkActive, report, onChange, setPanelOpen };
})();
