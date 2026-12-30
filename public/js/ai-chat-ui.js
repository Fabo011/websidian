'use strict';

/*
 * The cat agent: a floating button (bottom right) and a chat panel. The button
 * exists only when AI Mode is on and a tested model is connected
 * (WOAiStore.fabVisible). Changes the agent proposes are shown inline as
 * confirm cards with a diff; nothing is written until the user applies it.
 *
 * Load after ai-agent.js. Exposes window.WOAiChat.
 */
(function () {
  const U = window.WOAiUtil;
  const S = window.WOAiStore;
  const A = window.WOAiAgent;
  if (!S || !S.state.serverEnabled) return;

  let conv = A.createConversation();
  let running = null; // AbortController of the active turn
  let fab;
  let panel;
  let log;
  let input;
  let sendBtn;
  let footNote;
  let histView;
  let loader = null;
  let connEl;
  let connBanner;
  const ST = () => window.WOAiStatus;
  let promptMenu;
  let chatNameBtn;
  const H = () => window.WOAiHistory;
  const CF = window.WOAiChatFile;

  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function catIcon(cls) {
    const c = h('span', 'ai-cat-icon ' + cls);
    c.setAttribute('aria-hidden', 'true');
    return c;
  }

  function icon(name) {
    const i = h('i', 'bi bi-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------

  function build() {
    fab = h('button', 'ai-fab');
    fab.id = 'ai-fab';
    fab.type = 'button';
    fab.hidden = true;
    fab.appendChild(catIcon('ai-fab-cat'));
    fab.addEventListener('click', () => (panel.hidden ? open() : close()));

    panel = h('aside', 'ai-panel');
    panel.id = 'ai-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'ai-panel-title');

    const head = h('header', 'ai-panel-head');
    const titleWrap = h('div', 'ai-panel-titles');
    const title = h('h3', 'ai-panel-title');
    title.id = 'ai-panel-title';
    const tImg = catIcon('ai-panel-cat');
    const tText = h('span');
    tText.dataset.i18n = 'ai_panel_title';
    title.append(tImg, tText);
    const model = h('span', 'ai-panel-model');
    model.id = 'ai-panel-model';
    chatNameBtn = h('button', 'ai-chat-name');
    chatNameBtn.type = 'button';
    chatNameBtn.dataset.i18nAttr = 'title:ai_hist_rename';
    chatNameBtn.addEventListener('click', renameCurrent);
    connEl = h('span', 'ai-conn');
    connEl.setAttribute('role', 'status');
    titleWrap.append(title, model, connEl, chatNameBtn);
    const histBtn = h('button', 'icon-btn');
    histBtn.type = 'button';
    histBtn.dataset.i18nAttr = 'title:ai_hist_open;aria-label:ai_hist_open';
    histBtn.appendChild(icon('clock-history'));
    histBtn.addEventListener('click', toggleHistory);
    const newBtn = h('button', 'icon-btn');
    newBtn.type = 'button';
    newBtn.dataset.i18nAttr = 'title:ai_new_chat;aria-label:ai_new_chat';
    newBtn.appendChild(icon('plus-square'));
    newBtn.addEventListener('click', resetChat);
    const setBtn = h('button', 'icon-btn');
    setBtn.type = 'button';
    setBtn.dataset.i18nAttr = 'title:ai_open_settings;aria-label:ai_open_settings';
    setBtn.appendChild(icon('gear'));
    setBtn.addEventListener('click', () => window.WOAiSettings && window.WOAiSettings.openAiPane());
    const closeBtn = h('button', 'icon-btn');
    closeBtn.type = 'button';
    closeBtn.dataset.i18nAttr = 'title:close;aria-label:close';
    closeBtn.appendChild(icon('x-lg'));
    closeBtn.addEventListener('click', close);
    head.append(titleWrap, histBtn, newBtn, setBtn, closeBtn);

    log = h('div', 'ai-log');
    log.setAttribute('aria-live', 'polite');
    log.addEventListener('click', onLogClick);
    histView = h('div', 'ai-history');
    histView.hidden = true;

    const foot = h('form', 'ai-compose');
    input = h('textarea', 'ai-input');
    input.rows = 2;
    input.dataset.i18nAttr = 'placeholder:ai_input_ph;aria-label:ai_input_ph';
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        submit();
      }
    });
    sendBtn = h('button', 'btn-primary ai-send');
    sendBtn.type = 'submit';
    foot.addEventListener('submit', (e) => {
      e.preventDefault();
      if (running) running.abort();
      else submit();
    });
    footNote = h('p', 'ai-foot-note');
    const promptBtn = h('button', 'icon-btn ai-prompt-btn');
    promptBtn.type = 'button';
    promptBtn.dataset.i18nAttr = 'title:ai_prompts_btn;aria-label:ai_prompts_btn';
    promptBtn.appendChild(icon('journal-text'));
    promptBtn.addEventListener('click', togglePrompts);
    promptMenu = h('div', 'ai-prompt-menu');
    promptMenu.hidden = true;
    const row = h('div', 'ai-compose-row');
    row.append(promptBtn, input, sendBtn);
    foot.append(promptMenu, row, footNote);

    connBanner = h('div', 'ai-conn-banner');
    connBanner.hidden = true;
    connBanner.setAttribute('role', 'alert');

    panel.append(head, connBanner, log, histView, foot);
    document.body.append(fab, panel);
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || document.querySelector('#modal-overlay:not([hidden])')) return;
      if (!promptMenu.hidden) closePrompts();
      else if (!histView.hidden) showLog();
      else close();
    });
    if (window.I18N) window.I18N.apply(panel);
    if (window.I18N) fab.setAttribute('aria-label', t('ai_fab_label'));
    fab.title = t('ai_fab_label');
    setRunning(false);
    renderEmpty();
  }

  function refresh() {
    const show = S.fabVisible();
    fab.hidden = !show;
    if (!show && !panel.hidden) close();
    const p = S.provider();
    document.getElementById('ai-panel-model').textContent = p ? (p.name ? p.name + ' · ' : '') + p.model : '';
    const cfg = S.state.config;
    footNote.textContent = cfg.budget.monthlyTokens
      ? t('ai_budget_used', {
          used: U.usedThisMonth(cfg, new Date()).toLocaleString(),
          limit: cfg.budget.monthlyTokens.toLocaleString(),
        })
      : t('ai_foot_hint');
    renderChatName();
    renderConn();
  }

  // ---------------------------------------------------------------------------
  // Live connection status (the model may sit on a sleeping laptop)
  // ---------------------------------------------------------------------------

  function renderConn() {
    const p = S.provider();
    const st = p && ST() ? ST().get(p.id) : { status: 'unknown' };
    const status = st.status === 'online' && st.error ? 'warn' : st.status;
    const key = {
      online: 'ai_conn_online',
      warn: 'ai_conn_model_missing',
      offline: 'ai_conn_offline',
      checking: 'ai_conn_checking',
      unknown: 'ai_conn_checking',
    }[status];
    connEl.className = 'ai-conn is-' + status;
    connEl.textContent = '';
    connEl.append(h('span', 'ai-conn-dot'), h('span', null, t(key)));
    connEl.hidden = !p;
    fab.classList.toggle('is-offline', status === 'offline');
    fab.classList.toggle('is-warn', status === 'warn');
    const label = status === 'offline' ? t('ai_fab_offline') : t('ai_fab_label');
    fab.title = label;
    fab.setAttribute('aria-label', label);

    connBanner.hidden = !(status === 'offline' || status === 'warn');
    if (connBanner.hidden) return;
    connBanner.textContent = '';
    const name = (p && (p.name || p.baseUrl)) || '';
    const text = h('div', 'ai-conn-banner-text');
    text.append(
      h('strong', null, t(status === 'offline' ? 'ai_conn_offline_title' : 'ai_conn_model_missing')),
      h('span', null, status === 'offline' ? t('ai_conn_offline_msg', { name }) : t('ai_conn_missing_msg', { name, model: p.model })),
    );
    const retry = h('button', 'btn-ghost btn-sm', t('ai_conn_retry'));
    retry.type = 'button';
    retry.addEventListener('click', () => {
      retry.disabled = true;
      ST()
        .checkActive({ force: true })
        .finally(() => {
          retry.disabled = false;
        });
    });
    connBanner.append(icon(status === 'offline' ? 'wifi-off' : 'exclamation-triangle'), text, retry);
  }

  function renderChatName() {
    chatNameBtn.hidden = !conv.file;
    chatNameBtn.textContent = '';
    if (conv.file) chatNameBtn.append(icon('pencil'), h('span', null, conv.title || ''));
  }

  function open() {
    if (ST()) ST().setPanelOpen(true);
    panel.hidden = false;
    fab.classList.add('is-open');
    document.body.classList.add('ai-panel-open');
    setTimeout(() => input.focus(), 0);
  }

  function close() {
    if (ST()) ST().setPanelOpen(false);
    panel.hidden = true;
    fab.classList.remove('is-open');
    document.body.classList.remove('ai-panel-open');
  }

  function setRunning(on) {
    sendBtn.textContent = '';
    sendBtn.appendChild(icon(on ? 'stop-fill' : 'send'));
    const key = on ? 'ai_stop' : 'ai_send';
    sendBtn.title = t(key);
    sendBtn.setAttribute('aria-label', t(key));
    sendBtn.classList.toggle('is-stop', on);
  }

  function scrollDown() {
    // The running cat always sits below the newest entry while it is shown.
    if (loader && loader.isConnected && loader !== log.lastElementChild) log.appendChild(loader);
    log.scrollTop = log.scrollHeight;
  }

  // ---------------------------------------------------------------------------
  // Running cat: shown while the model works, until its answer streams in
  // ---------------------------------------------------------------------------

  // Static markup (no user data). Legs swing, body bobs, the ground runs by.
  const RUN_CAT_SVG =
    '<svg viewBox="0 0 64 40" aria-hidden="true" focusable="false">' +
    '<line class="ai-run-ground" x1="2" y1="38" x2="62" y2="38"/>' +
    '<g class="ai-run-legs-a"><line x1="22" y1="24" x2="18" y2="34"/><line x1="41" y1="24" x2="45" y2="34"/></g>' +
    '<g class="ai-run-legs-b"><line x1="22" y1="24" x2="26" y2="34"/><line x1="41" y1="24" x2="37" y2="34"/></g>' +
    '<g class="ai-run-body">' +
    '<path class="ai-run-tail" d="M17 19 C9 18 6 11 9 5"/>' +
    '<ellipse cx="31" cy="20" rx="15" ry="7.5"/>' +
    '<circle cx="47" cy="14" r="7"/>' +
    '<path d="M41.5 10 L43 2.5 L47.5 7.5 Z M48.5 7.5 L53 2.5 L53.5 10.5 Z"/>' +
    '<circle class="ai-run-eye" cx="50" cy="13" r="1.3"/>' +
    '</g></svg>';

  function showLoader() {
    if (!loader) {
      loader = h('div', 'ai-run-cat');
      loader.setAttribute('role', 'status');
      loader.innerHTML = RUN_CAT_SVG;
      const label = h('span', 'ai-sr-only');
      loader.appendChild(label);
    }
    loader.lastChild.textContent = t('ai_working');
    log.appendChild(loader);
    scrollDown();
  }

  function hideLoader() {
    if (loader) loader.remove();
  }

  // ---------------------------------------------------------------------------
  // Transcript
  // ---------------------------------------------------------------------------

  function renderEmpty() {
    log.textContent = '';
    const empty = h('div', 'ai-empty');
    const img = catIcon('ai-empty-cat');
    empty.append(img, h('p', null, t('ai_empty_intro')));
    const chips = h('div', 'ai-chips');
    for (const key of ['ai_suggest_week', 'ai_suggest_find', 'ai_suggest_todo', 'ai_suggest_create']) {
      const c = h('button', 'ai-chip', t(key));
      c.type = 'button';
      c.addEventListener('click', () => {
        input.value = t(key);
        input.focus();
      });
      chips.appendChild(c);
    }
    empty.appendChild(chips);
    log.appendChild(empty);
  }

  function addUser(text) {
    const empty = log.querySelector('.ai-empty');
    if (empty) empty.remove();
    const b = h('div', 'ai-msg ai-msg-user');
    b.textContent = text;
    log.appendChild(b);
    scrollDown();
  }

  function addAssistant() {
    const b = h('div', 'ai-msg ai-msg-bot');
    log.appendChild(b);
    let text = '';
    let queued = false;
    return {
      el: b,
      append(delta) {
        text += delta;
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          renderMarkdown(b, text);
          scrollDown();
        });
      },
      get text() {
        return text;
      },
    };
  }

  function renderMarkdown(target, text) {
    try {
      let files;
      try {
        files = collectVaultPaths();
      } catch (e) {
        files = [];
      }
      target.innerHTML = window.WOMarkdown.render(text, { files, notePath: '' });
      target.querySelectorAll('a[href]').forEach((a) => {
        if (a.classList.contains('wo-wikilink')) return;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      });
    } catch (e) {
      target.textContent = text;
    }
  }

  function addStep(summary) {
    const s = h('div', 'ai-step is-running');
    s.append(icon('arrow-repeat'), h('span', null, summary));
    log.appendChild(s);
    scrollDown();
    return s;
  }

  function finishStep(step, res) {
    if (!step) return;
    step.classList.remove('is-running');
    step.classList.add(res.declined ? 'is-declined' : res.ok ? 'is-ok' : 'is-error');
    const i = step.querySelector('i');
    i.className = 'bi bi-' + (res.declined ? 'dash-circle' : res.ok ? 'check2' : 'exclamation-circle');
    if (res.paths && res.paths.length) {
      const link = h('a', 'ai-step-link', res.paths[0]);
      link.href = '#';
      link.dataset.target = res.paths[0];
      step.appendChild(link);
    }
  }

  function addError(key, detail) {
    const e = h('div', 'ai-msg ai-msg-error');
    e.append(icon('exclamation-triangle'), h('span', null, t(key, { origin: window.location.origin }) + (detail ? ' — ' + detail : '')));
    log.appendChild(e);
    scrollDown();
  }

  function addNotice(key) {
    log.appendChild(h('div', 'ai-notice', t(key)));
    scrollDown();
  }

  function onLogClick(e) {
    const a = e.target.closest('a.wo-wikilink, a.ai-step-link');
    if (!a) return;
    e.preventDefault();
    const target = a.dataset.target;
    if (target) {
      window.WOAiVault.openInEditor(target);
      if (window.matchMedia('(max-width: 700px)').matches) close();
    }
  }

  // ---------------------------------------------------------------------------
  // Confirm card
  // ---------------------------------------------------------------------------

  function confirmCard(action) {
    return new Promise((resolve) => {
      const card = h('div', 'ai-confirm' + (action.danger ? ' is-danger' : ''));
      const title = h('p', 'ai-confirm-title');
      title.textContent = confirmTitle(action);
      card.appendChild(title);
      if (action.diff) card.appendChild(diffView(action.diff));
      const btns = h('div', 'ai-confirm-btns');
      const apply = h('button', action.danger ? 'btn-primary btn-danger' : 'btn-primary', t(action.danger ? 'ai_confirm_delete' : 'ai_confirm_apply'));
      const skip = h('button', 'btn-ghost', t('ai_confirm_skip'));
      apply.type = skip.type = 'button';
      btns.append(apply, skip);
      let all = null;
      if (!action.danger) {
        all = h('button', 'btn-ghost', t('ai_confirm_all'));
        all.type = 'button';
        btns.appendChild(all);
      }
      card.appendChild(btns);
      hideLoader();
      log.appendChild(card);
      scrollDown();
      apply.focus();
      const done = (ok, label) => {
        btns.remove();
        card.classList.add(ok ? 'is-applied' : 'is-skipped');
        card.appendChild(h('p', 'ai-confirm-result', label));
        resolve(ok);
      };
      apply.addEventListener('click', () => done(true, t('ai_confirm_applied')));
      skip.addEventListener('click', () => done(false, t('ai_confirm_skipped')));
      if (all) {
        all.addEventListener('click', () => {
          conv.allowAll = true;
          done(true, t('ai_confirm_applied'));
        });
      }
      // Stopping the turn declines whatever is still waiting.
      if (running) running.signal.addEventListener('abort', () => card.isConnected && btns.isConnected && done(false, t('ai_confirm_skipped')));
    });
  }

  function confirmTitle(a) {
    switch (a.tool) {
      case 'create_note':
        return t('ai_confirm_create', { path: a.path });
      case 'edit_note':
        return t('ai_confirm_edit', { path: a.path });
      case 'create_folder':
        return t('ai_confirm_mkdir', { path: a.path });
      case 'rename_entry':
        return t('ai_confirm_rename', { from: a.from, to: a.to });
      case 'delete_entry':
        return t('ai_confirm_trash', { path: a.path });
      default:
        return a.tool;
    }
  }

  function diffView(diff) {
    const pre = h('pre', 'ai-diff');
    const MAX = 400;
    diff.slice(0, MAX).forEach((d) => {
      const line = h('span', 'ai-diff-' + d.type);
      line.textContent =
        d.type === 'skip'
          ? '  ⋯ ' + t('ai_diff_skip', { count: d.count })
          : (d.type === 'add' ? '+ ' : d.type === 'del' ? '- ' : '  ') + d.text;
      pre.appendChild(line);
    });
    if (diff.length > MAX) pre.appendChild(h('span', 'ai-diff-skip', '  ⋯'));
    return pre;
  }

  // ---------------------------------------------------------------------------
  // Turns
  // ---------------------------------------------------------------------------

  async function submit() {
    const text = input.value.trim();
    if (!text || running) return;
    const provider = S.provider();
    if (!U.providerReady(provider)) {
      addError('ai_err_no_model');
      return;
    }
    if (U.budgetExceeded(S.state.config, new Date())) {
      addError('ai_err_budget');
      return;
    }
    input.value = '';
    addUser(text);
    running = new AbortController();
    setRunning(true);
    showLoader();
    let bubble = null;
    let thinking = null;
    if (conv.instructions === undefined) conv.instructions = await H().instructions();
    const res = await A.run(
      conv,
      text,
      {
        provider,
        webSearch: S.state.config.webSearch && S.state.searchAvailable,
        encrypted: window.WOAiVault.encrypted(),
        instructions: conv.instructions,
        signal: running.signal,
      },
      {
        onStep() {
          bubble = null;
          thinking = null;
          showLoader();
        },
        onReasoning(delta) {
          if (!thinking) thinking = addThinking();
          thinking.append(delta);
        },
        onText(delta) {
          if (thinking) thinking.done();
          hideLoader();
          if (!bubble) bubble = addAssistant();
          bubble.append(delta);
        },
        onToolStart: (summary) => {
          if (thinking) thinking.done();
          thinking = null;
          bubble = null;
          hideLoader();
          return addStep(summary);
        },
        onToolEnd: (step, r) => {
          finishStep(step, r);
          showLoader();
        },
        onNotice: addNotice,
        confirm: confirmCard,
      },
    );
    running = null;
    setRunning(false);
    hideLoader();
    if (ST() && !res.aborted) ST().report(provider.id, res.ok, res.error);
    if (thinking) thinking.done();
    S.recordUsage(res.tokens);
    try {
      await H().save(conv, provider.model);
    } catch (e) {
      addNotice('ai_hist_save_failed');
    }
    renderChatName();
    if (!res.ok && !res.aborted) addError(res.error, res.detail);
    if (res.aborted) addNotice('ai_stopped');
    input.focus();
  }

  function resetChat() {
    if (running) running.abort();
    conv = A.createConversation();
    showLog();
    renderEmpty();
    renderChatName();
    input.focus();
  }

  // ---------------------------------------------------------------------------
  // Thinking indicator (reasoning models)
  // ---------------------------------------------------------------------------

  function addThinking() {
    // Collapsed by default: the running cat shows progress, the model's
    // reasoning stays one click away.
    const box = h('details', 'ai-thinking');
    const sum = h('summary');
    sum.append(icon('lightbulb'), h('span', null, t('ai_thought')));
    const body = h('div', 'ai-thinking-text');
    box.append(sum, body);
    log.appendChild(box);
    scrollDown();
    let text = '';
    return {
      append(d) {
        text += d;
        body.textContent = text;
        if (box.open) scrollDown();
      },
      done() {},
    };
  }

  // ---------------------------------------------------------------------------
  // Saved chats (AI/Chats in the vault)
  // ---------------------------------------------------------------------------

  function showLog() {
    histView.hidden = true;
    log.hidden = false;
  }

  async function toggleHistory() {
    if (!histView.hidden) return showLog();
    log.hidden = true;
    histView.hidden = false;
    histView.textContent = '';
    histView.appendChild(h('p', 'ai-notice', t('loading')));
    let chats = [];
    try {
      chats = await H().list();
    } catch (e) {
      chats = [];
    }
    histView.textContent = '';
    const head = h('div', 'ai-history-head');
    head.appendChild(h('h4', null, t('ai_hist_title')));
    const nb = h('button', 'btn-ghost btn-sm', t('ai_new_chat'));
    nb.type = 'button';
    nb.addEventListener('click', resetChat);
    head.appendChild(nb);
    histView.appendChild(head);
    if (!H().enabled()) histView.appendChild(h('p', 'ai-notice', t('ai_hist_off')));
    if (!chats.length) {
      histView.appendChild(h('p', 'ai-notice', t('ai_hist_empty')));
      return;
    }
    const ul = h('ul', 'ai-history-list');
    for (const c of chats) ul.appendChild(historyRow(c));
    histView.appendChild(ul);
  }

  function historyRow(c) {
    const li = h('li', 'ai-history-item' + (c.path === conv.file ? ' is-current' : ''));
    const openBtn = h('button', 'ai-history-open');
    openBtn.type = 'button';
    openBtn.append(h('span', 'ai-history-name', c.name));
    if (c.mtime) openBtn.append(h('span', 'ai-history-date', new Date(c.mtime).toLocaleString()));
    openBtn.addEventListener('click', () => openChat(c.path));
    const ren = h('button', 'icon-btn');
    ren.type = 'button';
    ren.title = t('ai_hist_rename');
    ren.setAttribute('aria-label', t('ai_hist_rename'));
    ren.appendChild(icon('pencil'));
    ren.addEventListener('click', () => renameChat(c.path, c.name));
    const del = h('button', 'icon-btn');
    del.type = 'button';
    del.title = t('ai_hist_delete');
    del.setAttribute('aria-label', t('ai_hist_delete'));
    del.appendChild(icon('trash'));
    del.addEventListener('click', () => deleteChat(c.path, c.name));
    li.append(openBtn, ren, del);
    return li;
  }

  async function openChat(path) {
    if (running) running.abort();
    let loaded = null;
    try {
      loaded = await H().load(path);
    } catch (e) {
      loaded = null;
    }
    if (!loaded) {
      flash(t('ai_hist_load_failed'));
      return;
    }
    conv = loaded;
    showLog();
    renderTranscript();
    renderChatName();
  }

  function renderTranscript() {
    log.textContent = '';
    if (!conv.messages.length) return renderEmpty();
    for (const m of conv.messages) {
      if (m.role === 'user') {
        const b = h('div', 'ai-msg ai-msg-user');
        b.textContent = m.content;
        log.appendChild(b);
      } else if (m.role === 'assistant') {
        for (const c of m.tool_calls || []) {
          let args = {};
          try {
            args = JSON.parse(c.function.arguments || '{}');
          } catch (e) {
            args = {};
          }
          const st = addStep(window.WOAiTools.describe(c.function.name, args));
          finishStep(st, { ok: true });
        }
        if (m.content && m.content.trim()) {
          const b = h('div', 'ai-msg ai-msg-bot');
          renderMarkdown(b, m.content);
          log.appendChild(b);
        }
      }
    }
    scrollDown();
  }

  async function askName(current) {
    return uiPrompt(t('ai_hist_rename'), current, {
      title: t('ai_hist_rename'),
      okText: t('rename'),
      placeholder: t('ai_hist_name_ph'),
    });
  }

  async function renameChat(path, name) {
    const next = await askName(name);
    if (!next || next === name) return;
    try {
      const to = await H().rename(path, next);
      if (conv.file === path) {
        conv.file = to;
        conv.title = CF.nameFromPath(to);
        renderChatName();
      }
      if (!histView.hidden) {
        histView.hidden = true;
        await toggleHistory();
      }
    } catch (e) {
      flash(e.message || t('ai_err_tool_failed'));
    }
  }

  function renameCurrent() {
    if (conv.file) renameChat(conv.file, conv.title);
  }

  async function deleteChat(path, name) {
    const ok = await uiConfirm(t('ai_hist_delete'), {
      message: t('ai_hist_delete_msg', { name }),
      okText: t('delete'),
      danger: true,
    });
    if (!ok) return;
    try {
      await H().remove(path);
      if (conv.file === path) {
        conv = A.createConversation();
        renderEmpty();
        renderChatName();
      }
      histView.hidden = true;
      await toggleHistory();
    } catch (e) {
      flash(e.message || t('ai_err_tool_failed'));
    }
  }

  // ---------------------------------------------------------------------------
  // Prompts (AI/Prompts in the vault)
  // ---------------------------------------------------------------------------

  function closePrompts() {
    promptMenu.hidden = true;
  }

  async function togglePrompts() {
    if (!promptMenu.hidden) return closePrompts();
    promptMenu.hidden = false;
    promptMenu.textContent = '';
    promptMenu.appendChild(h('p', 'ai-notice', t('loading')));
    let list = [];
    try {
      list = await H().prompts();
    } catch (e) {
      list = [];
    }
    promptMenu.textContent = '';
    promptMenu.appendChild(h('p', 'ai-prompt-head', t('ai_prompts_title')));
    for (const p of list) {
      const b = h('button', 'ai-prompt-item', p.name);
      b.type = 'button';
      b.addEventListener('click', () => usePrompt(p.path));
      promptMenu.appendChild(b);
    }
    if (!list.length) {
      promptMenu.appendChild(h('p', 'ai-notice', t('ai_prompts_empty')));
      const ex = h('button', 'btn-ghost btn-sm', t('ai_prompts_example'));
      ex.type = 'button';
      ex.addEventListener('click', async () => {
        try {
          await H().createExamplePrompt();
          closePrompts();
          await togglePrompts();
        } catch (e) {
          flash(e.message || t('ai_err_tool_failed'));
        }
      });
      promptMenu.appendChild(ex);
    }
    promptMenu.appendChild(h('p', 'ai-prompt-hint', t('ai_prompts_hint')));
  }

  async function usePrompt(path) {
    try {
      const text = await H().readPrompt(path);
      input.value = CF.applyPrompt(text, input.value, new Date());
      closePrompts();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    } catch (e) {
      flash(t('ai_hist_load_failed'));
    }
  }

  function init() {
    build();
    S.onChange(refresh);
    if (window.WOAiStatus) window.WOAiStatus.onChange(renderConn);
    document.addEventListener('wo-langchange', () => {
      window.I18N.apply(panel);
      fab.title = t('ai_fab_label');
      fab.setAttribute('aria-label', t('ai_fab_label'));
      setRunning(Boolean(running));
      if (log.querySelector('.ai-empty')) renderEmpty();
      refresh();
    });
    refresh();
  }

  window.WOAiChat = { open, close, reset: resetChat };
  init();
})();
