'use strict';

const V = require('../public/js/vcard');

const CRLF = '\r\n';
const card = (...lines) => ['BEGIN:VCARD', ...lines, 'END:VCARD'].join(CRLF) + CRLF;

describe('parse — vCard 3.0', () => {
  const text = card(
    'VERSION:3.0',
    'N:Doe;Jane;Q.;Dr.;PhD',
    'FN:Dr. Jane Doe',
    'ORG:ACME Inc.;R&D',
    'TITLE:Engineer',
    'TEL;TYPE=CELL,PREF:+1 555 0100',
    'TEL;TYPE=WORK,VOICE:+1 555 0200',
    'TEL;TYPE=HOME;TYPE=FAX:+1 555 0300',
    'EMAIL;TYPE=INTERNET,WORK:jane@acme.test',
    'ADR;TYPE=HOME:;;1 Main St\\, Apt 2;Springfield;IL;62701;USA',
    'NOTE:Line one\\nLine two\\; with semicolon',
    'BDAY:1990-01-15',
    'URL:https://jane.test',
    'CATEGORIES:Friends,Work',
    'UID:abc-123',
    'X-CUSTOM;FOO=bar:keep me',
    'item1.X-ABLabel:Partner',
  );
  const [c] = V.parse(text);

  it('reads names, org and title', () => {
    expect(c.fn).toBe('Dr. Jane Doe');
    expect(c.n).toEqual({ family: 'Doe', given: 'Jane', middle: 'Q.', prefix: 'Dr.', suffix: 'PhD' });
    expect(c.org).toBe('ACME Inc.');
    expect(c.department).toBe('R&D');
    expect(c.title).toBe('Engineer');
  });

  it('maps phone and email types (repeated TYPE params too)', () => {
    expect(c.tels).toEqual([
      { type: 'cell', value: '+1 555 0100', pref: true },
      { type: 'work', value: '+1 555 0200' },
      { type: 'fax', value: '+1 555 0300' },
    ]);
    expect(c.emails).toEqual([{ type: 'work', value: 'jane@acme.test' }]);
  });

  it('unescapes structured and text values', () => {
    expect(c.adrs[0]).toMatchObject({
      type: 'home',
      street: '1 Main St, Apt 2',
      city: 'Springfield',
      region: 'IL',
      postal: '62701',
      country: 'USA',
    });
    expect(c.note).toBe('Line one\nLine two; with semicolon');
  });

  it('keeps misc fields and unknown properties', () => {
    expect(c.bday).toBe('1990-01-15');
    expect(c.urls).toEqual(['https://jane.test']);
    expect(c.categories).toEqual(['Friends', 'Work']);
    expect(c.uid).toBe('abc-123');
    expect(c.extra).toEqual([
      { group: '', name: 'X-CUSTOM', rawParams: ';FOO=bar', value: 'keep me' },
      { group: 'item1', name: 'X-ABLABEL', rawParams: '', value: 'Partner' },
    ]);
  });
});

