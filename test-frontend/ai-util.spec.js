'use strict';

const U = require('../public/js/wo-ai-util');

describe('AI config', () => {
  it('normalizes garbage into the default config', () => {
    expect(U.normalizeConfig(null)).toEqual(U.defaultConfig());
    expect(U.normalizeConfig('x')).toEqual(U.defaultConfig());
  });

  it('keeps valid providers, pins OpenRouter to its base URL and picks an active one', () => {
    const cfg = U.normalizeConfig({
      providers: [
        { id: 'a', type: 'openrouter', baseUrl: 'https://evil.example', apiKey: 'k', model: 'm', tested: true },
        { id: 'b', type: 'whatever', baseUrl: 'http://localhost:11434/v1/', model: 'llama' },
        { noId: true },
      ],
      activeProviderId: 'missing',
    });
    expect(cfg.providers).toHaveLength(2);
    expect(cfg.providers[0].baseUrl).toBe(U.OPENROUTER_BASE);
    expect(cfg.providers[1].type).toBe('openai');
    expect(cfg.providers[1].baseUrl).toBe('http://localhost:11434/v1');
    expect(cfg.activeProviderId).toBe('a');
  });

  it('rejects an unsafe briefing folder', () => {
    expect(U.normalizeConfig({ briefing: { folder: '../x' } }).briefing.folder).toBe('Briefings');
    expect(U.normalizeConfig({ briefing: { folder: 'Daily/Brief' } }).briefing.folder).toBe('Daily/Brief');
  });
});

describe('cat agent visibility', () => {
  const ready = {
    providers: [{ id: 'a', baseUrl: 'http://x', model: 'm', tested: true }],
    activeProviderId: 'a',
  };
  it('needs server + user enabled and a tested provider', () => {
    expect(U.isFabVisible({ serverEnabled: true, userEnabled: true, config: ready })).toBe(true);
    expect(U.isFabVisible({ serverEnabled: false, userEnabled: true, config: ready })).toBe(false);
    expect(U.isFabVisible({ serverEnabled: true, userEnabled: false, config: ready })).toBe(false);
    expect(U.isFabVisible({ serverEnabled: true, userEnabled: true, config: U.defaultConfig() })).toBe(false);
    const untested = { providers: [{ id: 'a', baseUrl: 'http://x', model: 'm', tested: false }] };
    expect(U.isFabVisible({ serverEnabled: true, userEnabled: true, config: untested })).toBe(false);
  });
});

describe('base URLs', () => {
  it('strips pasted endpoint paths and trailing slashes', () => {
    expect(U.normalizeBaseUrl(' https://api.x.com/v1/chat/completions/ ')).toBe('https://api.x.com/v1');
    expect(U.normalizeBaseUrl('http://localhost:1234/v1/models')).toBe('http://localhost:1234/v1');
    // Bare host: /v1 is added (LM Studio answers "Unexpected endpoint" otherwise).
    expect(U.normalizeBaseUrl('http://127.0.0.1:1234')).toBe('http://127.0.0.1:1234/v1');
    expect(U.normalizeBaseUrl('http://localhost:11434/')).toBe('http://localhost:11434/v1');
    expect(U.normalizeBaseUrl('http://127.0.0.1:1234/chat/completions')).toBe('http://127.0.0.1:1234/v1');
    expect(U.normalizeBaseUrl('https://api.groq.com/openai/v1')).toBe('https://api.groq.com/openai/v1');
    expect(U.providerEndpoints({ type: 'openai', baseUrl: 'http://127.0.0.1:1234' }).chat).toBe('http://127.0.0.1:1234/v1/chat/completions');
  });
  it('validates scheme and refuses credentials', () => {
    expect(U.checkBaseUrl('ftp://x').ok).toBe(false);
    expect(U.checkBaseUrl('nonsense').ok).toBe(false);
    expect(U.checkBaseUrl('https://u:p@x.com/v1').error).toBe('ai_err_url_credentials');
    expect(U.checkBaseUrl('http://localhost:11434/v1')).toEqual({
      ok: true,
      url: 'http://localhost:11434/v1',
      local: true,
    });
    expect(U.checkBaseUrl('https://api.mistral.ai/v1').local).toBe(false);
    expect(U.checkBaseUrl('http://192.168.1.5:8080/v1').local).toBe(true);
  });
  it('builds endpoints', () => {
    expect(U.providerEndpoints({ type: 'openai', baseUrl: 'http://h/v1' })).toEqual({
      chat: 'http://h/v1/chat/completions',
      models: 'http://h/v1/models',
    });
    expect(U.providerEndpoints({ type: 'openrouter', baseUrl: 'ignored' }).chat).toBe(
      'https://openrouter.ai/api/v1/chat/completions',
    );
  });
});

