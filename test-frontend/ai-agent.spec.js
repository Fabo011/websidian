'use strict';

// The agent and tool executors are classic browser scripts that read globals
// (`t`, `api`) and sibling modules on `window`. Wire minimal fakes, then load.
global.t = (key, vars) => key + (vars ? JSON.stringify(vars) : '');
global.api = jest.fn();
window.WOAiUtil = require('../public/js/wo-ai-util');

const vault = {
  search: jest.fn(),
  readNote: jest.fn(),
  listFolder: jest.fn(),
  exists: jest.fn(),
  writeNote: jest.fn(),
  createFolder: jest.fn(),
  rename: jest.fn(),
  remove: jest.fn(),
};
window.WOAiVault = vault;
const turns = [];
window.WOAiProviders = {
  chatStream: jest.fn(async (opts) => {
    const next = turns.shift();
    if (next instanceof Error) throw next;
    if (next.content && opts.onText) opts.onText(next.content);
    return { content: next.content || '', toolCalls: next.toolCalls || [], usage: { total_tokens: 10 } };
  }),
};
require('../public/js/ai-tools.js');
require('../public/js/ai-agent.js');
const A = window.WOAiAgent;

const call = (id, name, args) => ({
  id,
  type: 'function',
  function: { name, arguments: JSON.stringify(args) },
});

const provider = { type: 'openai', baseUrl: 'http://x/v1', model: 'm', tested: true };

function hooks(confirmAnswer) {
  return {
    onText: jest.fn(),
    onToolStart: jest.fn(() => 'step'),
    onToolEnd: jest.fn(),
    onNotice: jest.fn(),
    confirm: jest.fn(async () => confirmAnswer),
  };
}

beforeEach(() => {
  turns.length = 0;
  jest.clearAllMocks();
});