describe('parse — vCard 2.1', () => {
  it('reads bare type params and quoted-printable UTF-8 with soft breaks', () => {
    const [c] = V.parse(
      card(
        'VERSION:2.1',
        'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BCller;J=C3=BCrgen;;;',
        'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:J=C3=BCrgen M=C3=BCller',
        'TEL;CELL;PREF:+49 151 2345678',
        'TEL;HOME:030 123456',
        'EMAIL;INTERNET:j@example.de',
        'NOTE;ENCODING=QUOTED-PRINTABLE:first=0D=0Asecond and a long=',
        ' text that continues',
      ),
    );
    expect(c.fn).toBe('Jürgen Müller');
    expect(c.n.family).toBe('Müller');
    expect(c.tels).toEqual([
      { type: 'cell', value: '+49 151 2345678', pref: true },
      { type: 'home', value: '030 123456' },
    ]);
    expect(c.emails).toEqual([{ type: 'other', value: 'j@example.de' }]);
    // the leading space after a QP soft break is part of the value
    expect(c.note).toBe('first\nsecond and a long text that continues');
  });

  it('falls back to Latin-1 for non-UTF-8 quoted-printable', () => {
    const [c] = V.parse(card('VERSION:2.1', 'FN;CHARSET=ISO-8859-1;ENCODING=QUOTED-PRINTABLE:Gr=FC=DFe'));
    expect(c.fn).toBe('Grüße');
    const [d] = V.parse(card('VERSION:2.1', 'FN;ENCODING=QUOTED-PRINTABLE:Gr=FC=DFe'));
    expect(d.fn).toBe('Grüße');
  });

  it('reads base64 photos (2.1 bare type) and skips nested AGENT cards', () => {
    const [c, ...rest] = V.parse(
      card(
        'VERSION:2.1',
        'FN:Photo Person',
        'PHOTO;ENCODING=BASE64;JPEG:/9j/4AAQ',
        ' SkZJRg==',
        '',
        'AGENT:',
        'BEGIN:VCARD',
        'FN:Agent Smith',
        'END:VCARD',
        'TEL:123',
      ),
    );
    expect(rest).toHaveLength(0);
    expect(c.fn).toBe('Photo Person');
    expect(c.photo).toEqual({ mime: 'image/jpeg', data: '/9j/4AAQSkZJRg==' });
    expect(c.tels).toEqual([{ type: 'other', value: '123' }]);
  });
});

describe('parse — robustness', () => {
  it('handles LF-only files, folded 3.0 lines, BOM and many cards', () => {
    const text =
      '\uFEFFBEGIN:VCARD\nVERSION:3.0\nFN:A very long na\n me\nEND:VCARD\nBEGIN:VCARD\nVERSION:3.0\nFN:B\nEND:VCARD\n';
    expect(V.parse(text).map((c) => c.fn)).toEqual(['A very long name', 'B']);
  });

  it('reads vCard 4.0 tel: URIs, PREF=1 and data-URI photos', () => {
    const [c] = V.parse(
      card(
        'VERSION:4.0',
        'FN:Four',
        'TEL;VALUE=uri;TYPE="voice,cell";PREF=1:tel:+1-555-0100',
        'PHOTO:data:image/png;base64,iVBORw0K',
      ),
    );
    expect(c.tels).toEqual([{ type: 'cell', value: '+1-555-0100', pref: true }]);
    expect(c.photo).toEqual({ mime: 'image/png', data: 'iVBORw0K' });
  });

  it('returns [] for non-vCard input', () => {
    expect(V.parse('')).toEqual([]);
    expect(V.parse('hello world')).toEqual([]);
    expect(V.parse(null)).toEqual([]);
  });
});