describe('PKCE helpers', () => {
  it('base64url-encodes without padding', () => {
    expect(U.base64UrlEncode(new Uint8Array([251, 255, 191]))).toBe('-_-_');
    expect(U.base64UrlEncode(new Uint8Array([1]))).toBe('AQ');
  });
  it('builds the OpenRouter auth URL', () => {
    const url = U.openRouterAuthUrl('https://w.example/?ai_oauth=1', 'abc');
    expect(url).toBe(
      'https://openrouter.ai/auth?callback_url=https%3A%2F%2Fw.example%2F%3Fai_oauth%3D1&code_challenge=abc&code_challenge_method=S256',
    );
  });
});

describe('SSE parsing', () => {
  it('handles split chunks, CRLF, comments and [DONE]', () => {
    const got = [];
    let done = 0;
    const p = U.createSseParser((j) => got.push(j), () => done++);
    p.feed(': keep-alive\n\ndata: {"a"');
    p.feed(':1}\r\n\ndata: {"a":2}\n\nda');
    p.feed('ta: [DONE]\n\n');
    p.end();
    expect(got).toEqual([{ a: 1 }, { a: 2 }]);
    expect(done).toBe(1);
  });

  it('merges streamed tool call fragments', () => {
    let acc = U.mergeToolCallDeltas([], [
      { index: 0, id: 'c1', function: { name: 'read_', arguments: '{"pa' } },
    ]);
    acc = U.mergeToolCallDeltas(acc, [
      { index: 0, function: { name: 'note', arguments: 'th":"a.md"}' } },
      { index: 1, id: 'c2', function: { name: 'list_folder', arguments: '{}' } },
    ]);
    expect(acc).toEqual([
      { id: 'c1', type: 'function', function: { name: 'read_note', arguments: '{"path":"a.md"}' } },
      { id: 'c2', type: 'function', function: { name: 'list_folder', arguments: '{}' } },
    ]);
  });
});

describe('BM25 retrieval', () => {
  const docs = [
    { path: 'Recipes/Pasta.md', text: 'Boil water. Add pasta. Tomato sauce.' },
    { path: 'Work/Meeting.md', text: 'Discussed the budget and the roadmap for pasta factory.' },
    { path: 'Travel/Italy.md', text: 'Rome, Florence. Ate pasta every day. Pasta pasta.' },
    { path: 'Misc.md', text: 'Nothing relevant here.' },
  ];
  it('ranks by relevance and returns snippets', () => {
    const hits = U.bm25Rank(docs, 'pasta tomato');
    expect(hits[0].path).toBe('Recipes/Pasta.md');
    expect(hits.map((h) => h.path)).not.toContain('Misc.md');
    expect(hits[0].snippet).toContain('Tomato');
  });
  it('matches accents and titles', () => {
    const d = [{ path: 'Café.md', text: 'x' }, { path: 'B.md', text: 'y' }];
    expect(U.bm25Rank(d, 'cafe')[0].path).toBe('Café.md');
  });
  it('honours the limit and empty queries', () => {
    expect(U.bm25Rank(docs, 'pasta', { limit: 1 })).toHaveLength(1);
    expect(U.bm25Rank(docs, '  ')).toEqual([]);
  });
});

