/*
 * Client bundle for read-only in-browser viewing of EPUB e-books.
 *
 * Exposes `window.EpubViewer` with a single `mount(container, arrayBuffer, opts)`
 * that renders a paginated reader (previous / next controls + arrow keys) and
 * returns a controller whose `destroy()` tears the reader down. Built by esbuild
 * into public/js/epub-bundle.js and lazy-loaded by app.js only when needed.
 *
 * Files are fetched from /api/attachment (opaque ciphertext), decrypted in the
 * browser and rendered entirely on the client (epub.js); nothing is uploaded.
 */
import ePub, { EpubCFI } from 'epubjs';
import { epubRelocation } from '../public/js/wo-ui-state';

/**
 * Render an EPUB from decrypted bytes into `container`.
 * @param {HTMLElement} container host element (emptied before mount)
 * @param {ArrayBuffer} arrayBuffer decrypted .epub bytes
 * @param {{prevLabel?: string, nextLabel?: string, locationKey?: string}} [opts]
 *        localized labels and a stable key used to remember the reading spot
 * @returns {{destroy: () => void}} controller
 */
export function mount(container, arrayBuffer, opts = {}) {
  container.innerHTML = '';

  // Persist the reading position (an EPUB CFI) per book so reopening or
  // reloading the app returns the reader to the last page. Kept in
  // localStorage: it is a location pointer, not book content.
  const storeKey = opts.locationKey ? 'wo-epub-loc:' + opts.locationKey : null;
  const loadLocation = () => {
    if (!storeKey) return null;
    try {
      return localStorage.getItem(storeKey) || null;
    } catch (e) {
      return null;
    }
  };
  const saveLocation = (cfi) => {
    if (!cfi) return;
    if (storeKey) {
      try {
        localStorage.setItem(storeKey, cfi);
      } catch (e) {
        /* storage full or blocked — position is best-effort */
      }
    }
    // Mirror to the host (e.g. the encrypted vault settings) for cross-device
    // resume. Best-effort; never let a callback error break the reader.
    if (typeof opts.onLocation === 'function') {
      try {
        opts.onLocation(cfi);
      } catch (e) {
        /* ignore */
      }
    }
  };

  const root = document.createElement('div');
  root.className = 'epub-reader';
  root.tabIndex = 0;

  const area = document.createElement('div');
  area.className = 'epub-area';
  root.appendChild(area);

  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'epub-nav epub-prev';
  prev.setAttribute('aria-label', opts.prevLabel || 'Previous page');
  prev.innerHTML = '<i class="bi bi-chevron-left"></i>';

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'epub-nav epub-next';
  next.setAttribute('aria-label', opts.nextLabel || 'Next page');
  next.innerHTML = '<i class="bi bi-chevron-right"></i>';

  root.appendChild(prev);
  root.appendChild(next);
  container.appendChild(root);

  const book = ePub(arrayBuffer);
  const rendition = book.renderTo(area, {
    width: '100%',
    height: '100%',
    spread: 'auto',
    allowScriptedContent: false,
  });

  // Book pages carry their own CSS — almost always dark text meant for a white
  // page. Over the app's dark viewer background that text is invisible, so we
  // always render the book on a bright "paper" page (white background, dark
  // text) regardless of the app's light/dark theme, like a dedicated reader.
  function applyTheme() {
    rendition.themes.register('wo', {
      body: {
        background: '#ffffff !important',
        color: '#1a1a1a !important',
      },
      'p, div, span, li, blockquote, h1, h2, h3, h4, h5, h6, td, th, figcaption':
        { color: '#1a1a1a !important' },
      'a, a *': { color: '#3b5bdb !important' },
    });
    rendition.themes.select('wo');
  }

  // Restore the saved page. `rendition.display(cfi)` queues internally until the
  // spine is parsed, so it does not need `book.ready`.
  //
  // IMPORTANT: this reader is often mounted into a hidden (display:none) tab
  // pane, which has zero dimensions. epub.js cannot paginate — and therefore
  // cannot position a CFI — in a zero-size container, so the restore silently
  // lands on page one. `resize()` (called by the host when the pane becomes
  // visible) re-paginates and re-displays the wanted CFI so we land on the right
  // spot. `restore.cfi` tracks the position we want to be at (saved, then
  // updated as the user reads).
  // Prefer a position handed in by the host (synced across devices) over the
  // local cache, so opening the book on another device resumes correctly.
  const savedCfi =
    typeof opts.initialLocation === 'string' && opts.initialLocation
      ? opts.initialLocation
      : loadLocation();
  // `restore.cfi` is the position we want to be at; `restore.pending` guards it
  // while the restore is still in flight so a chapter-start report from a
  // zero-size pane cannot overwrite the saved page (see epubRelocation).
  let restore = { cfi: savedCfi || null, pending: Boolean(savedCfi) };
  rendition.display(savedCfi || undefined);
  book.ready.then(applyTheme);

  /** The restore is done once we are on the saved page, or the user navigates. */
  const restoreSettled = () => {
    restore = { cfi: restore.cfi, pending: false };
  };

  /**
   * Whether the reader currently has real dimensions.
   *
   * This is the crux of the "always reopens at the start of the chapter" bug.
   * A tab pane that is not the active one is hidden, so the reader is 0x0.
   * epub.js cannot paginate at that size, so anything it reports about the
   * current position collapses to the *start of the section* — and it reports
   * exactly that through `relocated` (its own post-resize re-display is one
   * trigger). Accepting such a report overwrote the real page and, worse,
   * persisted it to the vault, so the wrong page came back on every later
   * device and reload. A report from a zero-size reader carries no information:
   * drop it.
   */
  const isLaidOut = () => area.clientWidth > 0 && area.clientHeight > 0;

  // Comparing CFIs as strings is unreliable — epub.js can report the same spot
  // with different but equivalent spellings (ranges, assertions). Its own
  // comparator understands the format.
  const cfiCompare = new EpubCFI();
  const sameSpot = (a, b) => {
    if (!a || !b) return false;
    if (a === b) return true;
    try {
      return cfiCompare.compare(a, b) === 0;
    } catch (e) {
      return false;
    }
  };

  // epub.js fires `relocated` on every page turn with the current CFI. Once the
  // restore has settled every navigation updates the position and saves it.
  rendition.on('relocated', (location) => {
    if (!location || !location.start) return;
    const next = epubRelocation(restore, location.start.cfi, {
      laidOut: isLaidOut(),
      matches: sameSpot,
    });
    restore = { cfi: next.cfi, pending: next.pending };
    if (next.save) saveLocation(next.cfi);
  });

  // A deliberate page turn means the user has taken over: stop guarding the
  // restore so their position is tracked and saved from here on, even if the
  // restore never reported an exact CFI match.
  const goPrev = () => {
    restoreSettled();
    return rendition.prev();
  };
  const goNext = () => {
    restoreSettled();
    return rendition.next();
  };
  prev.addEventListener('click', goPrev);
  next.addEventListener('click', goNext);

  const onKey = (e) => {
    const key = e.key || (e.detail && e.detail.key);
    if (key === 'ArrowLeft') goPrev();
    else if (key === 'ArrowRight') goNext();
  };
  root.addEventListener('keydown', onKey);
  // Book content lives inside an iframe, so also listen for keys forwarded by
  // epub.js from the rendered document.
  rendition.on('keydown', onKey);

  return {
    /**
     * Re-paginate and re-anchor to the current position. The host calls this
     * when the reader's tab pane becomes visible: epub.js could not lay the book
     * out while the pane was hidden (zero size), so without this the reader stays
     * stuck on page one.
     */
    resize() {
      const cfi = restore.cfi;
      try {
        // Hand epub.js the position we want, so the re-display it performs
        // after a size change targets that instead of its own internal
        // location (which is the section start whenever it last laid out at
        // zero size). A no-op when the stage size has not actually changed.
        rendition.resize(undefined, undefined, cfi || undefined);
      } catch (e) {
        /* ignore */
      }
      if (!cfi) return;
      // Guard the re-anchor the same way the first restore is guarded.
      restore = { cfi, pending: true };
      try {
        // `clear()` first, deliberately. When the wanted section is still
        // mounted, epub.js takes a shortcut: it scrolls to the *section start*
        // and then offsets to the CFI using that existing view — but a view
        // laid out while the pane was hidden has collapsed columns, so the
        // offset comes out as 0 and the reader sits on the chapter's first
        // page. Clearing forces the full path, which re-renders the section at
        // the real size and only then resolves the CFI's offset.
        rendition.clear();
        rendition.display(cfi);
      } catch (e) {
        /* ignore */
      }
    },
    destroy() {
      root.removeEventListener('keydown', onKey);
      try {
        rendition.destroy();
      } catch (e) {
        /* ignore */
      }
      try {
        book.destroy();
      } catch (e) {
        /* ignore */
      }
    },
  };
}

window.EpubViewer = { mount };
