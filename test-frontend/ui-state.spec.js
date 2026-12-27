'use strict';

/*
 * Regression tests for the UI state rules behind four fixes:
 *   - edit <-> reading view keeps the reading position (scroll fraction)
 *   - open tabs can be reordered
 *   - only one blocking dialog is visible (storage setup vs. re-login)
 *   - sync encryption can be switched off, defaulting to on, and which files
 *     a whole-vault conversion touches
 *   - which theme names are valid (light / dark / cat)
 *
 * The decisions live in wo-ui-state.js so they are exercised here without a DOM;
 * app.js only reads geometry, moves nodes and toggles `hidden` from them.
 */

const WOUiState = require('../public/js/wo-ui-state');

describe('themes', () => {
  it('ships light, dark and the cat theme', () => {
    expect(WOUiState.THEMES).toEqual(['light', 'dark', 'cat']);
  });

  it('accepts every shipped theme', () => {
    for (const theme of WOUiState.THEMES) {
      expect(WOUiState.isTheme(theme)).toBe(true);
      expect(WOUiState.normalizeTheme(theme)).toBe(theme);
    }
  });

  it('rejects anything else', () => {
    // An unknown value must never reach <html data-theme>: the page would then
    // match no palette at all.
    expect(WOUiState.isTheme('solarized')).toBe(false);
    expect(WOUiState.isTheme(undefined)).toBe(false);
    expect(WOUiState.isTheme(null)).toBe(false);
    expect(WOUiState.normalizeTheme('solarized')).toBe('dark');
    expect(WOUiState.normalizeTheme(undefined)).toBe('dark');
  });

  it('honours a valid fallback and ignores an invalid one', () => {
    expect(WOUiState.normalizeTheme('nope', 'light')).toBe('light');
    expect(WOUiState.normalizeTheme('nope', 'cat')).toBe('cat');
    expect(WOUiState.normalizeTheme('nope', 'nonsense')).toBe('dark');
  });
});

describe('scrollFraction / scrollTopForFraction', () => {
  it('reports the fraction of the scrollable range', () => {
    // 1000px of content in a 200px pane -> 800px of range.
    expect(
      WOUiState.scrollFraction({
        scrollTop: 400,
        scrollHeight: 1000,
        clientHeight: 200,
      }),
    ).toBeCloseTo(0.5);
  });

  it('reports 0 for a pane that cannot scroll or is not laid out', () => {
    expect(
      WOUiState.scrollFraction({
        scrollTop: 0,
        scrollHeight: 200,
        clientHeight: 200,
      }),
    ).toBe(0);
    // A hidden pane has no geometry at all — the bug was treating that as a
    // real position and scrolling the other pane to the top.
    expect(
      WOUiState.scrollFraction({
        scrollTop: 0,
        scrollHeight: 0,
        clientHeight: 0,
      }),
    ).toBe(0);
    expect(WOUiState.scrollFraction(null)).toBe(0);
  });

  it('clamps out-of-range positions to 0..1', () => {
    expect(
      WOUiState.scrollFraction({
        scrollTop: -50,
        scrollHeight: 1000,
        clientHeight: 200,
      }),
    ).toBe(0);
    expect(
      WOUiState.scrollFraction({
        scrollTop: 5000,
        scrollHeight: 1000,
        clientHeight: 200,
      }),
    ).toBe(1);
  });

  it('maps a position from one pane onto a differently sized one', () => {
    // Editing halfway down a 1000px textarea, switching to a 4000px preview.
    const f = WOUiState.scrollFraction({
      scrollTop: 400,
      scrollHeight: 1000,
      clientHeight: 200,
    });
    expect(
      WOUiState.scrollTopForFraction(
        { scrollHeight: 4000, clientHeight: 200 },
        f,
      ),
    ).toBe(1900); // half of the preview's 3800px range
  });

  it('round-trips a position back to the same pane', () => {
    const pane = { scrollTop: 321, scrollHeight: 1500, clientHeight: 300 };
    const back = WOUiState.scrollTopForFraction(
      pane,
      WOUiState.scrollFraction(pane),
    );
    expect(back).toBe(321);
  });

  it('never scrolls past the end, and survives a missing fraction', () => {
    const pane = { scrollHeight: 500, clientHeight: 200 };
    expect(WOUiState.scrollTopForFraction(pane, 2)).toBe(300);
    expect(WOUiState.scrollTopForFraction(pane, -1)).toBe(0);
    expect(WOUiState.scrollTopForFraction(pane, undefined)).toBe(0);
    expect(
      WOUiState.scrollTopForFraction({ scrollHeight: 0, clientHeight: 0 }, 0.5),
    ).toBe(0);
  });
});