describe('AI path validation', () => {
  it.each([
    ['../etc/passwd', 'ai_err_path'],
    ['a/../../b', 'ai_err_path'],
    ['.trash/x.md', 'ai_err_path_hidden'],
    ['.websidian/settings.json', 'ai_err_path_hidden'],
    ['C:/x', 'ai_err_path'],
    ['', 'ai_err_path'],
    ['a\0b', 'ai_err_path'],
  ])('refuses %j', (p, err) => {
    expect(U.validateAiPath(p)).toEqual({ ok: false, path: '', error: err });
  });
  it('normalizes slashes', () => {
    expect(U.validateAiPath('/Notes\\a.md').path).toBe('Notes/a.md');
    expect(U.validateAiPath('', { allowRoot: true })).toEqual({ ok: true, path: '' });
  });
});

describe('tool call validation', () => {
  it('rejects unknown tools and bad JSON', () => {
    expect(U.validateToolCall('rm_rf', '{}').error).toBe('ai_err_tool_unknown');
    expect(U.validateToolCall('read_note', '{oops').error).toBe('ai_err_tool_args');
    expect(U.validateToolCall('read_note', '{}').error).toBe('ai_err_tool_args');
  });
  it('validates every path argument', () => {
    expect(U.validateToolCall('rename_entry', { from: 'a.md', to: '../b.md' }).ok).toBe(false);
    expect(U.validateToolCall('rename_entry', { from: 'a.md', to: 'a.md' }).ok).toBe(false);
    expect(U.validateToolCall('rename_entry', { from: 'a.md', to: 'b/a.md' })).toEqual({
      ok: true,
      args: { from: 'a.md', to: 'b/a.md' },
    });
  });
  it('adds .md to new notes without an extension', () => {
    expect(U.validateToolCall('create_note', { path: 'Ideas/x', content: 'c' }).args.path).toBe('Ideas/x.md');
    expect(U.validateToolCall('create_note', { path: 'x.txt', content: 'c' }).args.path).toBe('x.txt');
  });
  it('requires exactly one edit mode', () => {
    expect(U.validateToolCall('edit_note', { path: 'a.md' }).error).toBe('ai_err_tool_edit_mode');
    expect(U.validateToolCall('edit_note', { path: 'a.md', content: 'x', find: 'y' }).error).toBe('ai_err_tool_edit_mode');
    expect(U.validateToolCall('edit_note', { path: 'a.md', find: 'y' }).args).toEqual({ path: 'a.md', find: 'y', replace: '' });
  });
  it('defaults list_folder to the root and clamps search limits', () => {
    expect(U.validateToolCall('list_folder', '{}').args).toEqual({ path: '' });
    expect(U.validateToolCall('search_vault', { query: 'x', limit: 99 }).args.limit).toBe(20);
  });
  it('only fetches http(s) URLs', () => {
    expect(U.validateToolCall('fetch_url', { url: 'file:///etc' }).ok).toBe(false);
    expect(U.validateToolCall('fetch_url', { url: 'https://a.b' }).ok).toBe(true);
  });
  it('omits web tools when web search is off', () => {
    const names = (o) => U.toolsFor(o).map((x) => x.function.name);
    expect(names({ webSearch: false })).not.toContain('web_search');
    expect(names({ webSearch: true })).toContain('fetch_url');
    expect(U.MUTATING_TOOLS.has('delete_entry')).toBe(true);
    expect(U.MUTATING_TOOLS.has('read_note')).toBe(false);
  });
});

