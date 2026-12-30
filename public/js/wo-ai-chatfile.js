'use strict';

/*
 * Pure helpers for AI chats and prompts stored in the user's own vault:
 *
 *   AI/Chats/<name>.md     one file per chat (rename it freely)
 *   AI/Prompts/<name>.md   reusable prompts the user writes
 *   AI/Instructions.md     optional standing instructions for every chat
 *
 * A chat file is a readable markdown transcript followed by the machine copy
 * of the conversation (base64 JSON inside an HTML comment, invisible in the
 * preview), so it can be reopened exactly where it stopped. Like every note it
 * is encrypted or not according to the vault's own setting.
 *
 * Dual-mode: window.WOAiChatFile in the browser, module.exports under Jest.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.WOAiChatFile = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const AI_DIR = 'AI';
  const CHATS_DIR = 'AI/Chats';
  const PROMPTS_DIR = 'AI/Prompts';
  const INSTRUCTIONS_PATH = 'AI/Instructions.md';
  const MARK = 'websidian-ai-chat:v1';
  const TOOL_KEEP = 2000; // tool output kept per message when saving
  const NAME_MAX = 60;

  function utf8ToB64(str) {
    if (typeof TextEncoder === 'undefined' || typeof btoa !== 'function') {
      return Buffer.from(str, 'utf8').toString('base64');
    }
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  function b64ToUtf8(b64) {
    if (typeof TextDecoder === 'undefined' || typeof atob !== 'function') {
      return Buffer.from(b64, 'base64').toString('utf8');
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /** A file-name-safe chat name (no path separators, no leading dot). */
  function safeName(name) {
    const n = String(name || '')
      .replace(/[\u0000-\u001f\\/:*?"<>|#^[\]]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[.\s]+/, '')
      .replace(/\.md$/i, '')
      .trim();
    return n.slice(0, NAME_MAX).trim();
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  /** Default name: "2026-12-30 0912 What do my notes say about pasta". */
  function defaultChatName(firstMessage, date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const stamp = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + pad(d.getMinutes());
    const words = safeName(String(firstMessage || '').split('\n')[0]).slice(0, 40).trim();
    return safeName(words ? stamp + ' ' + words : stamp);
  }

  function chatPath(name) {
    return CHATS_DIR + '/' + (safeName(name) || 'Chat') + '.md';
  }

  /** Display name of a chat or prompt file: its file name without .md. */
  function nameFromPath(path) {
    const base = String(path || '').split('/').pop() || '';
    return base.replace(/\.md$/i, '');
  }

  /** Make `path` unique against `existing` (Set or array) by adding " 2", " 3"… */
  function uniquePath(path, existing) {
    const has = (p) => (existing instanceof Set ? existing.has(p) : (existing || []).includes(p));
    if (!has(path)) return path;
    const stem = path.replace(/\.md$/i, '');
    for (let i = 2; i < 1000; i++) {
      const p = stem + ' ' + i + '.md';
      if (!has(p)) return p;
    }
    return stem + ' ' + Date.now() + '.md';
  }

  /** Drop bulky tool output so a chat file stays small. */
  function compactMessages(messages) {
    return (messages || []).map((m) => {
      if (m.role === 'tool' && typeof m.content === 'string' && m.content.length > TOOL_KEEP) {
        return Object.assign({}, m, { content: m.content.slice(0, TOOL_KEEP) + '…' });
      }
      return m;
    });
  }

  function quote(text) {
    return String(text || '')
      .split('\n')
      .map((l) => '> ' + l)
      .join('\n');
  }

  /**
   * Serialize a chat to markdown. `labels` gives the translated speaker names
   * ({you, agent, tool}); `chat` is {title, created, model, messages}.
   */
  function serializeChat(chat, labels) {
    const L = Object.assign({ you: 'You', agent: 'Cat agent', tool: 'Tool' }, labels || {});
    const out = ['# ' + (chat.title || 'Chat'), ''];
    const meta = [];
    if (chat.model) meta.push(chat.model);
    if (chat.created) meta.push(new Date(chat.created).toISOString().slice(0, 16).replace('T', ' '));
    if (meta.length) out.push('_' + meta.join(' · ') + '_', '');
    for (const m of chat.messages || []) {
      if (m.role === 'user') {
        out.push('**' + L.you + ':**', '', quote(m.content), '');
      } else if (m.role === 'assistant') {
        if (m.content && m.content.trim()) out.push('**' + L.agent + ':**', '', m.content.trim(), '');
        for (const c of m.tool_calls || []) {
          out.push('_' + L.tool + ': ' + (c.function && c.function.name) + '_', '');
        }
      }
    }
    const machine = {
      v: 1,
      title: chat.title || '',
      created: chat.created || Date.now(),
      model: chat.model || '',
      messages: compactMessages(chat.messages),
    };
    out.push('<!-- ' + MARK, utf8ToB64(JSON.stringify(machine)), '-->', '');
    return out.join('\n');
  }

  /** Parse a chat file; returns null when it has no machine copy. */
  function parseChat(text) {
    const src = String(text || '');
    const at = src.lastIndexOf('<!-- ' + MARK);
    if (at < 0) return null;
    const end = src.indexOf('-->', at);
    if (end < 0) return null;
    const b64 = src.slice(at + MARK.length + 5, end).replace(/\s+/g, '');
    try {
      const data = JSON.parse(b64ToUtf8(b64));
      if (!data || !Array.isArray(data.messages)) return null;
      const messages = data.messages.filter(
        (m) => m && ['user', 'assistant', 'tool'].includes(m.role),
      );
      return {
        title: String(data.title || ''),
        created: Number(data.created) || Date.now(),
        model: String(data.model || ''),
        messages,
      };
    } catch (e) {
      return null;
    }
  }

  /** Chat files from an /api/files listing, newest first. */
  function listChats(files) {
    return (files || [])
      .filter((f) => f.path.startsWith(CHATS_DIR + '/') && /\.md$/i.test(f.path) && !f.path.slice(CHATS_DIR.length + 1).includes('/'))
      .map((f) => ({ path: f.path, name: nameFromPath(f.path), mtime: Number(String(f.version || '').split('-')[0]) || 0 }))
      .sort((a, b) => b.mtime - a.mtime);
  }

  /** Prompt files (any depth under AI/Prompts), sorted by name. */
  function listPrompts(files) {
    return (files || [])
      .filter((f) => f.path.startsWith(PROMPTS_DIR + '/') && /\.md$/i.test(f.path))
      .map((f) => ({ path: f.path, name: nameFromPath(f.path) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Prompt text without YAML front matter or a leading "# Title" line. */
  function promptBody(text) {
    let s = String(text || '').replace(/^\uFEFF/, '');
    s = s.replace(/^---\n[\s\S]*?\n---\n?/, '');
    s = s.replace(/^\s*#\s+[^\n]*\n/, '');
    return s.trim();
  }

  /**
   * Fill a prompt template. `{{input}}` takes what the user already typed,
   * `{{date}}` today's date; without `{{input}}` the typed text is appended.
   */
  function applyPrompt(template, typed, date) {
    const body = promptBody(template);
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const day = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const input = String(typed || '').trim();
    let out = body.split('{{date}}').join(day);
    if (out.includes('{{input}}')) return out.split('{{input}}').join(input).trim();
    return input ? out + '\n\n' + input : out;
  }

  /** Whether a path belongs to websidian's AI folder (kept out of search). */
  function isAiPath(path) {
    return path === AI_DIR || String(path || '').startsWith(AI_DIR + '/');
  }

  return {
    AI_DIR,
    CHATS_DIR,
    PROMPTS_DIR,
    INSTRUCTIONS_PATH,
    safeName,
    defaultChatName,
    chatPath,
    nameFromPath,
    uniquePath,
    serializeChat,
    parseChat,
    listChats,
    listPrompts,
    promptBody,
    applyPrompt,
    isAiPath,
  };
});
