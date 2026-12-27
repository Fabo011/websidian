'use strict';

/*
 * Contacts tab: vCard address books stored as .vcf files in the vault.
 *
 * Every .vcf / .vcard file in the vault is an address book (discovered from
 * /api/files); new ones land in `contacts/`. The pure model (parse, serialize,
 * search, duplicate merge) lives in vcard.js (window.WOVCard) and is unit
 * tested; this file only owns DOM and persistence. All app services (API,
 * crypto, dialogs, i18n) are injected by app.js through `WOContacts.init`, so
 * this module never reaches into app.js globals.
 *
 *   WOContacts.init(deps)   // once, wires the toolbar and dialogs
 *   WOContacts.load(opts)   // (re)discover books and load one -> Promise<bool>
 *   WOContacts.render()     // repaint from memory (tab re-activation)
 */
(function (root) {
  const V = root.WOVCard;
  const CONTACTS_DIR = 'contacts';
  const DEFAULT_BOOK = CONTACTS_DIR + '/contacts.vcf';
  const LAST_BOOK_KEY = 'wo.contacts.book';
  const TEL_TYPES = ['cell', 'home', 'work', 'fax', 'pager', 'other'];
  const PLACE_TYPES = ['home', 'work', 'other'];

  let d = null; // injected deps
  const st = {
    books: [], // vault paths of .vcf files
    path: null, // selected book
    contacts: [],
    version: null,
    filter: '',
    editIndex: null,
    editing: null, // contact being edited (keeps fields the form does not show)
  };

  const $ = (sel) => document.querySelector(sel);
  const t = (k, vars) => d.t(k, vars);

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function icon(name) {
    const i = el('i', 'bi ' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function iconBtn(name, label, onClick, danger) {
    const b = el('button', 'icon-btn' + (danger ? ' danger' : ''));
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.appendChild(icon(name));
    b.addEventListener('click', onClick);
    return b;
  }

  function rememberBook(p) {
    try {
      localStorage.setItem(LAST_BOOK_KEY, p || '');
    } catch {
      /* storage blocked */
    }
  }

  function lastBook() {
    try {
      return localStorage.getItem(LAST_BOOK_KEY) || '';
    } catch {
      return '';
    }
  }

  /* ---------- persistence ---------- */

  async function discoverBooks() {
    const list = (await d.api('GET', '/api/files')) || [];
    st.books = V.vcardPathsFromList(list.map((e) => e && e.path));
  }

  async function readBook(path) {
    const data = await d.api('GET', '/api/file?path=' + encodeURIComponent(path));
    return {
      contacts: V.parse(await d.decryptContent(data.content || '')),
      version: data.version || null,
    };
  }

  async function writeBook(path, contacts, baseVersion) {
    const res = await d.api('PUT', '/api/file', {
      path,
      content: await d.encryptContent(V.serialize(contacts, V.DEFAULT_VERSION)),
      baseVersion: baseVersion || undefined,
    });
    return (res && res.version) || null;
  }

  async function selectBook(path) {
    const book = await readBook(path);
    st.path = path;
    st.contacts = book.contacts;
    st.version = book.version;
    rememberBook(path);
  }

  /** Create the default book on first use (when the user adds a contact). */
  async function ensureBook() {
    if (st.path) return;
    await d.api('POST', '/api/folder', { path: CONTACTS_DIR }).catch(() => {});
    const path = V.uniqueBookPath(CONTACTS_DIR, 'contacts.vcf', st.books);
    st.version = await writeBook(path, []);
    st.path = path;
    st.contacts = [];
    st.books = V.vcardPathsFromList(st.books.concat(path));
    rememberBook(path);
    d.refreshTree();
  }

  /**
   * Apply `change` to the contacts, save, and roll back if the write fails so
   * the list never shows something that was not stored. Re-throws.
   */
  async function mutate(change) {
    const snapshot = st.contacts.slice();
    change();
    try {
      st.version = await writeBook(st.path, st.contacts, st.version);
    } catch (err) {
      st.contacts = snapshot;
      render();
      throw err;
    }
  }

  async function run(fn, failKey) {
    d.showLoading(t('loading'));
    try {
      return await fn();
    } catch (err) {
      await d.uiAlert(t('open_failed_title'), {
        message: (err && err.message) || t(failKey || 'contacts_load_failed'),
      });
      return undefined;
    } finally {
      d.hideLoading();
    }
  }

  /**
   * Discover address books and load one: `opts.path` (a .vcf opened from the
   * file tree), else the last used one, else the first. Returns true on
   * success; never creates files, so an empty vault shows the empty state.
   */
  async function load(opts = {}) {
    d.showLoading(t('loading'));
    try {
      await discoverBooks();
      const want = [opts.path, st.path, lastBook()].find(
        (p) => p && st.books.includes(p),
      );
      const path = want || st.books[0] || null;
      if (path) await selectBook(path);
      else Object.assign(st, { path: null, contacts: [], version: null });
      if (!opts.keepFilter) {
        st.filter = '';
        const search = $('#contacts-search');
        if (search) search.value = '';
      }
      return true;
    } catch (err) {
      if (!opts.silent) {
        await d.uiAlert(t('open_failed_title'), {
          message: (err && err.message) || t('contacts_load_failed'),
        });
      }
      return false;
    } finally {
      d.hideLoading();
    }
  }

  /* ---------- rendering ---------- */

  function render() {
    const list = $('#contacts-list');
    if (!list) return;
    renderBookSelect();
    $('#contacts-path').textContent = st.path || '';
    $('#contacts-count').textContent = st.path
      ? t('contacts_count_n', { n: st.contacts.length })
      : '';
    const hasBook = !!st.path;
    $('#contacts-del-book').disabled = !hasBook;
    $('#contacts-export').disabled = !hasBook || !st.contacts.length;
    list.innerHTML = '';
    const empty = $('#contacts-empty');
    if (!hasBook || !st.contacts.length) {
      empty.querySelector('p').textContent = t(
        hasBook ? 'contacts_none' : 'contacts_no_books',
      );
      empty.hidden = false;
      return;
    }
    const visible = V.filterSorted(st.contacts, st.filter);
    if (!visible.length) {
      empty.querySelector('p').textContent = t('contacts_no_match');
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    for (const i of visible) list.appendChild(card(st.contacts[i], i));
  }

  function renderBookSelect() {
    const sel = $('#contacts-book');
    sel.innerHTML = '';
    if (!st.books.length) {
      const o = el('option', null, t('contacts_no_books_short'));
      o.value = '';
      sel.appendChild(o);
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    for (const p of st.books) {
      const o = el('option', null, p);
      o.value = p;
      o.selected = p === st.path;
      sel.appendChild(o);
    }
  }

  function avatar(c) {
    const a = el('div', 'contact-avatar');
    a.setAttribute('aria-hidden', 'true');
    // Inline photos only: remote PHOTO URIs are never fetched, as loading
    // them would tell a third party that the card was opened.
    const p = c.photo;
    const src =
      p && p.data && /^image\/(jpeg|png|gif|bmp|webp)$/.test(p.mime) && /^[A-Za-z0-9+/=]+$/.test(p.data)
        ? 'data:' + p.mime + ';base64,' + p.data
        : null;
    if (src) {
      const img = el('img');
      img.alt = '';
      img.src = src;
      a.appendChild(img);
    } else a.textContent = V.initials(c);
    return a;
  }

  function metaRow(dl, label, value, href) {
    dl.appendChild(el('dt', null, label));
    const dd = el('dd');
    if (href) {
      const a = el('a', null, value);
      a.href = href;
      if (/^https?:/i.test(href)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      dd.appendChild(a);
    } else dd.textContent = value;
    dl.appendChild(dd);
  }

  function card(c, index) {
    const box = el('div', 'weblink-card contact-card');
    box.appendChild(avatar(c));
    const main = el('div', 'weblink-main');
    main.appendChild(el('div', 'weblink-name', V.displayName(c)));
    const sub = [c.title, c.org, c.department].filter(Boolean).join(' · ');
    if (sub) main.appendChild(el('div', 'weblink-url', sub));
    const dl = el('dl', 'weblink-meta');
    for (const tel of c.tels) {
      const clean = tel.value.replace(/[^\d+*#,;]/g, '');
      metaRow(dl, t('contacts_type_' + tel.type), tel.value, clean ? 'tel:' + clean : null);
    }
    for (const em of c.emails) {
      metaRow(dl, t('contacts_field_email') + ' (' + t('contacts_type_' + em.type) + ')', em.value, 'mailto:' + em.value);
    }
    for (const a of c.adrs) {
      const line = [a.street, [a.postal, a.city].filter(Boolean).join(' '), a.region, a.country]
        .filter(Boolean)
        .join(', ');
      if (line) metaRow(dl, t('contacts_field_address'), line);
    }
    for (const u of c.urls) {
      const safe = d.sanitizeUrl(u);
      metaRow(dl, t('contacts_field_url'), u, safe || null);
    }
    if (c.bday) metaRow(dl, t('contacts_field_bday'), V.bdayToIso(c.bday) || c.bday);
    if (dl.children.length) main.appendChild(dl);
    if (c.note) main.appendChild(el('p', 'weblink-notes', c.note));
    for (const cat of c.categories) main.appendChild(el('span', 'weblink-tag', cat));
    box.appendChild(main);
    const actions = el('div', 'weblink-actions');
    actions.appendChild(iconBtn('bi-download', t('contacts_export_one'), () => exportContacts([c], V.displayName(c))));
    actions.appendChild(iconBtn('bi-pencil', t('contacts_edit'), () => openModal(index)));
    actions.appendChild(iconBtn('bi-trash', t('contacts_delete'), () => deleteContact(index), true));
    box.appendChild(actions);
    return box;
  }

  /* ---------- edit dialog ---------- */

  function typeSelect(types, value) {
    const s = el('select', 'modal-input contact-type');
    s.setAttribute('aria-label', t('contacts_field_type'));
    for (const ty of types) {
      const o = el('option', null, t('contacts_type_' + ty));
      o.value = ty;
      o.selected = ty === value;
      s.appendChild(o);
    }
    return s;
  }

  function addRow(listSel, types, entry, inputType) {
    const row = el('div', 'contact-row');
    row.appendChild(typeSelect(types, (entry && entry.type) || types[0]));
    const input = el('input', 'modal-input contact-value');
    input.type = inputType;
    input.autocomplete = 'off';
    input.value = (entry && entry.value) || '';
    input.setAttribute('aria-label', t(inputType === 'tel' ? 'contacts_field_phone' : 'contacts_field_email'));
    row.appendChild(input);
    // Keep fields the form does not show (PREF, Apple item groups).
    row._entry = entry || null;
    row.appendChild(iconBtn('bi-x-lg', t('contacts_remove_row'), () => row.remove(), true));
    $(listSel).appendChild(row);
    return input;
  }

  function readRows(listSel) {
    return Array.from($(listSel).querySelectorAll('.contact-row'))
      .map((row) => {
        const value = row.querySelector('.contact-value').value.trim();
        const type = row.querySelector('.contact-type').value;
        return value ? Object.assign({}, row._entry || {}, { type, value }) : null;
      })
      .filter(Boolean);
  }

  const FIELDS = {
    '#contact-given': (c) => c.n.given,
    '#contact-family': (c) => c.n.family,
    '#contact-fn': (c) => c.fn,
    '#contact-nickname': (c) => c.nickname,
    '#contact-org': (c) => c.org,
    '#contact-title': (c) => c.title,
    '#contact-url': (c) => c.urls[0] || '',
    '#contact-note': (c) => c.note,
  };

  function openModal(index) {
    st.editIndex = typeof index === 'number' ? index : null;
    const c =
      st.editIndex !== null
        ? JSON.parse(JSON.stringify(st.contacts[st.editIndex]))
        : V.emptyContact();
    st.editing = c;
    $('#contact-modal-title').querySelector('span').textContent = t(
      st.editIndex !== null ? 'contacts_edit' : 'contacts_add',
    );
    for (const [sel, get] of Object.entries(FIELDS)) $(sel).value = get(c) || '';
    const a = c.adrs[0] || {};
    $('#contact-street').value = a.street || '';
    $('#contact-postal').value = a.postal || '';
    $('#contact-city').value = a.city || '';
    $('#contact-region').value = a.region || '';
    $('#contact-country').value = a.country || '';
    $('#contact-bday').value = V.bdayToIso(c.bday);
    $('#contact-tels').innerHTML = '';
    $('#contact-emails').innerHTML = '';
    (c.tels.length ? c.tels : [null]).forEach((x) => addRow('#contact-tels', TEL_TYPES, x, 'tel'));
    (c.emails.length ? c.emails : [null]).forEach((x) => addRow('#contact-emails', PLACE_TYPES, x, 'email'));
    $('#contact-error').hidden = true;
    $('#contact-overlay').hidden = false;
    setTimeout(() => $('#contact-given').focus(), 0);
  }

  function closeModal() {
    $('#contact-overlay').hidden = true;
    st.editIndex = null;
    st.editing = null;
  }

  function contactFromForm() {
    const c = st.editing;
    const val = (sel) => $(sel).value.trim();
    c.n = Object.assign({}, c.n, { given: val('#contact-given'), family: val('#contact-family') });
    c.fn = val('#contact-fn');
    c.nickname = val('#contact-nickname');
    c.org = val('#contact-org');
    c.title = val('#contact-title');
    c.note = $('#contact-note').value.replace(/\s+$/, '');
    const url = val('#contact-url');
    c.urls = url ? [url].concat(c.urls.slice(1)) : c.urls.slice(1);
    const bday = val('#contact-bday');
    // A year-less BDAY (--0115) has no date-input form; keep it unless edited.
    if (bday || V.bdayToIso(c.bday)) c.bday = bday;
    c.tels = readRows('#contact-tels');
    c.emails = readRows('#contact-emails');
    const adr = Object.assign(
      { type: 'home', pobox: '', ext: '' },
      c.adrs[0] || {},
      {
        street: val('#contact-street'),
        postal: val('#contact-postal'),
        city: val('#contact-city'),
        region: val('#contact-region'),
        country: val('#contact-country'),
      },
    );
    const hasAdr = ['pobox', 'ext', 'street', 'postal', 'city', 'region', 'country'].some((k) => adr[k]);
    c.adrs = (hasAdr ? [adr] : []).concat(c.adrs.slice(1));
    if (!c.fn) c.fn = V.displayName(Object.assign({}, c, { fn: '' }));
    if (!c.uid) c.uid = V.newUid();
    return c;
  }

  async function submit(e) {
    e.preventDefault();
    const c = contactFromForm();
    const errEl = $('#contact-error');
    const errKey = V.validate(c);
    if (errKey) {
      errEl.textContent = t(errKey);
      errEl.hidden = false;
      return;
    }
    const editIndex = st.editIndex;
    d.showLoading(t('loading'));
    try {
      await ensureBook();
      await mutate(() => {
        if (editIndex !== null) st.contacts[editIndex] = c;
        else st.contacts.push(c);
      });
      closeModal();
      render();
      d.flash(t('contacts_saved'));
    } catch (err) {
      // Inline: the dialog is still open on top of any toast.
      errEl.textContent = (err && err.message) || t('contacts_save_failed');
      errEl.hidden = false;
    } finally {
      d.hideLoading();
    }
  }

  async function deleteContact(index) {
    const ok = await d.uiConfirm(t('contacts_delete'), {
      message: t('contacts_delete_msg', { name: V.displayName(st.contacts[index]) }),
      okText: t('delete'),
      danger: true,
    });
    if (!ok) return;
    const done = await run(async () => {
      await mutate(() => st.contacts.splice(index, 1));
      return true;
    }, 'contacts_save_failed');
    render();
    if (done) d.flash(t('contacts_deleted'));
  }

  /* ---------- address books ---------- */

  async function newBook() {
    const name = await d.uiPrompt(t('contacts_new_book'), '', {
      title: t('contacts_new_book'),
      message: t('contacts_new_book_msg'),
      placeholder: t('contacts_new_book_ph'),
      okText: t('contacts_create'),
    });
    if (name == null) return;
    const file = V.bookFilename(name);
    if (!file) {
      await d.uiAlert(t('contacts_new_book'), { message: t('contacts_err_book_name') });
      return;
    }
    const path = CONTACTS_DIR + '/' + file;
    if (st.books.some((p) => p.toLowerCase() === path.toLowerCase())) {
      await d.uiAlert(t('contacts_new_book'), { message: t('contacts_err_book_exists') });
      return;
    }
    await createBook(path, []);
  }

  async function createBook(path, contacts) {
    const ok = await run(async () => {
      await d.api('POST', '/api/folder', { path: CONTACTS_DIR }).catch(() => {});
      st.version = await writeBook(path, contacts);
      st.path = path;
      st.contacts = contacts;
      st.books = V.vcardPathsFromList(st.books.concat(path));
      rememberBook(path);
      return true;
    }, 'contacts_save_failed');
    d.refreshTree();
    render();
    if (ok) d.flash(t('contacts_book_created'));
    return !!ok;
  }

  async function deleteBook() {
    if (!st.path) return;
    const ok = await d.uiConfirm(t('contacts_del_book'), {
      message: t('contacts_del_book_msg', { book: st.path, n: st.contacts.length }),
      okText: t('delete'),
      danger: true,
    });
    if (!ok) return;
    const path = st.path;
    const done = await run(async () => {
      await d.api('DELETE', '/api/entry?path=' + encodeURIComponent(path));
      st.books = st.books.filter((p) => p !== path);
      st.path = null;
      if (st.books[0]) await selectBook(st.books[0]);
      else Object.assign(st, { contacts: [], version: null });
      return true;
    }, 'contacts_save_failed');
    d.refreshTree();
    render();
    if (done) d.flash(t('contacts_book_deleted'));
  }

  async function switchBook(path) {
    if (!path || path === st.path) return;
    await run(() => selectBook(path));
    render();
  }

  /* ---------- import / export ---------- */

  /**
   * Ask once how to treat contacts that already exist. Resolves to 'skip',
   * 'overwrite' or null (cancel the whole import).
   */
  async function askDuplicates(dups, incoming, total) {
    const names = dups.slice(0, 8).map((x) => '• ' + V.displayName(incoming[x.incomingIndex]));
    if (dups.length > 8) names.push(t('contacts_dup_more', { n: dups.length - 8 }));
    const choice = await d.uiChoice(t('contacts_dup_title'), {
      message: t('contacts_dup_msg', { n: dups.length, total }) + '\n\n' + names.join('\n'),
      okText: t('contacts_dup_overwrite_all'),
      extraText: t('contacts_dup_skip_all'),
      cancelText: t('cancel'),
    });
    return choice === 'ok' ? 'overwrite' : choice === 'extra' ? 'skip' : null;
  }

  async function importFiles(files) {
    const incoming = [];
    for (const f of files) {
      try {
        incoming.push(...V.parse(await f.text()));
      } catch {
        /* unreadable file: counted as nothing imported */
      }
    }
    if (!incoming.length) {
      await d.uiAlert(t('import_failed_title'), { message: t('contacts_import_failed') });
      return;
    }
    const intoNew = t('contacts_import_new_book');
    const options = st.path
      ? [t('contacts_import_into', { book: st.path }), intoNew]
      : [intoNew];
    const target = options.length > 1
      ? await d.pickFromList(t('contacts_import_pick', { n: incoming.length }), options)
      : intoNew;
    if (target == null) return;
    if (target === intoNew) {
      const file = V.bookFilename(files[0].name) || 'contacts.vcf';
      const path = V.uniqueBookPath(CONTACTS_DIR, file, st.books);
      // A fresh book keeps every card, even two people with the same name.
      const contacts = incoming.map((c) => (c.uid ? c : Object.assign({}, c, { uid: V.newUid() })));
      if (await createBook(path, contacts)) {
        d.flash(t('contacts_imported', { added: contacts.length, overwritten: 0, skipped: 0 }));
      }
      return;
    }
    const dups = V.findDuplicates(st.contacts, incoming);
    let mode = 'skip';
    if (dups.length) {
      mode = await askDuplicates(dups, incoming, incoming.length);
      if (!mode) return;
    }
    const res = V.merge(st.contacts, incoming, mode);
    const ok = await run(async () => {
      await mutate(() => (st.contacts = res.contacts));
      return true;
    }, 'contacts_import_failed');
    render();
    if (ok) d.flash(t('contacts_imported', res));
  }

  async function exportContacts(contacts, name) {
    if (!contacts.length) return;
    const v3 = t('contacts_export_v3');
    const v21 = t('contacts_export_v21');
    const pick = await d.pickFromList(t('contacts_export_pick'), [v3, v21]);
    if (pick == null) return;
    const version = pick === v21 ? '2.1' : '3.0';
    const text = V.serialize(contacts, version);
    const file = V.bookFilename(name) || 'contacts.vcf';
    d.triggerDownload(new Blob([text], { type: 'text/vcard;charset=utf-8' }), file);
    d.flash(t('contacts_exported'));
  }

  function exportBook() {
    if (!st.path || !st.contacts.length) return;
    const base = st.path.split('/').pop();
    return exportContacts(st.contacts, base);
  }

  /* ---------- wiring ---------- */

  function init(deps) {
    d = deps;
    $('#contacts-add').addEventListener('click', () => openModal(null));
    $('#contacts-new-book').addEventListener('click', newBook);
    $('#contacts-del-book').addEventListener('click', deleteBook);
    $('#contacts-export').addEventListener('click', exportBook);
    $('#contacts-book').addEventListener('change', (e) => switchBook(e.target.value));
    const input = $('#contacts-import-input');
    $('#contacts-import').addEventListener('click', () => input.click());
    input.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length) await importFiles(files);
    });
    let timer = null;
    $('#contacts-search').addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        st.filter = e.target.value;
        render();
      }, 120);
    });
    $('#contact-form').addEventListener('submit', submit);
    $('#contact-cancel').addEventListener('click', closeModal);
    $('#contact-modal-close').addEventListener('click', closeModal);
    $('#contact-add-tel').addEventListener('click', () =>
      addRow('#contact-tels', TEL_TYPES, null, 'tel').focus(),
    );
    $('#contact-add-email').addEventListener('click', () =>
      addRow('#contact-emails', PLACE_TYPES, null, 'email').focus(),
    );
    $('#contact-overlay').addEventListener('click', (e) => {
      if (e.target === $('#contact-overlay')) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#contact-overlay').hidden) closeModal();
    });
  }

  root.WOContacts = {
    init,
    load,
    render,
    /** The book currently shown (so app.js can refresh after outside edits). */
    currentPath: () => st.path,
  };
})(typeof self !== 'undefined' ? self : this);