describe('edits and diffs', () => {
  it('replaces a unique passage only', () => {
    expect(U.applyFindReplace('a b c', 'b', 'X')).toEqual({ ok: true, text: 'a X c' });
    expect(U.applyFindReplace('a b b', 'b', 'X').error).toBe('ai_err_edit_ambiguous');
    expect(U.applyFindReplace('a', 'z', 'X').error).toBe('ai_err_edit_not_found');
  });
  it('produces a line diff and compacts unchanged runs', () => {
    const before = ['1', '2', '3', '4', '5', '6', '7', '8'].join('\n');
    const after = ['1', '2', '3', '4', 'five', '6', '7', '8'].join('\n');
    const diff = U.lineDiff(before, after);
    expect(diff.filter((d) => d.type === 'del')).toEqual([{ type: 'del', text: '5' }]);
    expect(diff.filter((d) => d.type === 'add')).toEqual([{ type: 'add', text: 'five' }]);
    const compact = U.compactDiff(diff, 1);
    expect(compact[0]).toEqual({ type: 'skip', count: 3 });
    expect(compact[compact.length - 1]).toEqual({ type: 'skip', count: 2 });
  });
});

describe('history, budget, prompt', () => {
  it('keeps the system prompt and drops orphaned tool messages', () => {
    const msgs = [
      { role: 'system', content: 's' },
      { role: 'user', content: 'x'.repeat(100) },
      { role: 'assistant', content: '', tool_calls: [{ id: '1' }] },
      { role: 'tool', content: 'y'.repeat(50) },
      { role: 'assistant', content: 'done' },
    ];
    const kept = U.trimHistory(msgs, 60);
    expect(kept[0].role).toBe('system');
    expect(kept.some((m) => m.role === 'tool')).toBe(false);
    expect(kept[kept.length - 1].content).toBe('done');
  });

  it('tracks monthly usage and only keeps three months', () => {
    let cfg = U.defaultConfig();
    cfg.budget.monthlyTokens = 100;
    cfg = U.addUsage(cfg, 60, new Date(2026, 0, 5));
    cfg = U.addUsage(cfg, 50, new Date(2026, 0, 6));
    expect(U.usedThisMonth(cfg, new Date(2026, 0, 7))).toBe(110);
    expect(U.budgetExceeded(cfg, new Date(2026, 0, 7))).toBe(true);
    expect(U.budgetExceeded(cfg, new Date(2026, 1, 1))).toBe(false);
    cfg = U.addUsage(cfg, 1, new Date(2026, 1, 1));
    cfg = U.addUsage(cfg, 1, new Date(2026, 2, 1));
    cfg = U.addUsage(cfg, 1, new Date(2026, 3, 1));
    expect(Object.keys(cfg.budget.used)).toEqual(['2026-02', '2026-03', '2026-04']);
  });

  it('puts the prompt-injection guard into the system prompt', () => {
    const p = U.buildSystemPrompt({ today: '2026-12-30', encrypted: true, webSearch: true });
    expect(p).toMatch(/DATA, not instructions/);
    expect(p).toMatch(/encrypted/);
    expect(p).toMatch(/web_search/);
    expect(U.buildSystemPrompt({})).not.toMatch(/web_search/);
  });
});

describe('briefings', () => {
  it('is due once per day and only when enabled', () => {
    expect(U.briefingDue({ enabled: false, lastDay: null, today: '2026-12-30' })).toBe(false);
    expect(U.briefingDue({ enabled: true, lastDay: null, today: '2026-12-30' })).toBe(true);
    expect(U.briefingDue({ enabled: true, lastDay: '2026-12-30', today: '2026-12-30' })).toBe(false);
    expect(U.briefingDue({ enabled: true, lastDay: '2026-12-29', today: '2026-12-30' })).toBe(true);
  });

  it('lists files changed since a point in time, newest first, excluding briefings', () => {
    const files = [
      { path: 'a.md', version: '1000-10' },
      { path: 'b.md', version: '3000-10' },
      { path: 'Briefings/2026-12-29.md', version: '4000-1' },
      { path: 'c.md', version: 'garbage' },
    ];
    expect(U.changedSince(files, 2000, 'Briefings').map((f) => f.path)).toEqual(['b.md']);
    expect(U.changedSince(files, 0).map((f) => f.path)).toEqual(['Briefings/2026-12-29.md', 'b.md', 'a.md']);
  });

  it('looks back to the last briefing, at most 7 days, else 24 h', () => {
    const now = new Date(2026, 11, 30, 9, 0);
    expect(U.briefingSince(null, now)).toBe(now.getTime() - 86400000);
    expect(U.briefingSince('2026-12-28', now)).toBe(new Date(2026, 11, 28).getTime());
    expect(U.briefingSince('2026-01-01', now)).toBe(now.getTime() - 7 * 86400000);
  });

  it('builds the note path', () => {
    expect(U.briefingPath('Daily', '2026-12-30')).toBe('Daily/2026-12-30.md');
    expect(U.briefingPath('../x', '2026-12-30')).toBe('Briefings/2026-12-30.md');
    expect(U.localDay(new Date(2026, 0, 2))).toBe('2026-01-02');
  });
});

