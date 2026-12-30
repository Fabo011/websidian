'use strict';

const SC = require('../public/js/storage-connections.js');

describe('storage connections helpers', () => {
  it('lists the tested providers first', () => {
    const tested = SC.PRESETS.filter((p) => p.tested).map((p) => p.id);
    expect(tested).toEqual(['nextcloud', 'koofr', 'megas4']);
    expect(SC.PRESETS.filter((p) => !p.tested).map((p) => p.driver).sort()).toEqual(['s3', 'webdav']);
  });

  it('asks about the current vault only when creating next to an active one', () => {
    expect(SC.needsDataStep({ activeId: 'a', editId: null })).toBe(true);
    expect(SC.needsDataStep({ activeId: null, editId: null })).toBe(false);
    expect(SC.needsDataStep({ activeId: 'a', editId: 'a' })).toBe(false);
  });

  it('shows a readable host', () => {
    expect(SC.hostOf({ driver: 'webdav', webdav: { url: 'https://cloud.example.com/remote.php/dav' } })).toBe('cloud.example.com');
    expect(SC.hostOf({ driver: 's3', s3: { endpoint: 'https://s3.eu.example', bucket: 'b' } })).toBe('s3.eu.example · b');
    expect(SC.hostOf(null)).toBe('');
    expect(SC.hostOf({ driver: 'webdav', webdav: { url: 'not a url' } })).toBe('');
  });

  it('parses NDJSON progress across chunk boundaries', () => {
    let [items, rest] = SC.parseNdjson('{"done":1,"total":2}\n{"done":2,');
    expect(items).toEqual([{ done: 1, total: 2 }]);
    [items, rest] = SC.parseNdjson(rest + '"total":2}\n{"ok":true}\n');
    expect(items).toEqual([{ done: 2, total: 2 }, { ok: true }]);
    expect(rest).toBe('');
  });

  it('compares credentials', () => {
    expect(SC.sameCreds({ a: 1 }, { a: 1 })).toBe(true);
    expect(SC.sameCreds({ a: 1 }, { a: 2 })).toBe(false);
  });
});

describe('i18n-settings strings', () => {
  it('has every key in en and de, with the same placeholders', () => {
    let packs = null;
    window.I18N = { extend: (p) => (packs = p) };
    jest.isolateModules(() => require('../public/js/i18n-settings.js'));
    delete window.I18N;
    expect(Object.keys(packs.de).sort()).toEqual(Object.keys(packs.en).sort());
    const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
    for (const k of Object.keys(packs.en)) {
      expect(vars(packs.de[k])).toBe(vars(packs.en[k]));
    }
  });

  it('uses only keys that exist', () => {
    const fs = require('fs');
    const src = fs.readFileSync(require.resolve('../public/js/storage-connections.js'), 'utf8');
    let packs = null;
    window.I18N = { extend: (p) => (packs = p) };
    jest.isolateModules(() => require('../public/js/i18n-settings.js'));
    delete window.I18N;
    const used = [...src.matchAll(/t\('((?:sc|ai)_[a-z_]+)'/g)].map((m) => m[1]);
    for (const k of used) expect(packs.en[k]).toBeTruthy();
  });
});
