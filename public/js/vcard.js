'use strict';

/*
 * Pure vCard (.vcf) model: parse, serialize, search and merge contacts.
 *
 * Reads vCard 2.1, 3.0 and 4.0 (line folding, quoted-printable + CHARSET,
 * bare 2.1 type params, property groups, escaped text, inline photos) and
 * writes 3.0 (default, what the vault stores) or 2.1 (older phones). Properties
 * the editor does not know are kept verbatim in `extra` so a round-trip never
 * drops data another app put there.
 *
 * No DOM, network or app globals. Dual-mode like wo-util.js: `window.WOVCard`
 * in the browser, `module.exports` under Jest.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WOVCard = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const VERSIONS = ['3.0', '2.1'];
  const DEFAULT_VERSION = '3.0';
  // Regenerated on every write, so never copied from the source file.
  const SKIP_PROPS = new Set(['BEGIN', 'END', 'VERSION', 'PRODID', 'REV']);
  const PRODID = '-//Websidian//Contacts//EN';

  /* ---------- UTF-8 / quoted-printable (no TextEncoder: jsdom lacks it) --- */

  function utf8Encode(str) {
    const out = [];
    for (const ch of String(str)) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
      else if (cp < 0x10000) {
        out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else {
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 63),
          0x80 | ((cp >> 6) & 63),
          0x80 | (cp & 63),
        );
      }
    }
    return out;
  }

  /** Strict UTF-8 decode; returns null on any invalid sequence. */
  function utf8Decode(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; ) {
      const b = bytes[i];
      let need = 0;
      let cp = 0;
      if (b < 0x80) cp = b;
      else if (b >= 0xc2 && b < 0xe0) (need = 1), (cp = b & 31);
      else if (b >= 0xe0 && b < 0xf0) (need = 2), (cp = b & 15);
      else if (b >= 0xf0 && b < 0xf5) (need = 3), (cp = b & 7);
      else return null;
      if (need && i + need >= bytes.length) return null;
      for (let k = 1; k <= need; k++) {
        const c = bytes[i + k];
        if (c === undefined || (c & 0xc0) !== 0x80) return null;
        cp = (cp << 6) | (c & 63);
      }
      s += String.fromCodePoint(cp);
      i += need + 1;
    }
    return s;
  }

  function latin1Decode(bytes) {
    return bytes.map((b) => String.fromCharCode(b)).join('');
  }

  function decodeBytes(bytes, charset) {
    const cs = String(charset || '').toLowerCase();
    if (cs && cs !== 'utf-8' && cs !== 'utf8') {
      return latin1Decode(bytes);
    }
    // Default/declared UTF-8; old phones often lie, so fall back to Latin-1.
    const s = utf8Decode(bytes);
    return s === null ? latin1Decode(bytes) : s;
  }

  function qpDecode(value) {
    const bytes = [];
    const str = String(value);
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(str.substr(i + 1, 2))) {
        bytes.push(parseInt(str.substr(i + 1, 2), 16));
        i += 2;
      } else if (ch === '=' && i === str.length - 1) {
        // dangling soft break
      } else {
        bytes.push(...utf8Encode(ch));
      }
    }
    return bytes;
  }

  /** Quoted-printable encode text as UTF-8 (CRLF for newlines), unfolded. */
  function qpEncode(text) {
    const bytes = utf8Encode(String(text).replace(/\r\n|\r|\n/g, '\r\n'));
    let out = '';
    for (const b of bytes) {
      const safe = b >= 33 && b <= 126 && b !== 61 && b !== 59;
      out += safe || b === 32 ? String.fromCharCode(b) : '=' + hex(b);
    }
    // A trailing space must be encoded or it is lost.
    return out.replace(/ $/, '=20');
  }

  function hex(b) {
    return (b < 16 ? '0' : '') + b.toString(16).toUpperCase();
  }

  /* ---------- low-level line handling ---------- */

  const QP_HEAD = /(^|;)\s*(ENCODING\s*=\s*)?QUOTED-PRINTABLE\s*(;|:|$)/i;

  function headOf(line) {
    const i = indexOutsideQuotes(line, ':');
    return i < 0 ? line : line.slice(0, i);
  }

  /** Join folded lines (RFC 2425 whitespace folding and 2.1 QP soft breaks). */
  function unfold(text) {
    const raw = String(text || '')
      .replace(/^\uFEFF/, '')
      .split(/\r\n|\r|\n/);
    const lines = [];
    for (const line of raw) {
      const last = lines.length - 1;
      // QP soft breaks first: the next physical line may start with a
      // literal space that belongs to the value.
      if (
        last >= 0 &&
        lines[last].endsWith('=') &&
        QP_HEAD.test(headOf(lines[last]))
      ) {
        lines[last] = lines[last].slice(0, -1) + line;
      } else if (last >= 0 && /^[ \t]/.test(line)) {
        lines[last] += line.slice(1);
      } else if (line.trim() !== '') {
        lines.push(line);
      }
    }
    return lines;
  }

  function indexOutsideQuotes(str, ch) {
    let q = false;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '"') q = !q;
      else if (str[i] === ch && !q) return i;
    }
    return -1;
  }

  function splitOutsideQuotes(str, ch) {
    const parts = [];
    let q = false;
    let cur = '';
    for (const c of str) {
      if (c === '"') q = !q;
      if (c === ch && !q) {
        parts.push(cur);
        cur = '';
      } else cur += c;
    }
    parts.push(cur);
    return parts;
  }

  const BARE_ENCODINGS = new Set(['QUOTED-PRINTABLE', 'BASE64', '8BIT', '7BIT', 'B']);

  /**
   * Parse one unfolded content line into
   * `{ group, name, params: { KEY: [values] }, rawParams, value }`.
   */
  function parseLine(line) {
    const colon = indexOutsideQuotes(line, ':');
    if (colon < 0) return null;
    const head = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const segs = splitOutsideQuotes(head, ';');
    let name = segs.shift().trim();
    let group = '';
    const dot = name.indexOf('.');
    if (dot > 0) {
      group = name.slice(0, dot);
      name = name.slice(dot + 1);
    }
    const params = {};
    const add = (k, v) => {
      (params[k] = params[k] || []).push(v);
    };
    for (const seg of segs) {
      const s = seg.trim();
      if (!s) continue;
      const eq = s.indexOf('=');
      if (eq < 0) {
        // vCard 2.1 bare parameter: `TEL;CELL;PREF:` or `;QUOTED-PRINTABLE`.
        const up = s.toUpperCase();
        if (BARE_ENCODINGS.has(up)) add('ENCODING', up);
        else add('TYPE', s);
        continue;
      }
      const key = s.slice(0, eq).trim().toUpperCase();
      for (const v of splitOutsideQuotes(s.slice(eq + 1), ',')) {
        add(key, v.trim().replace(/^"|"$/g, ''));
      }
    }
    return {
      group,
      name: name.toUpperCase(),
      params,
      rawParams: segs.length ? ';' + segs.join(';') : '',
      value,
    };
  }

  function param(p, key) {
    return (p.params[key] && p.params[key][0]) || '';
  }

  function typesOf(p) {
    const out = [];
    for (const v of p.params.TYPE || []) {
      for (const x of String(v).split(',')) {
        if (x.trim()) out.push(x.trim().toLowerCase());
      }
    }
    if (p.params.PREF) out.push('pref');
    return out;
  }

  /** Decode encoding/charset; returns the still-escaped text value. */
  function decodedValue(p) {
    const enc = param(p, 'ENCODING').toUpperCase();
    if (enc === 'QUOTED-PRINTABLE') {
      return decodeBytes(qpDecode(p.value), param(p, 'CHARSET'));
    }
    if ((enc === 'B' || enc === 'BASE64') && typeof atob === 'function') {
      try {
        const bin = atob(p.value.replace(/\s+/g, ''));
        const bytes = [];
        for (let i = 0; i < bin.length; i++) bytes.push(bin.charCodeAt(i));
        return decodeBytes(bytes, param(p, 'CHARSET'));
      } catch {
        return p.value;
      }
    }
    return p.value;
  }

  /** Split on unescaped `sep` (vCard structured values). */
  function splitEscaped(str, sep) {
    const parts = [];
    let cur = '';
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (c === '\\' && i + 1 < str.length) {
        cur += c + str[i + 1];
        i++;
      } else if (c === sep) {
        parts.push(cur);
        cur = '';
      } else cur += c;
    }
    parts.push(cur);
    return parts;
  }

  function unescapeText(s) {
    return String(s).replace(/\\([\\,;:nN])/g, (_, c) =>
      c === 'n' || c === 'N' ? '\n' : c,
    );
  }

  /* ---------- model ---------- */

  function emptyContact() {
    return {
      uid: '',
      fn: '',
      n: { family: '', given: '', middle: '', prefix: '', suffix: '' },
      nickname: '',
      org: '',
      department: '',
      title: '',
      tels: [],
      emails: [],
      adrs: [],
      urls: [],
      bday: '',
      note: '',
      categories: [],
      photo: null,
      extra: [],
    };
  }

  function telType(types) {
    if (types.includes('fax')) return 'fax';
    if (types.some((x) => x === 'cell' || x === 'mobile' || x === 'iphone')) {
      return 'cell';
    }
    if (types.includes('pager')) return 'pager';
    if (types.includes('work')) return 'work';
    if (types.includes('home')) return 'home';
    return 'other';
  }

  function placeType(types) {
    if (types.includes('work')) return 'work';
    if (types.includes('home')) return 'home';
    return 'other';
  }

  function applyProp(c, p) {
    const text = decodedValue(p);
    const types = typesOf(p);
    const pref = types.includes('pref') || undefined;
    switch (p.name) {
      case 'FN':
        c.fn = unescapeText(text).trim();
        return;
      case 'N': {
        const [family, given, middle, prefix, suffix] = splitEscaped(text, ';').map(
          (x) => unescapeText(x).trim(),
        );
        c.n = {
          family: family || '',
          given: given || '',
          middle: middle || '',
          prefix: prefix || '',
          suffix: suffix || '',
        };
        return;
      }
      case 'NICKNAME':
        c.nickname = unescapeText(text).trim();
        return;
      case 'ORG': {
        const parts = splitEscaped(text, ';').map((x) => unescapeText(x).trim());
        c.org = parts[0] || '';
        c.department = parts.slice(1).filter(Boolean).join(', ');
        return;
      }
      case 'TITLE':
        c.title = unescapeText(text).trim();
        return;
      case 'NOTE':
        c.note = unescapeText(text).replace(/\r\n?/g, '\n');
        return;
      case 'BDAY':
        c.bday = unescapeText(text).trim();
        return;
      case 'UID':
        c.uid = unescapeText(text).trim();
        return;
      case 'URL': {
        const v = unescapeText(text).trim();
        if (v) c.urls.push(v);
        return;
      }
      case 'CATEGORIES':
        c.categories = splitEscaped(text, ',')
          .map((x) => unescapeText(x).trim())
          .filter(Boolean);
        return;
      case 'TEL': {
        const v = unescapeText(text)
          .trim()
          .replace(/^tel:/i, '');
        if (v) c.tels.push(clean({ type: telType(types), value: v, pref, group: p.group }));
        return;
      }
      case 'EMAIL': {
        const v = unescapeText(text)
          .trim()
          .replace(/^mailto:/i, '');
        if (v) c.emails.push(clean({ type: placeType(types), value: v, pref, group: p.group }));
        return;
      }
      case 'ADR': {
        const [pobox, ext, street, city, region, postal, country] = splitEscaped(
          text,
          ';',
        ).map((x) => unescapeText(x).trim());
        const adr = {
          type: placeType(types),
          pobox: pobox || '',
          ext: ext || '',
          street: street || '',
          city: city || '',
          region: region || '',
          postal: postal || '',
          country: country || '',
        };
        const { type: _t, ...fields } = adr;
        if (!Object.values(fields).some(Boolean)) return;
        if (p.group) adr.group = p.group;
        c.adrs.push(adr);
        return;
      }
      case 'PHOTO':
        c.photo = parsePhoto(p) || c.photo;
        return;
      default:
        c.extra.push({
          group: p.group,
          name: p.name,
          rawParams: p.rawParams,
          value: p.value,
        });
    }
  }

  function clean(o) {
    Object.keys(o).forEach((k) => (o[k] === undefined || o[k] === '') && delete o[k]);
    return o;
  }

  function parsePhoto(p) {
    const enc = param(p, 'ENCODING').toUpperCase();
    const v = p.value.trim();
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(v);
    if (m) return { mime: m[1] || 'image/jpeg', data: m[3].replace(/\s+/g, '') };
    if (enc === 'B' || enc === 'BASE64') {
      const tps = (p.params.TYPE || []).map((x) => x.toLowerCase());
      const sub = tps.find((x) => /^(jpe?g|png|gif|bmp|webp)$/.test(x)) || 'jpeg';
      return { mime: 'image/' + (sub === 'jpg' ? 'jpeg' : sub), data: v.replace(/\s+/g, '') };
    }
    if (/^https?:\/\//i.test(v)) return { uri: v };
    return null;
  }

  /**
   * Parse a .vcf text (one or many cards, any of 2.1 / 3.0 / 4.0) into an
   * array of contacts. Malformed lines are ignored; nested cards (2.1 AGENT)
   * are skipped.
   */
  function parse(text) {
    const contacts = [];
    let cur = null;
    let depth = 0;
    for (const line of unfold(text)) {
      const p = parseLine(line);
      if (!p) continue;
      const val = p.value.trim().toUpperCase();
      if (p.name === 'BEGIN' && val === 'VCARD') {
        depth++;
        if (depth === 1) cur = emptyContact();
        continue;
      }
      if (p.name === 'END' && val === 'VCARD') {
        if (depth === 1 && cur) contacts.push(cur);
        depth = Math.max(0, depth - 1);
        if (!depth) cur = null;
        continue;
      }
      if (!cur || depth !== 1 || SKIP_PROPS.has(p.name)) continue;
      applyProp(cur, p);
    }
    return contacts;
  }

  /* ---------- serialize ---------- */

  function escapeText(s, version) {
    const str = String(s == null ? '' : s);
    if (version === '2.1') return str.replace(/;/g, '\\;');
    return str
      .replace(/\\/g, '\\\\')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;')
      .replace(/\r\n|\r|\n/g, '\\n');
  }

  /** Fold a content line at 75 octets without splitting a character. */
  function fold(line) {
    const out = [];
    let cur = '';
    let bytes = 0;
    for (const ch of line) {
      const n = utf8Encode(ch).length;
      const limit = out.length ? 74 : 75; // continuation lines carry a space
      if (bytes + n > limit) {
        out.push(cur);
        cur = '';
        bytes = 0;
      }
      cur += ch;
      bytes += n;
    }
    out.push(cur);
    return out.join('\r\n ');
  }

  /** Split a QP line with `=` soft breaks so no physical line exceeds 76. */
  function foldQp(line) {
    const out = [];
    let rest = line;
    while (rest.length > 75) {
      let cut = 75;
      // Never cut inside an =XX escape.
      if (rest[cut - 1] === '=') cut -= 1;
      else if (rest[cut - 2] === '=') cut -= 2;
      out.push(rest.slice(0, cut) + '=');
      rest = rest.slice(cut);
    }
    out.push(rest);
    return out.join('\r\n');
  }

  // eslint-disable-next-line no-control-regex
  const NEEDS_QP = /[^\x20-\x7e]|[\r\n]/;

  /**
   * Build one property line for `version`. `components` is a string (plain
   * text) or an array (structured value, e.g. N or ADR).
   */
  function prop(name, params, components, version) {
    const parts = Array.isArray(components) ? components : [components];
    const plain = parts.map((x) => String(x == null ? '' : x));
    if (version === '2.1' && plain.some((x) => NEEDS_QP.test(x))) {
      const value = plain.map((x) => qpEncode(x.replace(/;/g, '\\;'))).join(';');
      return foldQp(
        name + params + ';CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:' + value,
      );
    }
    return fold(name + params + ':' + plain.map((x) => escapeText(x, version)).join(';'));
  }

  function typeParams(types, version) {
    const list = types.filter(Boolean).map((x) => x.toUpperCase());
    if (!list.length) return '';
    return version === '2.1' ? ';' + list.join(';') : ';TYPE=' + list.join(',');
  }

  const TEL_TYPES = {
    cell: ['CELL'],
    home: ['HOME', 'VOICE'],
    work: ['WORK', 'VOICE'],
    fax: ['FAX'],
    pager: ['PAGER'],
    other: ['VOICE'],
  };

  function grp(x) {
    return x && x.group ? x.group + '.' : '';
  }

  /** Best display name for a contact (never empty). */
  function displayName(c) {
    if (!c) return '';
    if (c.fn && c.fn.trim()) return c.fn.trim();
    const n = c.n || {};
    const composed = [n.prefix, n.given, n.middle, n.family, n.suffix]
      .filter((x) => x && x.trim())
      .join(' ');
    if (composed) return composed;
    if (c.org) return c.org;
    if (c.emails && c.emails[0]) return c.emails[0].value;
    if (c.tels && c.tels[0]) return c.tels[0].value;
    return '';
  }

  function serializeContact(c, version) {
    const v = VERSIONS.includes(version) ? version : DEFAULT_VERSION;
    const out = ['BEGIN:VCARD', 'VERSION:' + v];
    if (v === '3.0') out.push('PRODID:' + PRODID);
    const n = c.n || {};
    const fn = displayName(c);
    const hasN = [n.family, n.given, n.middle, n.prefix, n.suffix].some((x) => x);
    out.push(
      prop(
        'N',
        '',
        hasN
          ? [n.family, n.given, n.middle, n.prefix, n.suffix]
          : ['', fn, '', '', ''],
        v,
      ),
    );
    out.push(prop('FN', '', fn, v));
    if (c.nickname) out.push(prop('NICKNAME', '', c.nickname, v));
    if (c.org || c.department) {
      out.push(
        prop('ORG', '', c.department ? [c.org, c.department] : [c.org], v),
      );
    }
    if (c.title) out.push(prop('TITLE', '', c.title, v));
    for (const tel of c.tels || []) {
      if (!tel.value) continue;
      const types = (TEL_TYPES[tel.type] || TEL_TYPES.other).slice();
      if (tel.pref) types.push('PREF');
      out.push(grp(tel) + prop('TEL', typeParams(types, v), tel.value, v));
    }
    for (const em of c.emails || []) {
      if (!em.value) continue;
      const types = ['INTERNET'];
      if (em.type === 'home' || em.type === 'work') types.push(em.type);
      if (em.pref) types.push('PREF');
      out.push(grp(em) + prop('EMAIL', typeParams(types, v), em.value, v));
    }
    for (const a of c.adrs || []) {
      const types = a.type === 'home' || a.type === 'work' ? [a.type] : [];
      out.push(
        grp(a) +
          prop(
            'ADR',
            typeParams(types, v),
            [a.pobox, a.ext, a.street, a.city, a.region, a.postal, a.country],
            v,
          ),
      );
    }
    for (const u of c.urls || []) if (u) out.push(prop('URL', '', u, v));
    if (c.bday) out.push(prop('BDAY', '', c.bday, v));
    if (c.categories && c.categories.length) {
      out.push(
        // Always backslash-escape: 2.1 has no other way to keep a comma.
        fold('CATEGORIES:' + c.categories.map((x) => escapeText(x, '3.0')).join(',')),
      );
    }
    if (c.note) out.push(prop('NOTE', '', c.note, v));
    if (c.photo) out.push(photoLine(c.photo, v));
    for (const x of c.extra || []) {
      const line =
        (x.group ? x.group + '.' : '') + x.name + (x.rawParams || '') + ':' + x.value;
      out.push(QP_HEAD.test(x.rawParams || '') ? foldQp(line) : fold(line));
    }
    if (c.uid) out.push(prop('UID', '', c.uid, v));
    out.push('END:VCARD');
    return out.join('\r\n');
  }

  function photoLine(photo, v) {
    if (photo.uri) {
      return fold('PHOTO;VALUE=' + (v === '2.1' ? 'URL' : 'uri') + ':' + photo.uri);
    }
    const sub = String(photo.mime || 'image/jpeg')
      .split('/')[1]
      .toUpperCase();
    const head =
      v === '2.1'
        ? 'PHOTO;ENCODING=BASE64;' + sub + ':'
        : 'PHOTO;ENCODING=b;TYPE=' + sub + ':';
    // 2.1 readers expect a blank line after a base64 value.
    return fold(head + photo.data) + (v === '2.1' ? '\r\n' : '');
  }

  /** Serialize contacts to .vcf text (CRLF, trailing newline when non-empty). */
  function serialize(contacts, version) {
    const list = (contacts || []).map((c) => serializeContact(c, version));
    return list.length ? list.join('\r\n') + '\r\n' : '';
  }

  /* ---------- helpers for the UI ---------- */

  function newUid() {
    const c = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      return (ch === 'x' ? r : (r & 3) | 8).toString(16);
    });
  }

  function digits(s) {
    return String(s || '').replace(/\D+/g, '');
  }

  function haystack(c) {
    const n = c.n || {};
    const a = (c.adrs || []).map((x) =>
      [x.street, x.postal, x.city, x.region, x.country].join(' '),
    );
    return [
      displayName(c),
      n.given,
      n.family,
      n.middle,
      c.nickname,
      c.org,
      c.department,
      c.title,
      c.note,
      c.bday,
      ...(c.tels || []).map((x) => x.value),
      ...(c.emails || []).map((x) => x.value),
      ...(c.urls || []),
      ...(c.categories || []),
      ...a,
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase();
  }

  /**
   * True when every whitespace-separated term of `query` occurs somewhere in
   * the contact. Terms that look like phone numbers also match ignoring
   * spaces, dashes and brackets ("0151 234" finds "+49 (151) 234…").
   */
  function matches(c, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const hay = haystack(c);
    const phoneDigits = (c.tels || []).map((x) => digits(x.value));
    const phoneLike = (term) => digits(term).length >= 3 && !/[^\d\s()+\-./]/.test(term);
    const phoneMatch = (term) => {
      if (!phoneLike(term)) return false;
      const d = digits(term);
      const tail = d.replace(/^0+/, '');
      return phoneDigits.some((p) => p.includes(d) || (tail && p.includes(tail)));
    };
    // A query that is one phone number ("0151 234") is matched as a whole.
    if (phoneLike(q)) return phoneMatch(q) || hay.includes(q);
    return q
      .split(/\s+/)
      .every((term) => hay.includes(term) || phoneMatch(term));
  }

  /** Indices of contacts matching `query`, sorted by display name. */
  function filterSorted(contacts, query) {
    return (contacts || [])
      .map((_, i) => i)
      .filter((i) => matches(contacts[i], query))
      .sort((a, b) =>
        displayName(contacts[a]).localeCompare(displayName(contacts[b]), undefined, {
          sensitivity: 'base',
        }),
      );
  }

  function nameKey(c) {
    return displayName(c)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Same person? Same UID, or (failing that) the same display name. */
  function sameContact(a, b) {
    if (a.uid && b.uid && a.uid === b.uid) return true;
    const ka = nameKey(a);
    return !!ka && ka === nameKey(b);
  }

  /** `[{ incomingIndex, existingIndex }]` for incoming cards already present. */
  function findDuplicates(existing, incoming) {
    const out = [];
    (incoming || []).forEach((c, incomingIndex) => {
      const existingIndex = (existing || []).findIndex((e) => sameContact(e, c));
      if (existingIndex >= 0) out.push({ incomingIndex, existingIndex });
    });
    return out;
  }

  /**
   * Merge `incoming` into `existing`. `mode` decides duplicates once for all:
   * 'skip' keeps the stored contact, 'overwrite' replaces it in place (keeping
   * its UID when the incoming card has none). New contacts are appended and get
   * a UID. Returns a new array plus counts; inputs are not mutated.
   */
  function merge(existing, incoming, mode) {
    const contacts = (existing || []).slice();
    let added = 0;
    let overwritten = 0;
    let skipped = 0;
    for (const raw of incoming || []) {
      const c = Object.assign({}, raw);
      const i = contacts.findIndex((e) => sameContact(e, c));
      if (i >= 0) {
        if (mode === 'overwrite') {
          if (!c.uid) c.uid = contacts[i].uid;
          contacts[i] = c;
          overwritten++;
        } else skipped++;
        continue;
      }
      if (!c.uid) c.uid = newUid();
      contacts.push(c);
      added++;
    }
    return { contacts, added, overwritten, skipped };
  }

  /** Error i18n key for a contact the user cannot save, or null. */
  function validate(c) {
    if (!displayName(c)) return 'contacts_err_empty';
    for (const e of c.emails || []) {
      if (e.value && !/^[^\s@]+@[^\s@]+$/.test(e.value)) return 'contacts_err_email';
    }
    return null;
  }

  /** `YYYY-MM-DD` for a date input, or '' when the BDAY has no full date. */
  function bdayToIso(bday) {
    const s = String(bday || '').trim();
    const m = /^(\d{4})-?(\d{2})-?(\d{2})(?:T.*)?$/.exec(s);
    return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
  }

  function isVcardPath(p) {
    return /\.(vcf|vcard)$/i.test(String(p || ''));
  }

  /** All vCard files among vault paths, sorted case-insensitively. */
  function vcardPathsFromList(paths) {
    return (paths || [])
      .filter((p) => typeof p === 'string' && isVcardPath(p))
      .filter((p) => !p.split('/').some((seg) => seg.startsWith('.')))
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }

  /** Safe `<name>.vcf` file name from free text (null when nothing usable). */
  function bookFilename(name) {
    const base = String(name || '')
      .trim()
      .replace(/\.(vcf|vcard)$/i, '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
      .replace(/^\.+/, '')
      .trim();
    return base ? base + '.vcf' : null;
  }

  /** First free path `dir/name.vcf`, `dir/name (2).vcf`, … not in `taken`. */
  function uniqueBookPath(dir, filename, taken) {
    const set = new Set((taken || []).map((x) => x.toLowerCase()));
    const stem = filename.replace(/\.vcf$/i, '');
    for (let i = 1; ; i++) {
      const p = dir + '/' + (i === 1 ? stem : stem + ' (' + i + ')') + '.vcf';
      if (!set.has(p.toLowerCase())) return p;
    }
  }

  function initials(c) {
    const words = displayName(c)
      .split(/\s+/)
      .filter((w) => /\p{L}|\p{N}/u.test(w));
    if (!words.length) return '?';
    const first = Array.from(words[0])[0];
    const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : '';
    return (first + last).toUpperCase();
  }

  return {
    VERSIONS,
    DEFAULT_VERSION,
    parse,
    serialize,
    serializeContact,
    unfold,
    parseLine,
    qpDecode,
    qpEncode,
    utf8Decode,
    emptyContact,
    displayName,
    initials,
    matches,
    filterSorted,
    sameContact,
    findDuplicates,
    merge,
    validate,
    bdayToIso,
    newUid,
    isVcardPath,
    vcardPathsFromList,
    bookFilename,
    uniqueBookPath,
  };
});