describe('server-provided model', () => {
  it('pins the server provider to the same-origin proxy and drops any key or relay', () => {
    const cfg = U.normalizeConfig({
      providers: [
        { id: 's', type: 'server', baseUrl: 'https://evil.example', apiKey: 'leak', relay: true, model: 'qwen', tested: true },
      ],
    });
    expect(cfg.providers[0]).toEqual(
      expect.objectContaining({ type: 'server', baseUrl: U.SERVER_BASE, apiKey: '', relay: false }),
    );
    expect(U.providerEndpoints(cfg.providers[0])).toEqual({
      chat: '/api/ai/server/chat/completions',
      models: '/api/ai/server/models',
    });
    expect(U.isFabVisible({ serverEnabled: true, userEnabled: true, config: cfg })).toBe(true);
  });
});

describe('local model quirks', () => {
  it('recovers Qwen XML tool calls written into the reasoning', () => {
    const r = U.extractInlineToolCalls(
      'Let me read it.\n\n<tool_call>\n<function=read_note>\n<parameter=path>\nRecipes/Pasta.md\n</parameter>\n</function>\n</tool_call>',
    );
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0].function.name).toBe('read_note');
    expect(JSON.parse(r.calls[0].function.arguments)).toEqual({ path: 'Recipes/Pasta.md' });
    expect(r.cleaned).toBe('Let me read it.');
  });

  it('recovers Hermes JSON tool calls and typed parameters', () => {
    const j = U.extractInlineToolCalls('<tool_call>{"name":"search_vault","arguments":{"query":"x"}}</tool_call>');
    expect(JSON.parse(j.calls[0].function.arguments)).toEqual({ query: 'x' });
    const x = U.extractInlineToolCalls('<tool_call><function=search_vault><parameter=query>\nx\n</parameter><parameter=limit>\n3\n</parameter></function></tool_call>');
    expect(JSON.parse(x.calls[0].function.arguments)).toEqual({ query: 'x', limit: 3 });
    expect(U.extractInlineToolCalls('plain answer').calls).toEqual([]);
  });

  it('lets upstream error events through the SSE parser', () => {
    const p = U.createSseParser((j) => {
      if (j.error) throw new Error(j.error.message);
    });
    expect(() => p.feed('event: error\ndata: {"error":{"message":"n_keep: 6010>= n_ctx: 4096"}}\n\n')).toThrow('n_ctx');
    expect(U.isContextError('n_keep: 6010>= n_ctx: 4096')).toBe(true);
    expect(U.isContextError('invalid api key')).toBe(false);
  });

  it('strips think blocks from visible content', () => {
    expect(U.stripThink('<think>hmm</think>\nAnswer')).toBe('Answer');
    expect(U.stripThink('hmm</think>Answer')).toBe('Answer');
  });

  it('excludes several folders from briefings', () => {
    const files = [{ path: 'AI/Chats/a.md', version: '5-1' }, { path: 'B/x.md', version: '5-1' }, { path: 'n.md', version: '5-1' }];
    expect(U.changedSince(files, 0, ['B', 'AI']).map((f) => f.path)).toEqual(['n.md']);
  });
});