describe('serialize', () => {
  const base = () =>
    Object.assign(V.emptyContact(), {
      uid: 'u1',
      fn: 'Jürgen Müller',
      n: { family: 'Müller', given: 'Jürgen', middle: '', prefix: '', suffix: '' },
      org: 'Firma; GmbH',
      tels: [{ type: 'cell', value: '+49 151 1', pref: true }],
      emails: [{ type: 'home', value: 'j@x.de' }],
      adrs: [{ type: 'work', pobox: '', ext: '', street: 'Hauptstr. 1', city: 'Berlin', region: '', postal: '10115', country: 'DE' }],
      note: 'multi\nline, note',
      categories: ['A,B', 'C'],
      extra: [{ group: '', name: 'X-FOO', rawParams: '', value: 'bar' }],
    });

  it('writes 3.0 with CRLF, escaping and TYPE= params', () => {
    const out = V.serialize([base()], '3.0');
    expect(out.endsWith('END:VCARD\r\n')).toBe(true);
    expect(out).not.toMatch(/[^\r]\n/);
    expect(out).toContain('VERSION:3.0');
    expect(out).toContain('TEL;TYPE=CELL,PREF:+49 151 1');
    expect(out).toContain('EMAIL;TYPE=INTERNET,HOME:j@x.de');
    expect(out).toContain('ORG:Firma\\; GmbH');
    expect(out).toContain('NOTE:multi\\nline\\, note');
    expect(out).toContain('CATEGORIES:A\\,B,C');
    expect(out).toContain('X-FOO:bar');
  });

  it('writes 2.1 with bare params and quoted-printable for non-ASCII', () => {
    const out = V.serialize([base()], '2.1');
    expect(out).toContain('VERSION:2.1');
    expect(out).toContain('TEL;CELL;PREF:+49 151 1');
    expect(out).toContain('FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:J=C3=BCrgen M=C3=BCller');
    expect(out).toContain('NOTE;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:multi=0D=0Aline, note');
  });

  it.each(['3.0', '2.1'])('round-trips through %s', (version) => {
    const c = base();
    const [back] = V.parse(V.serialize([c], version));
    expect(back).toEqual(c);
  });

  it('folds long lines at 75 octets without splitting characters', () => {
    const c = Object.assign(V.emptyContact(), { fn: 'ü'.repeat(100) });
    const out = V.serialize([c], '3.0');
    for (const line of out.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    }
    expect(V.parse(out)[0].fn).toBe('ü'.repeat(100));
  });

  it('keeps long quoted-printable lines readable after soft breaks', () => {
    const c = Object.assign(V.emptyContact(), { fn: 'X', note: 'ä '.repeat(80) });
    const out = V.serialize([c], '2.1');
    for (const line of out.split('\r\n')) expect(line.length).toBeLessThanOrEqual(76);
    expect(V.parse(out)[0].note).toBe('ä '.repeat(80));
  });

  it('derives N from the display name and FN from N', () => {
    const onlyFn = Object.assign(V.emptyContact(), { fn: 'Solo' });
    expect(V.serialize([onlyFn], '3.0')).toContain('N:;Solo;;;');
    const onlyN = Object.assign(V.emptyContact(), {
      n: { family: 'Doe', given: 'John', middle: '', prefix: '', suffix: '' },
    });
    expect(V.serialize([onlyN], '3.0')).toContain('FN:John Doe');
  });

  it('writes photos per version and empty input as empty text', () => {
    const c = Object.assign(V.emptyContact(), { fn: 'P', photo: { mime: 'image/jpeg', data: 'QUJD' } });
    expect(V.serialize([c], '3.0')).toContain('PHOTO;ENCODING=b;TYPE=JPEG:QUJD');
    expect(V.serialize([c], '2.1')).toContain('PHOTO;ENCODING=BASE64;JPEG:QUJD\r\n\r\n');
    expect(V.serialize([], '3.0')).toBe('');
  });
});

describe('search', () => {
  const c = Object.assign(V.emptyContact(), {
    fn: 'Jürgen Müller',
    org: 'ACME',
    tels: [{ type: 'cell', value: '+49 (151) 234-5678' }],
    emails: [{ type: 'work', value: 'jm@acme.test' }],
    adrs: [{ type: 'home', street: 'Hauptstr. 1', city: 'Berlin', postal: '10115', region: '', country: '' }],
  });

  it('matches every term case-insensitively across fields', () => {
    expect(V.matches(c, '')).toBe(true);
    expect(V.matches(c, 'müller acme')).toBe(true);
    expect(V.matches(c, 'BERLIN')).toBe(true);
    expect(V.matches(c, 'jm@acme')).toBe(true);
    expect(V.matches(c, 'müller nope')).toBe(false);
  });

  it('matches phone numbers ignoring formatting and a national 0 prefix', () => {
    expect(V.matches(c, '2345678')).toBe(true);
    expect(V.matches(c, '0151 234')).toBe(true);
    expect(V.matches(c, '999')).toBe(false);
  });

  it('returns matching indices sorted by name', () => {
    const list = [{ fn: 'zoe' }, { fn: 'Adam' }, { fn: 'mia' }].map((x) => Object.assign(V.emptyContact(), x));
    expect(V.filterSorted(list, '')).toEqual([1, 2, 0]);
    expect(V.filterSorted(list, 'a')).toEqual([1, 2]);
  });
});

