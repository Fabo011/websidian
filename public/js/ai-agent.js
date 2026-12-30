'use strict';

/*
 * The AI agent loop. Runs entirely in the browser: the model sees only what the
 * tools hand it (decrypted locally), and every proposed change is confirmed by
 * the user before WOAiTools applies it.
 *
 * Exposes window.WOAiAgent.
 */
(function () {
  const U = window.WOAiUtil;
  const P = () => window.WOAiProviders;
  const T = () => window.WOAiTools;

  const MAX_STEPS = 12;
  // ~6k tokens: fits small local context windows (LM Studio loads 4096 by
  // default) together with the tool definitions and the reply.
  const HISTORY_CHARS = 24000;

  function createConversation() {
    // title/file/created are filled in once the chat is saved to AI/Chats.
    return { messages: [], allowAll: false, noTools: false, title: '', file: null, created: Date.now() };
  }

  function systemMessage(opts) {
    return {
      role: 'system',
      content: U.buildSystemPrompt({
        today: U.localDay(new Date()),
        lang: window.I18N ? window.I18N.lang : 'en',
        encrypted: opts.encrypted,
        webSearch: opts.webSearch,
      }) + (opts.instructions ? '\n\nThe user\'s own standing instructions (from AI/Instructions.md):\n' + opts.instructions : ''),
    };
  }

  function looksLikeToolsUnsupported(err) {
    const d = String((err && err.detail) || (err && err.message) || '').toLowerCase();
    return (
      err &&
      (err.status === 400 || err.status === 404 || err.status === 422 || err.status === 500) &&
      /tool|function/.test(d)
    );
  }

  /**
   * Send `userText` and run tool round-trips until the model answers.
   * `hooks`: onText(delta), onStep(), onToolStart(summary) -> id,
   * onToolEnd(id, result), confirm(action) -> Promise<bool>, onUsage(tokens).
   */
  async function run(conv, userText, opts, hooks) {
    const provider = opts.provider;
    const webSearch = Boolean(opts.webSearch);
    conv.messages.push({ role: 'user', content: userText });
    let totalTokens = 0;
    let nudged = false;
    let nudge = false;
    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        if (opts.signal && opts.signal.aborted) break;
        let messages = U.trimHistory(
          [systemMessage({ encrypted: opts.encrypted, webSearch, instructions: opts.instructions })].concat(
            conv.messages,
          ),
          HISTORY_CHARS,
        );
        if (nudge) {
          messages = messages.concat({
            role: 'user',
            content: 'Please give your final answer to my previous message now, based on the tool results above.',
          });
        }
        const tools = conv.noTools ? [] : U.toolsFor({ webSearch });
        if (hooks.onStep) hooks.onStep(step);
        let turn;
        try {
          turn = await P().chatStream({
            provider,
            messages,
            tools,
            signal: opts.signal,
            onText: hooks.onText,
            onReasoning: hooks.onReasoning,
          });
        } catch (err) {
          if (!conv.noTools && looksLikeToolsUnsupported(err)) {
            // Small local models often lack tool calling: degrade to plain chat.
            conv.noTools = true;
            if (hooks.onNotice) hooks.onNotice('ai_notice_no_tools');
            step--;
            continue;
          }
          throw err;
        }
        totalTokens += turn.usage && turn.usage.total_tokens
          ? turn.usage.total_tokens
          : U.estimateTokens(JSON.stringify(messages)) + U.estimateTokens(turn.content);

        if (!turn.toolCalls.length && !String(turn.content || '').trim()) {
          // The model thought but said nothing (common with small reasoning
          // models after a tool result). Ask once more for the answer, without
          // storing the nudge in the conversation.
          if (!nudged) {
            nudged = true;
            nudge = true;
            step--;
            continue;
          }
          return { ok: false, error: 'ai_err_empty', tokens: totalTokens };
        }
        nudge = false;
        const assistant = { role: 'assistant', content: turn.content || '' };
        if (turn.toolCalls.length) assistant.tool_calls = turn.toolCalls;
        conv.messages.push(assistant);
        if (!turn.toolCalls.length) return { ok: true, tokens: totalTokens };

        for (const call of turn.toolCalls) {
          if (opts.signal && opts.signal.aborted) break;
          const id = hooks.onToolStart
            ? hooks.onToolStart(T().describe(call.function.name, safeArgs(call)))
            : null;
          const res = await T().execute(call, {
            webEnabled: webSearch,
            confirm: async (action) => {
              if (conv.allowAll && !action.danger) return true;
              return hooks.confirm(action);
            },
          });
          if (hooks.onToolEnd) hooks.onToolEnd(id, res);
          conv.messages.push({ role: 'tool', tool_call_id: call.id, content: res.output });
        }
      }
      if (opts.signal && opts.signal.aborted) return { ok: false, aborted: true, tokens: totalTokens };
      return { ok: false, error: 'ai_err_steps', tokens: totalTokens };
    } catch (err) {
      if (err && err.name === 'AbortError') return { ok: false, aborted: true, tokens: totalTokens };
      return { ok: false, error: (err && err.code) || 'ai_err_http', detail: err && err.detail, tokens: totalTokens };
    }
  }

  function safeArgs(call) {
    try {
      return JSON.parse(call.function.arguments || '{}');
    } catch (e) {
      return {};
    }
  }

  /** One-shot completion without tools (used by the briefing). */
  async function complete(provider, system, user, signal) {
    const turn = await P().chatStream({
      provider,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      tools: [],
      signal,
    });
    return { text: turn.content, tokens: (turn.usage && turn.usage.total_tokens) || U.estimateTokens(system + user + turn.content) };
  }

  window.WOAiAgent = { createConversation, run, complete };
})();