describe('agent loop', () => {
  it('runs a read tool, feeds the result back and returns the answer', async () => {
    vault.readNote.mockResolvedValue({ path: 'a.md', text: 'hello', fullText: 'hello', version: 'v1', truncated: false });
    turns.push({ toolCalls: [call('c1', 'read_note', { path: 'a.md' })] }, { content: 'It says hello.' });
    const conv = A.createConversation();
    const h = hooks(true);
    const res = await A.run(conv, 'what is in a?', { provider }, h);
    expect(res).toEqual({ ok: true, tokens: 20 });
    expect(conv.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
    expect(JSON.parse(conv.messages[2].content).text).toBe('hello');
    expect(conv.messages[2].tool_call_id).toBe('c1');
    expect(h.confirm).not.toHaveBeenCalled();
    expect(h.onText).toHaveBeenCalledWith('It says hello.');
    // The system prompt is prepended on every call, never stored in history.
    const sent = window.WOAiProviders.chatStream.mock.calls[0][0].messages;
    expect(sent[0].role).toBe('system');
  });

  it('never writes when the user declines an edit', async () => {
    vault.readNote.mockResolvedValue({ path: 'a.md', text: 'old', fullText: 'old', version: 'v1' });
    turns.push({ toolCalls: [call('c1', 'edit_note', { path: 'a.md', content: 'new' })] }, { content: 'ok' });
    const conv = A.createConversation();
    const h = hooks(false);
    await A.run(conv, 'change it', { provider }, h);
    expect(h.confirm).toHaveBeenCalledWith(expect.objectContaining({ tool: 'edit_note', path: 'a.md' }));
    expect(vault.writeNote).not.toHaveBeenCalled();
    expect(conv.messages[2].content).toContain('ai_declined');
  });

  it('writes with the version it read, so concurrent edits are detected', async () => {
    vault.readNote.mockResolvedValue({ path: 'a.md', text: 'a b', fullText: 'a b', version: 'v7' });
    turns.push({ toolCalls: [call('c1', 'edit_note', { path: 'a.md', find: 'b', replace: 'c' })] }, { content: 'done' });
    await A.run(A.createConversation(), 'edit', { provider }, hooks(true));
    expect(vault.writeNote).toHaveBeenCalledWith('a.md', 'a c', 'v7');
  });

  it('"allow all" skips confirmations except for deletes', async () => {
    vault.exists.mockImplementation(async (p) => p === 'old.md' || p === 'gone.md');
    turns.push(
      {
        toolCalls: [
          call('c1', 'rename_entry', { from: 'old.md', to: 'new.md' }),
          call('c2', 'delete_entry', { path: 'gone.md' }),
        ],
      },
      { content: 'done' },
    );
    const conv = A.createConversation();
    conv.allowAll = true;
    const h = hooks(true);
    await A.run(conv, 'tidy', { provider }, h);
    expect(vault.rename).toHaveBeenCalledWith('old.md', 'new.md');
    expect(h.confirm).toHaveBeenCalledTimes(1);
    expect(h.confirm.mock.calls[0][0]).toEqual(expect.objectContaining({ tool: 'delete_entry', danger: true }));
    expect(vault.remove).toHaveBeenCalledWith('gone.md');
  });

  it('refuses paths outside the vault without asking', async () => {
    turns.push({ toolCalls: [call('c1', 'read_note', { path: '../../etc/passwd' })] }, { content: 'no' });
    const conv = A.createConversation();
    const h = hooks(true);
    await A.run(conv, 'x', { provider }, h);
    expect(vault.readNote).not.toHaveBeenCalled();
    expect(conv.messages[2].content).toContain('ai_err_path');
  });

  it('blocks web tools when web search is off', async () => {
    turns.push({ toolCalls: [call('c1', 'web_search', { query: 'x' })] }, { content: 'ok' });
    const conv = A.createConversation();
    await A.run(conv, 'x', { provider, webSearch: false }, hooks(true));
    expect(global.api).not.toHaveBeenCalled();
    expect(conv.messages[2].content).toContain('ai_err_web_off');
  });

  it('falls back to plain chat when the model rejects tools', async () => {
    const err = new Error('bad');
    err.status = 400;
    err.detail = 'this model does not support tools';
    turns.push(err, { content: 'plain answer' });
    const conv = A.createConversation();
    const h = hooks(true);
    const res = await A.run(conv, 'hi', { provider }, h);
    expect(res.ok).toBe(true);
    expect(conv.noTools).toBe(true);
    expect(h.onNotice).toHaveBeenCalledWith('ai_notice_no_tools');
    expect(window.WOAiProviders.chatStream.mock.calls[1][0].tools).toEqual([]);
  });

  it('asks once more when the model thinks but answers nothing', async () => {
    turns.push({ content: '' }, { content: 'Here you go.' });
    const conv = A.createConversation();
    const res = await A.run(conv, 'hi', { provider }, hooks(true));
    expect(res.ok).toBe(true);
    const second = window.WOAiProviders.chatStream.mock.calls[1][0].messages;
    expect(second[second.length - 1].role).toBe('user');
    // The nudge is not stored in the conversation.
    expect(conv.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('gives up with ai_err_empty after a second empty answer', async () => {
    turns.push({ content: '' }, { content: '  ' });
    const res = await A.run(A.createConversation(), 'hi', { provider }, hooks(true));
    expect(res.error).toBe('ai_err_empty');
  });

  it('adds AI/Instructions.md to the system prompt', async () => {
    turns.push({ content: 'ok' });
    await A.run(A.createConversation(), 'hi', { provider, instructions: 'Always answer in haiku.' }, hooks(true));
    const sys = window.WOAiProviders.chatStream.mock.calls[0][0].messages[0];
    expect(sys.content).toContain('Always answer in haiku.');
  });

  it('reports provider errors by code', async () => {
    const err = new Error('nope');
    err.code = 'ai_err_auth';
    err.status = 401;
    turns.push(err);
    const res = await A.run(A.createConversation(), 'hi', { provider }, hooks(true));
    expect(res).toEqual(expect.objectContaining({ ok: false, error: 'ai_err_auth' }));
  });
});

describe('i18n-ai', () => {
  it('defines every AI string in every language', () => {
    let entries = null;
    window.I18N = { extend: (e) => (entries = e) };
    jest.isolateModules(() => require('../public/js/i18n-ai.js'));
    const en = Object.keys(entries.en).sort();
    const de = Object.keys(entries.de).sort();
    expect(de).toEqual(en);
    for (const k of en) {
      expect(entries.de[k]).toBeTruthy();
      // Placeholders must match so no language drops a value.
      const ph = (s) => (s.match(/\{[a-z]+\}/g) || []).sort();
      expect(ph(entries.de[k])).toEqual(ph(entries.en[k]));
    }
  });
});