describe('duplicates and merge', () => {
  const mk = (fn, uid, tel) =>
    Object.assign(V.emptyContact(), { fn, uid: uid || '', tels: tel ? [{ type: 'cell', value: tel }] : [] });

  it('detects duplicates by UID or normalized display name', () => {
    const existing = [mk('Jane Doe', 'u1'), mk('Bob')];
    const incoming = [mk('Someone Else', 'u1'), mk('  bob  '), mk('New Person')];
    expect(V.findDuplicates(existing, incoming)).toEqual([
      { incomingIndex: 0, existingIndex: 0 },
      { incomingIndex: 1, existingIndex: 1 },
    ]);
  });

  it('skip mode keeps stored contacts and adds new ones with a UID', () => {
    const existing = [mk('Bob', 'b', '1')];
    const res = V.merge(existing, [mk('Bob', '', '2'), mk('Ann')], 'skip');
    expect(res).toMatchObject({ added: 1, overwritten: 0, skipped: 1 });
    expect(res.contacts[0].tels[0].value).toBe('1');
    expect(res.contacts[1].fn).toBe('Ann');
    expect(res.contacts[1].uid).toBeTruthy();
    expect(existing).toHaveLength(1); // input untouched
  });

  it('overwrite mode replaces in place and keeps the stored UID', () => {
    const res = V.merge([mk('Bob', 'b', '1'), mk('Zed')], [mk('bob', '', '2')], 'overwrite');
    expect(res).toMatchObject({ added: 0, overwritten: 1, skipped: 0 });
    expect(res.contacts[0]).toMatchObject({ fn: 'bob', uid: 'b' });
    expect(res.contacts[0].tels[0].value).toBe('2');
  });
});

describe('helpers', () => {
  it('validates contacts', () => {
    expect(V.validate(V.emptyContact())).toBe('contacts_err_empty');
    expect(V.validate(Object.assign(V.emptyContact(), { fn: 'A', emails: [{ value: 'bad' }] }))).toBe(
      'contacts_err_email',
    );
    expect(V.validate(Object.assign(V.emptyContact(), { tels: [{ value: '1' }] }))).toBeNull();
  });

  it('normalizes birthdays for a date input', () => {
    expect(V.bdayToIso('19900115')).toBe('1990-01-15');
    expect(V.bdayToIso('1990-01-15T00:00:00Z')).toBe('1990-01-15');
    expect(V.bdayToIso('--0115')).toBe('');
  });

  it('finds vCard files among vault paths, skipping hidden folders', () => {
    expect(V.vcardPathsFromList(['b.VCF', 'a/x.vcard', 'n.md', '.trash/c.vcf', null])).toEqual([
      'a/x.vcard',
      'b.VCF',
    ]);
  });

  it('builds safe, unique book file names', () => {
    expect(V.bookFilename(' Family ')).toBe('Family.vcf');
    expect(V.bookFilename('a/b:c.vcf')).toBe('a-b-c.vcf');
    expect(V.bookFilename('...')).toBeNull();
    expect(V.uniqueBookPath('contacts', 'x.vcf', ['contacts/X.vcf', 'contacts/x (2).vcf'])).toBe(
      'contacts/x (3).vcf',
    );
  });

  it('makes initials and display names', () => {
    expect(V.initials(Object.assign(V.emptyContact(), { fn: 'jane q doe' }))).toBe('JD');
    expect(V.initials(V.emptyContact())).toBe('?');
    expect(V.displayName(Object.assign(V.emptyContact(), { emails: [{ value: 'a@b' }] }))).toBe('a@b');
  });
});

describe('search — whole phone numbers', () => {
  it('treats a spaced number as one number, not separate terms', () => {
    const ann = Object.assign(V.emptyContact(), { fn: 'Ann', tels: [{ type: 'cell', value: '0151 999' }] });
    const bob = Object.assign(V.emptyContact(), { fn: 'Bob', tels: [{ type: 'cell', value: '+49 151 1' }] });
    expect(V.matches(bob, '151 1')).toBe(true);
    expect(V.matches(ann, '151 1')).toBe(false);
  });
});