describe('moveItem', () => {
  it('moves the last tab to the front', () => {
    const list = ['a', 'b', 'c', 'd', 'e'];
    expect(WOUiState.moveItem(list, 4, 0)).toEqual(['e', 'a', 'b', 'c', 'd']);
  });

  it('moves a tab to the end and into the middle', () => {
    expect(WOUiState.moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(WOUiState.moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual([
      'a',
      'd',
      'b',
      'c',
    ]);
  });

  it('mutates in place so the caller keeps its reference', () => {
    const list = ['a', 'b'];
    expect(WOUiState.moveItem(list, 1, 0)).toBe(list);
    expect(list).toEqual(['b', 'a']);
  });

  it('ignores no-op and out-of-range moves instead of losing a tab', () => {
    expect(WOUiState.moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
    expect(WOUiState.moveItem(['a', 'b', 'c'], 5, 0)).toEqual(['a', 'b', 'c']);
    expect(WOUiState.moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(WOUiState.moveItem(['a', 'b', 'c'], 0, 9)).toEqual(['a', 'b', 'c']);
  });
});

describe('tabDropIndex', () => {
  // Five 100px tabs starting at x=0 -> midpoints 50, 150, 250, 350, 450.
  const mids = [50, 150, 250, 350, 450];

  it('drops before the tab whose left half the pointer is over', () => {
    expect(WOUiState.tabDropIndex(mids, 10, 4)).toBe(0);
    expect(WOUiState.tabDropIndex(mids, 140, 4)).toBe(1);
  });

  it('drops after the tab whose right half the pointer is over', () => {
    expect(WOUiState.tabDropIndex(mids, 160, 0)).toBe(2);
  });

  it('clamps past the last tab to the last slot', () => {
    expect(WOUiState.tabDropIndex(mids, 9999, 0)).toBe(4);
  });

  it('returns 0 with no tabs to measure', () => {
    expect(WOUiState.tabDropIndex([], 100, 0)).toBe(0);
    expect(WOUiState.tabDropIndex(null, 100, 0)).toBe(0);
  });
});

describe('storageSetupVisible', () => {
  it('shows the storage nudge when nothing else is blocking', () => {
    expect(WOUiState.storageSetupVisible({ pending: true })).toBe(true);
  });

  it('hides the nudge while the re-login dialog is up', () => {
    // The overlap bug: both dialogs visible, both competing for focus.
    expect(
      WOUiState.storageSetupVisible({ pending: true, modalOpen: true }),
    ).toBe(false);
  });

  it('brings the nudge back after the dialog closes', () => {
    const state = { pending: true, modalOpen: true };
    expect(WOUiState.storageSetupVisible(state)).toBe(false);
    state.modalOpen = false;
    expect(WOUiState.storageSetupVisible(state)).toBe(true);
  });

  it('hides the nudge while the setup UI itself is open', () => {
    expect(
      WOUiState.storageSetupVisible({ pending: true, dashboardOpen: true }),
    ).toBe(false);
    expect(
      WOUiState.storageSetupVisible({ pending: true, dismissed: true }),
    ).toBe(false);
  });

  it('never shows the nudge once storage is connected', () => {
    expect(WOUiState.storageSetupVisible({ pending: false })).toBe(false);
    expect(
      WOUiState.storageSetupVisible({ pending: false, modalOpen: false }),
    ).toBe(false);
    expect(WOUiState.storageSetupVisible(null)).toBe(false);
  });
});

describe('syncEncryptionEnabled', () => {
  it('encrypts by default when the preference was never set', () => {
    expect(WOUiState.syncEncryptionEnabled(undefined)).toBe(true);
    expect(WOUiState.syncEncryptionEnabled(null)).toBe(true);
  });

  it('only an explicit false stores files in the clear', () => {
    expect(WOUiState.syncEncryptionEnabled(false)).toBe(false);
    expect(WOUiState.syncEncryptionEnabled(true)).toBe(true);
  });

  it('fails closed on a corrupt value', () => {
    expect(WOUiState.syncEncryptionEnabled('false')).toBe(true);
    expect(WOUiState.syncEncryptionEnabled(0)).toBe(true);
  });
});

describe('isConvertiblePath', () => {
  const opts = { settingsPath: '.websidian/settings.json', chatDir: 'chats' };

  it('converts ordinary vault files', () => {
    expect(WOUiState.isConvertiblePath('note.md', opts)).toBe(true);
    expect(WOUiState.isConvertiblePath('a/b/photo.png', opts)).toBe(true);
    // A folder merely *named* like the chat dir is still the user's own file.
    expect(WOUiState.isConvertiblePath('chatsworth/note.md', opts)).toBe(true);
  });

  it('never converts chat logs or chat images', () => {
    // Converting these to plaintext would write the *other* person's
    // end-to-end encrypted messages out in the clear.
    expect(WOUiState.isConvertiblePath('chats/bob/bob.chat', opts)).toBe(false);
    expect(
      WOUiState.isConvertiblePath('chats/bob/chat-images/x.png', opts),
    ).toBe(false);
    expect(WOUiState.isConvertiblePath('chats', opts)).toBe(false);
  });

  it('never converts the vault settings file', () => {
    expect(WOUiState.isConvertiblePath('.websidian/settings.json', opts)).toBe(
      false,
    );
  });

  it('ignores empty paths', () => {
    expect(WOUiState.isConvertiblePath('', opts)).toBe(false);
    expect(WOUiState.isConvertiblePath(null, opts)).toBe(false);
  });
});

describe('conversionAction', () => {
  it('converts files that are in the wrong form', () => {
    expect(WOUiState.conversionAction(false, true)).toBe('encrypt');
    expect(WOUiState.conversionAction(true, false)).toBe('decrypt');
  });

  it('skips files already in the target form, so a re-run is idempotent', () => {
    expect(WOUiState.conversionAction(true, true)).toBe('skip');
    expect(WOUiState.conversionAction(false, false)).toBe('skip');
  });

  it('never double-encrypts an already encrypted file', () => {
    // Running the conversion twice must be a no-op the second time around.
    const first = WOUiState.conversionAction(false, true); // encrypt
    expect(first).toBe('encrypt');
    expect(WOUiState.conversionAction(true, true)).toBe('skip');
  });
});

describe('epubRelocation', () => {
  const SAVED = 'epubcfi(/6/14!/4/2/10,/1:0,/1:40)';
  const CHAPTER_START = 'epubcfi(/6/14!/4/2/1,/1:0,/1:1)';

  it('ignores the chapter-start report from a hidden, zero-size pane', () => {
    // The bug: this report replaced the saved page, so resize() later restored
    // the start of the chapter instead of the last page read.
    const next = WOUiState.epubRelocation(
      { cfi: SAVED, pending: true },
      CHAPTER_START,
    );
    expect(next.cfi).toBe(SAVED);
    expect(next.pending).toBe(true);
    expect(next.save).toBe(false);
  });

  it('finishes the restore once it lands on the saved page', () => {
    const next = WOUiState.epubRelocation({ cfi: SAVED, pending: true }, SAVED);
    expect(next.cfi).toBe(SAVED);
    expect(next.pending).toBe(false);
    expect(next.save).toBe(false); // restoring is not a new position to store
  });

  it('tracks and saves every page turn after the restore', () => {
    const turned = WOUiState.epubRelocation(
      { cfi: SAVED, pending: false },
      'epubcfi(/6/14!/4/2/12,/1:0,/1:40)',
    );
    expect(turned.cfi).toBe('epubcfi(/6/14!/4/2/12,/1:0,/1:40)');
    expect(turned.pending).toBe(false);
    expect(turned.save).toBe(true);
  });

  it('keeps the wanted position when a report carries no CFI', () => {
    const next = WOUiState.epubRelocation({ cfi: SAVED, pending: true }, null);
    expect(next.cfi).toBe(SAVED);
    expect(next.pending).toBe(true);
    expect(next.save).toBe(false);
  });

  it('tracks normally for a book opened with no saved position', () => {
    const next = WOUiState.epubRelocation({ cfi: null, pending: false }, SAVED);
    expect(next).toEqual({ cfi: SAVED, pending: false, save: true });
  });

  describe('reports from a reader with no dimensions', () => {
    it('ignores them even after the restore has settled', () => {
      // The long-standing "always reopens at the start of the chapter" bug.
      // Switching tabs hides the reader's pane; at 0x0 epub.js cannot paginate,
      // so it reports the section start. Accepting that replaced the real page
      // AND persisted it, so the wrong page came back on reload and on every
      // other device.
      const reading = { cfi: SAVED, pending: false };
      const next = WOUiState.epubRelocation(reading, CHAPTER_START, {
        laidOut: false,
      });
      expect(next.cfi).toBe(SAVED);
      expect(next.save).toBe(false);
    });

    it('ignores them during a restore too', () => {
      const next = WOUiState.epubRelocation(
        { cfi: SAVED, pending: true },
        CHAPTER_START,
        { laidOut: false },
      );
      expect(next).toEqual({ cfi: SAVED, pending: true, save: false });
    });

    it('resumes tracking once the pane is laid out again', () => {
      const turned = 'epubcfi(/6/14!/4/2/14,/1:0,/1:40)';
      const next = WOUiState.epubRelocation(
        { cfi: SAVED, pending: false },
        turned,
        {
          laidOut: true,
        },
      );
      expect(next).toEqual({ cfi: turned, pending: false, save: true });
    });
  });

  it('accepts an equivalent CFI spelling as the completed restore', () => {
    // epub.js can report the same spot spelled differently; string equality
    // would leave the restore pending forever, so a comparator is injected.
    const equivalent = 'epubcfi(/6/14!/4/2/10)';
    const next = WOUiState.epubRelocation(
      { cfi: SAVED, pending: true },
      equivalent,
      { laidOut: true, matches: () => true },
    );
    expect(next).toEqual({ cfi: SAVED, pending: false, save: false });
  });

  it('keeps waiting when the comparator says it is a different spot', () => {
    const next = WOUiState.epubRelocation(
      { cfi: SAVED, pending: true },
      CHAPTER_START,
      { laidOut: true, matches: () => false },
    );
    expect(next).toEqual({ cfi: SAVED, pending: true, save: false });
  });
});
