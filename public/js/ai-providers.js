'use strict';

/*
 * Model provider adapters for AI Mode. Every supported provider speaks the
 * OpenAI-compatible Chat Completions API (OpenRouter, Ollama, LM Studio, vLLM,
 * llama.cpp, Infomaniak, Mistral, Groq, …), so one streaming adapter covers
 * them all. Calls go straight from the browser to the provider; only when the
 * user ticks "route via server" (endpoints without CORS) do they pass through
 * websidian's relay, which stores and logs nothing.
 *
 * Exposes window.WOAiProviders.
 */
(function () {
  const U = window.WOAiUtil;

  class AiError extends Error {
    constructor(code, detail, status) {
      super(detail || code);
      this.code = code;
      this.detail = detail || '';
      this.status = status || 0;
    }
  }

  function headersFor(provider) {
    const h = { 'Content-Type': 'application/json' };
    if (provider.apiKey && provider.type !== 'server') h.Authorization = 'Bearer ' + provider.apiKey;
    if (provider.type === 'openrouter') {
      // OpenRouter attribution headers (optional, shown in their dashboard).
      h['HTTP-Referer'] = window.location.origin;
      h['X-Title'] = 'websidian';
    }
    return h;
  }

  async function errorFrom(res) {
    let detail = '';
    try {
      const text = await res.text();
      try {
        const j = JSON.parse(text);
        detail =
          (j.error && (j.error.message || j.error)) || j.message || text;
      } catch (e) {
        detail = text;
      }
    } catch (e) {
      /* ignore */
    }
    detail = U.truncateText(String(detail || ''), 300);
    if (res.status === 401 || res.status === 403) {
      return new AiError('ai_err_auth', detail, res.status);
    }
    if (res.status === 402) return new AiError('ai_err_credits', detail, 402);
    if (res.status === 429) return new AiError('ai_err_rate', detail, 429);
    if (U.isContextError(detail)) return new AiError('ai_err_context', detail, res.status);
    if (res.status === 404) return new AiError('ai_err_model', detail, 404);
    return new AiError('ai_err_http', detail || 'HTTP ' + res.status, res.status);
  }

  /** Low-level request: direct to the provider, or through the server relay. */
  async function send(provider, url, method, payload, signal) {
    try {
      if (provider.relay) {
        return await fetch('/api/ai/relay', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url,
            method,
            apiKey: provider.apiKey || undefined,
            payload: method === 'POST' ? payload : undefined,
          }),
          signal,
        });
      }
      return await fetch(url, {
        method,
        // The operator's model is same-origin and needs the session cookie;
        // never send websidian cookies to a third-party model host.
        credentials: provider.type === 'server' ? 'same-origin' : 'omit',
        headers: headersFor(provider),
        body: method === 'POST' ? JSON.stringify(payload) : undefined,
        signal,
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      // A CORS refusal and an unreachable host look identical from here.
      throw new AiError(
        provider.relay ? 'ai_err_network' : 'ai_err_cors',
        String((e && e.message) || ''),
      );
    }
  }

  /** List model ids; doubles as the "Test connection" probe. */
  async function listModels(provider, signal) {
    const { models } = U.providerEndpoints(provider);
    const res = await send(provider, models, 'GET', null, signal);
    if (!res.ok) throw await errorFrom(res);
    const data = await res.json().catch(() => null);
    const list = (data && (data.data || data.models)) || [];
    return list
      .map((m) => (typeof m === 'string' ? m : m && (m.id || m.name)))
      .filter(Boolean)
      .sort();
  }

  /**
   * Stream one assistant turn. Calls `onText(delta)` as text arrives and
   * resolves with {content, toolCalls, usage, finishReason}.
   */
  async function chatStream(opts) {
    const { provider, messages, tools, signal, onText, onReasoning } = opts;
    const { chat } = U.providerEndpoints(provider);
    const payload = { model: provider.model, messages, stream: true };
    if (tools && tools.length) payload.tools = tools;
    if (provider.type === 'openrouter') payload.stream_options = { include_usage: true };
    if (opts.temperature != null) payload.temperature = opts.temperature;

    const res = await send(provider, chat, 'POST', payload, signal);
    if (!res.ok) throw await errorFrom(res);

    let content = '';
    let reasoning = '';
    let toolCalls = [];
    let usage = null;
    let finishReason = null;
    const onChunk = (j) => {
      if (j.error) {
        const msg = String(j.error.message || j.message || j.error);
        throw new AiError(U.isContextError(msg) ? 'ai_err_context' : 'ai_err_http', U.truncateText(msg, 300));
      }
      if (j.usage) usage = j.usage;
      const choice = j.choices && j.choices[0];
      if (!choice) return;
      if (choice.finish_reason) finishReason = choice.finish_reason;
      const delta = choice.delta || choice.message || {};
      // Reasoning models (Qwen3, DeepSeek-R1, gpt-oss …) stream their thinking
      // separately; show it as progress, never as the answer.
      const think = delta.reasoning_content || delta.reasoning;
      if (typeof think === 'string' && think) {
        reasoning += think;
        if (onReasoning) onReasoning(think);
      }
      if (typeof delta.content === 'string' && delta.content) {
        content += delta.content;
        if (onText) onText(delta.content);
      }
      if (delta.tool_calls) toolCalls = U.mergeToolCallDeltas(toolCalls, delta.tool_calls);
    };

    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (type.includes('application/json')) {
      // A server that ignored `stream: true` and answered in one piece.
      onChunk(await res.json());
    } else {
      const parser = U.createSseParser(onChunk);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        parser.feed(dec.decode(value, { stream: true }));
      }
      parser.end();
    }
    toolCalls = toolCalls.filter((c) => c && c.function && c.function.name);
    if (!toolCalls.length && tools && tools.length) {
      // A tool call written as text (see extractInlineToolCalls).
      const fromContent = U.extractInlineToolCalls(content);
      const found = fromContent.calls.length ? fromContent : U.extractInlineToolCalls(reasoning);
      if (found.calls.length) {
        toolCalls = found.calls;
        if (fromContent.calls.length) content = fromContent.cleaned;
      }
    }
    content = U.stripThink(content);
    toolCalls.forEach((c, i) => {
      if (!c.id) c.id = 'call_' + Date.now().toString(36) + '_' + i;
    });
    return { content, reasoning, toolCalls, usage, finishReason };
  }

  /** Exchange an OpenRouter OAuth code (PKCE) for a user-controlled API key. */
  async function exchangeOpenRouterCode(code, verifier) {
    let res;
    try {
      res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          code_verifier: verifier,
          code_challenge_method: 'S256',
        }),
      });
    } catch (e) {
      throw new AiError('ai_err_network', String((e && e.message) || ''));
    }
    if (!res.ok) throw await errorFrom(res);
    const data = await res.json();
    if (!data || !data.key) throw new AiError('ai_err_auth', 'no key returned');
    return data.key;
  }

  /** Random PKCE verifier + its S256 challenge. */
  async function createPkce() {
    const bytes = new Uint8Array(48);
    window.crypto.getRandomValues(bytes);
    const verifier = U.base64UrlEncode(bytes);
    const digest = await window.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(verifier),
    );
    return { verifier, challenge: U.base64UrlEncode(new Uint8Array(digest)) };
  }

  window.WOAiProviders = {
    AiError,
    listModels,
    chatStream,
    exchangeOpenRouterCode,
    createPkce,
  };
})();
