'use strict';

/*
 * Pure UI-state rules for the browser app: how the edit and reading views hand
 * the reading position to each other, how open tabs reorder, which blocking
 * dialog may be on screen, how an EPUB reading position is restored, and
 * whether files are synced encrypted.
 *
 * Nothing here touches the DOM, network, or app globals — callers pass plain
 * metrics objects in — so `test-frontend/ui-state.spec.js` exercises exactly
 * the code that ships to the browser. app.js only reads geometry, moves nodes
 * and toggles `hidden` based on the answers. Kept separate from wo-util.js so
 * both stay well under the 1000-line limit (see AGENTS.md).
 *
 * Dual-mode: attaches to `window.WOUiState` in the browser and to
 * `module.exports` under Node/Jest. Load this BEFORE app.js (see views/app.ejs).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.WOUiState = api;
})(typeof self !== 'undefined' ? self : this, function () {
  /* ---------------------------------------------------------------------
   * Edit <-> reading view scroll sync
   *
   * The editor (a <textarea>) and the reading view (rendered HTML) are two
   * separate scroll containers with different heights, and the rendered output
   * carries no line markers, so there is no exact line-to-element mapping to
   * anchor on. We therefore carry the *relative* position across: the fraction
   * of the scrollable range the user is at. Switching modes in the middle of a
   * note then lands in the middle of the note instead of back at the top.
   *
   * Both helpers take a plain metrics object so they are testable without a
   * DOM: { scrollTop, scrollHeight, clientHeight }.
   * ------------------------------------------------------------------------ */

  /**
   * Fraction (0..1) of the scrollable range a pane is scrolled to. Panes that
   * cannot scroll (content fits, or not laid out yet) report 0.
   * @param {{scrollTop: number, scrollHeight: number, clientHeight: number}} m
   * @returns {number}
   */
  function scrollFraction(m) {
    if (!m) return 0;
    const range = Number(m.scrollHeight || 0) - Number(m.clientHeight || 0);
    if (!(range > 0)) return 0;
    const top = Number(m.scrollTop || 0);
    if (!Number.isFinite(top)) return 0;
    return Math.min(1, Math.max(0, top / range));
  }

  /**
   * The scrollTop that puts a pane at `fraction` of its scrollable range.
   * Inverse of {@link scrollFraction}; clamped to the pane's real range so a
   * stale fraction can never scroll past the end.
   * @param {{scrollHeight: number, clientHeight: number}} m
   * @param {number} fraction 0..1
   * @returns {number}
   */
  function scrollTopForFraction(m, fraction) {
    if (!m) return 0;
    const range = Number(m.scrollHeight || 0) - Number(m.clientHeight || 0);
    if (!(range > 0)) return 0;
    const f = Number(fraction);
    if (!Number.isFinite(f)) return 0;
    return Math.round(Math.min(1, Math.max(0, f)) * range);
  }

  /* ---------------------------------------------------------------------
   * EPUB reading-position restore
   *
   * The reader is mounted into a tab pane that is often still hidden
   * (display:none, zero size). epub.js cannot paginate a zero-size container,
   * so `display(savedCfi)` silently lands on the *section* start and reports
   * that chapter-start CFI through `relocated`. Treating that report as the
   * current position overwrote the saved page, and the later `resize()` then
   * re-displayed the chapter start — reopening a book at the top of the last
   * chapter instead of the last page read.
   *
   * So while a restore is in flight every `relocated` is read-only: it is
   * accepted (and the restore considered finished) only when it reports the
   * exact CFI we asked for. A real page turn by the user finishes the restore
   * too, so tracking resumes even if the restore never reported a match.
   * ------------------------------------------------------------------------ */

  /**
   * Fold a `relocated` report into the reader's restore state.
   * @param {{cfi: ?string, pending: boolean}} state current target, and whether
   *        a restore is still in flight
   * @param {?string} cfi the CFI epub.js just reported
   * @param {{laidOut?: boolean, matches?: (a: string, b: string) => boolean}}
   *        [opts] `laidOut` false means the reader currently has no dimensions;
   *        `matches` compares two CFIs (epub.js's own comparator understands
   *        equivalent spellings, where `===` does not)
   * @returns {{cfi: ?string, pending: boolean, save: boolean}} next state, and
   *          whether this position should be persisted
   */
  function epubRelocation(state, cfi, opts) {
    const cur = state || { cfi: null, pending: false };
    const o = opts || {};
    const unchanged = { cfi: cur.cfi, pending: cur.pending, save: false };
    if (!cfi) return unchanged;
    // A reader with no width cannot paginate, so it reports the start of the
    // section rather than the page the reader is actually on. Taking that at
    // face value is what reopened a book at the top of the last chapter — and
    // it was persisted, so the wrong page followed the user to every device.
    if (o.laidOut === false) return unchanged;
    if (cur.pending) {
      // The restore is done once the reader reports the page we asked for.
      const same = o.matches ? o.matches(cfi, cur.cfi) : cfi === cur.cfi;
      return { cfi: cur.cfi, pending: !same, save: false };
    }
    return { cfi, pending: false, save: true };
  }

  /* ---------------------------------------------------------------------
   * Tab reordering
   * ------------------------------------------------------------------------ */

  /**
   * Move the item at `from` to index `to`, returning the same array mutated in
   * place (so callers keep their reference). Out-of-range indices and no-op
   * moves leave the list untouched.
   * @template T
   * @param {T[]} list
   * @param {number} from
   * @param {number} to
   * @returns {T[]} the same array
   */
  function moveItem(list, from, to) {
    if (!Array.isArray(list)) return list;
    const f = Number(from);
    const t = Number(to);
    if (!Number.isInteger(f) || f < 0 || f >= list.length) return list;
    if (!Number.isInteger(t) || t < 0 || t >= list.length) return list;
    if (f === t) return list;
    const [item] = list.splice(f, 1);
    list.splice(t, 0, item);
    return list;
  }

  /**
   * Index a dragged tab should land on, given the horizontal midpoints of every
   * tab currently in the bar and the pointer's x position. Dropping on the
   * right half of a tab inserts after it, the left half before it — the usual
   * browser tab-strip feel.
   * @param {number[]} midpoints x midpoint of each tab, in bar order
   * @param {number} x pointer x
   * @param {number} from index of the tab being dragged
   * @returns {number} destination index within the same list length
   */
  function tabDropIndex(midpoints, x, from) {
    if (!Array.isArray(midpoints) || !midpoints.length) return 0;
    let target = midpoints.length - 1;
    for (let i = 0; i < midpoints.length; i++) {
      if (x < midpoints[i]) {
        target = i;
        break;
      }
    }
    if (!Number.isInteger(from)) return target;
    return Math.min(midpoints.length - 1, Math.max(0, target));
  }

  /* ---------------------------------------------------------------------
   * Blocking-dialog policy
   *
   * Several full-screen overlays can be "open" at once: the bring-your-own
   * storage nudge is rendered as soon as the account has no provider, while a
   * re-login / unlock prompt can appear at any moment (the vault key lives only
   * in the tab and is gone after a reload). Both are modal, so showing them
   * together left the authentication and storage setup flow unusable. Only one
   * blocking dialog may be visible: the storage nudge yields to anything the
   * user has to answer first, and comes back once that is done.
   * ------------------------------------------------------------------------ */

  /**
   * Whether the storage-setup nudge may be visible right now.
   * @param {{pending?: boolean, modalOpen?: boolean, dashboardOpen?: boolean,
   *          dismissed?: boolean}} state
   * @returns {boolean}
   */
  function storageSetupVisible(state) {
    const s = state || {};
    if (!s.pending) return false; // storage already connected
    if (s.dismissed) return false; // user went into the setup flow
    if (s.modalOpen) return false; // unlock / re-login / confirm has priority
    if (s.dashboardOpen) return false; // the setup UI itself is open
    return true;
  }

  /* ---------------------------------------------------------------------
   * Sync encryption mode
   *
   * Contents are end-to-end encrypted by default. Users who want their files
   * readable by their own storage provider's tools (or who sync a vault they
   * also open with other editors) can turn that off per vault. Reads stay
   * tolerant either way (decryptB64ToTextMaybe / decryptBytesMaybe pass
   * plaintext through), so flipping the switch never breaks existing files —
   * it only changes how *new* writes are stored.
   * ------------------------------------------------------------------------ */

  /**
   * Resolve the stored preference into the effective mode. Anything other than
   * an explicit `false` means encrypted, so a missing or corrupt setting fails
   * closed (encrypted).
   * @param {unknown} pref
   * @returns {boolean} true when new writes must be encrypted
   */
  function syncEncryptionEnabled(pref) {
    return pref !== false;
  }

  /* ---------------------------------------------------------------------
   * Vault encryption conversion
   *
   * The encryption switch applies to the WHOLE vault, not just new writes:
   * turning it off rewrites every already-stored file as plaintext, turning it
   * on re-encrypts every plaintext file. Reads tolerate both forms, so a run
   * that is cancelled or interrupted leaves a working, mixed vault that simply
   * finishes when the conversion is run again.
   *
   * Two files are deliberately never converted:
   *   - the vault's own settings file: app metadata (the encryption preference
   *     itself, UI prefs, reading positions), not user content;
   *   - chat logs and chat images: a conversation holds the *other* person's
   *     end-to-end encrypted messages. They agreed to encrypted chat, not to
   *     their messages being written out in the clear to someone else's storage
   *     provider, so chat stays sealed with the vault key in both directions.
   * ------------------------------------------------------------------------ */

  /**
   * Whether a vault path takes part in an encryption conversion.
   * @param {string} path vault-relative path
   * @param {{settingsPath: string, chatDir: string}} opts reserved locations
   * @returns {boolean}
   */
  function isConvertiblePath(path, opts) {
    const p = String(path || '');
    if (!p) return false;
    const o = opts || {};
    if (o.settingsPath && p === o.settingsPath) return false;
    if (o.chatDir && (p === o.chatDir || p.startsWith(o.chatDir + '/'))) {
      return false;
    }
    return true;
  }

  /**
   * What to do with one file, given how it is stored now and the mode we want.
   * Files already in the target form are skipped, which is what makes a
   * conversion idempotent and resumable.
   * @param {boolean} isEncrypted whether the stored bytes are ciphertext
   * @param {boolean} wantEncrypted the mode being switched to
   * @returns {'encrypt'|'decrypt'|'skip'}
   */
  function conversionAction(isEncrypted, wantEncrypted) {
    if (!!isEncrypted === !!wantEncrypted) return 'skip';
    return wantEncrypted ? 'encrypt' : 'decrypt';
  }

  /* ---------------------------------------------------------------------
   * Themes
   *
   * Three choices live side by side: light, dark, and the maine coon "cat"
   * theme. The set is validated in one place because a theme name reaches the
   * app from three directions — this device's localStorage, the vault settings
   * synced from another device, and the button that was clicked — and an
   * unknown value must never be written onto <html data-theme>, which would
   * leave the page with no palette at all.
   * ------------------------------------------------------------------------ */

  const THEMES = ['light', 'dark', 'cat'];

  /**
   * Coerce any stored/received value to a usable theme name.
   * @param {unknown} theme
   * @param {string} [fallback='dark']
   * @returns {string} one of THEMES
   */
  function normalizeTheme(theme, fallback) {
    if (THEMES.indexOf(theme) >= 0) return theme;
    return THEMES.indexOf(fallback) >= 0 ? fallback : 'dark';
  }

  /** Whether a value names a theme this build ships. */
  function isTheme(theme) {
    return THEMES.indexOf(theme) >= 0;
  }

  return {
    THEMES,
    normalizeTheme,
    isTheme,
    scrollFraction,
    scrollTopForFraction,
    epubRelocation,
    moveItem,
    tabDropIndex,
    storageSetupVisible,
    syncEncryptionEnabled,
    isConvertiblePath,
    conversionAction,
  };
});
