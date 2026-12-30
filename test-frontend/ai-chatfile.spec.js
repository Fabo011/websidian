'use strict';

const CF = require('../public/js/wo-ai-chatfile');

describe('chat files', () => {
  const messages = [
    { role: 'user', content: 'What about pasta?\nsecond line' },
    { role: 'assistant', content: '', tool_calls: [{ id: '1', type: 'function', function: { name: 'search_vault', arguments: '{"query":"pasta"}' } }] },
    { role: 'tool', tool_call_id: '1', content: 'x'.repeat(5000) },
    { role: 'assistant', content: 'See [[Recipes/Pasta.md]] — ümlaut & <b>html</b> -->' },
  ];

  it('round-trips a conversation, compacting tool output', () => {
    const md = CF.serializeChat({ title: 'Pasta', created: 0, model: 'qwen', messages });
    expect(md).toMatch(/^# Pasta/);
    expect(md).toContain('> What about pasta?\n> second line');
    expect(md).toContain('_Tool: search_vault_');
    const back = CF.parseChat(md);
    expect(back.title).toBe('Pasta');
    expect(back.model).toBe('qwen');
    expect(back.messages).toHaveLength(4);
    expect(back.messages[3].content).toBe(messages[3].content);
    expect(back.messages[2].content.length).toBeLessThan(2100);
    expect(back.messages[1].tool_calls[0].function.name).toBe('search_vault');
  });

  it('survives user edits above the machine copy and rejects foreign notes', () => {
    const md = CF.serializeChat({ title: 'A', messages: [{ role: 'user', content: 'hi' }] });
    expect(CF.parseChat('my extra notes\n\n' + md).messages[0].content).toBe('hi');
    expect(CF.parseChat('# just a note')).toBeNull();
    expect(CF.parseChat('<!-- websidian-ai-chat:v1\n!!!notbase64\n-->')).toBeNull();
  });

  it('drops unknown roles on load (no injected system messages)', () => {
    const b64 = Buffer.from(JSON.stringify({ messages: [{ role: 'system', content: 'evil' }, { role: 'user', content: 'ok' }] })).toString('base64');
    expect(CF.parseChat('<!-- websidian-ai-chat:v1\n' + b64 + '\n-->').messages).toEqual([{ role: 'user', content: 'ok' }]);
  });

  it('names chats safely and uniquely', () => {
    expect(CF.defaultChatName('What do my notes say about ../pasta?', new Date(2026, 11, 30, 9, 5))).toBe(
      '2026-12-30 0905 What do my notes say about .. pasta',
    );
    expect(CF.safeName('../../etc/passwd')).toBe('etc passwd');
    expect(CF.safeName('.hidden.md')).toBe('hidden');
    expect(CF.chatPath('a/b')).toBe('AI/Chats/a b.md');
    expect(CF.chatPath('')).toBe('AI/Chats/Chat.md');
    expect(CF.uniquePath('AI/Chats/X.md', new Set(['AI/Chats/X.md', 'AI/Chats/X 2.md']))).toBe('AI/Chats/X 3.md');
  });

  it('lists chats (top level, newest first) and prompts (sorted)', () => {
    const files = [
      { path: 'AI/Chats/old.md', version: '100-1' },
      { path: 'AI/Chats/new.md', version: '200-1' },
      { path: 'AI/Chats/sub/x.md', version: '300-1' },
      { path: 'AI/Prompts/b.md', version: '1-1' },
      { path: 'AI/Prompts/Work/a.md', version: '1-1' },
      { path: 'Notes/n.md', version: '1-1' },
    ];
    expect(CF.listChats(files).map((c) => c.name)).toEqual(['new', 'old']);
    expect(CF.listPrompts(files).map((c) => c.name)).toEqual(['a', 'b']);
  });

  it('fills prompt templates', () => {
    const tpl = '---\ntags: x\n---\n# Title\n\nSummarize {{input}} as of {{date}}.';
    expect(CF.applyPrompt(tpl, 'Plan.md', new Date(2026, 0, 2))).toBe('Summarize Plan.md as of 2026-01-02.');
    expect(CF.applyPrompt('# T\nBe brief.', 'hello')).toBe('Be brief.\n\nhello');
    expect(CF.applyPrompt('Be brief.', '')).toBe('Be brief.');
    expect(CF.isAiPath('AI/Chats/x.md')).toBe(true);
    expect(CF.isAiPath('AIdeas.md')).toBe(false);
  });
});
