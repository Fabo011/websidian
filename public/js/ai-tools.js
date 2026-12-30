'use strict';

/*
 * Tool executors for the AI agent. The model proposes a call, this file
 * validates it (paths, arguments), asks the user to confirm anything that
 * changes the vault, and runs it through WOAiVault. Results go back to the
 * model as JSON strings; errors are returned (not thrown) so the model can
 * recover, e.g. by searching for the right path.
 *
 * Exposes window.WOAiTools.
 */
(function () {
  const U = window.WOAiUtil;
  const V = () => window.WOAiVault;

  // Small enough for local models with a 4–8k context window.
  const RESULT_MAX = 8000;
  const READ_MAX = 6000;

  function result(obj) {
    return U.truncateText(JSON.stringify(obj), RESULT_MAX);
  }

  function fail(key, extra) {
    return { ok: false, output: result({ error: t(key), detail: extra || undefined }) };
  }

  /** Human-readable one-liner for the chat transcript. */
  function describe(name, args) {
    const a = args || {};
    switch (name) {
      case 'search_vault':
        return t('ai_tool_search', { query: a.query || '' });
      case 'read_note':
        return t('ai_tool_read', { path: a.path || '' });
      case 'list_folder':
        return t('ai_tool_list', { path: a.path || '/' });
      case 'create_note':
        return t('ai_tool_create', { path: a.path || '' });
      case 'edit_note':
        return t('ai_tool_edit', { path: a.path || '' });
      case 'create_folder':
        return t('ai_tool_mkdir', { path: a.path || '' });
      case 'rename_entry':
        return t('ai_tool_rename', { from: a.from || '', to: a.to || '' });
      case 'delete_entry':
        return t('ai_tool_delete', { path: a.path || '' });
      case 'web_search':
        return t('ai_tool_web', { query: a.query || '' });
      case 'fetch_url':
        return t('ai_tool_fetch', { url: a.url || '' });
      default:
        return name;
    }
  }

  function errText(e) {
    if (!e) return '';
    if (e.status === 409) return t('ai_err_conflict');
    return String(e.message || e);
  }

  /**
   * Run one tool call. `ctx.confirm(action)` resolves true/false and is only
   * called for vault changes; `ctx.webEnabled` gates the web tools.
   * Resolves {ok, output, summary}.
   */
  async function execute(call, ctx) {
    const name = call.function && call.function.name;
    const v = U.validateToolCall(name, call.function && call.function.arguments);
    const summary = describe(name, v.ok ? v.args : {});
    if (!v.ok) return Object.assign(fail(v.error), { summary });
    const args = v.args;
    if ((name === 'web_search' || name === 'fetch_url') && !ctx.webEnabled) {
      return Object.assign(fail('ai_err_web_off'), { summary });
    }
    let out;
    try {
      out = await run(name, args, ctx);
    } catch (e) {
      out = fail('ai_err_tool_failed', errText(e));
    }
    out.summary = summary;
    return out;
  }

  async function confirmOrDecline(ctx, action) {
    const ok = await ctx.confirm(action);
    return ok ? null : { ok: false, declined: true, output: result({ error: t('ai_declined') }) };
  }

  async function run(name, args, ctx) {
    const vault = V();
    switch (name) {
      case 'search_vault': {
        const hits = await vault.search(args.query, args.limit);
        return { ok: true, output: result({ results: hits }) };
      }
      case 'read_note': {
        const note = await vault.readNote(args.path);
        return {
          ok: true,
          output: result({
            path: note.path,
            truncated: note.truncated || note.text.length > READ_MAX,
            text: U.truncateText(note.text, READ_MAX),
          }),
          paths: [note.path],
        };
      }
      case 'list_folder': {
        const entries = await vault.listFolder(args.path);
        return { ok: true, output: result({ path: args.path, entries }) };
      }
      case 'create_note': {
        if (await vault.exists(args.path)) return fail('ai_err_exists');
        const declined = await confirmOrDecline(ctx, {
          tool: name,
          path: args.path,
          diff: U.compactDiff(U.lineDiff('', args.content), 1000),
        });
        if (declined) return declined;
        await vault.writeNote(args.path, args.content);
        return { ok: true, output: result({ created: args.path }), paths: [args.path] };
      }
      case 'edit_note': {
        const note = await vault.readNote(args.path);
        let next;
        if (args.content !== undefined) {
          next = args.content;
        } else {
          const r = U.applyFindReplace(note.fullText, args.find, args.replace);
          if (!r.ok) return fail(r.error);
          next = r.text;
        }
        if (next === note.fullText) return { ok: true, output: result({ unchanged: args.path }) };
        const declined = await confirmOrDecline(ctx, {
          tool: name,
          path: args.path,
          diff: U.compactDiff(U.lineDiff(note.fullText, next), 2),
        });
        if (declined) return declined;
        await vault.writeNote(args.path, next, note.version);
        return { ok: true, output: result({ edited: args.path }), paths: [args.path] };
      }
      case 'create_folder': {
        if (await vault.exists(args.path)) return fail('ai_err_exists');
        const declined = await confirmOrDecline(ctx, { tool: name, path: args.path });
        if (declined) return declined;
        await vault.createFolder(args.path);
        return { ok: true, output: result({ created: args.path }) };
      }
      case 'rename_entry': {
        if (!(await vault.exists(args.from))) return fail('ai_err_not_found');
        if (await vault.exists(args.to)) return fail('ai_err_exists');
        const declined = await confirmOrDecline(ctx, {
          tool: name,
          from: args.from,
          to: args.to,
        });
        if (declined) return declined;
        await vault.rename(args.from, args.to);
        return { ok: true, output: result({ renamed: args.from, to: args.to }), paths: [args.to] };
      }
      case 'delete_entry': {
        if (!(await vault.exists(args.path))) return fail('ai_err_not_found');
        const declined = await confirmOrDecline(ctx, { tool: name, path: args.path, danger: true });
        if (declined) return declined;
        await vault.remove(args.path);
        return { ok: true, output: result({ trashed: args.path }) };
      }
      case 'web_search': {
        const data = await api('POST', '/api/ai/search', { query: args.query, count: 6 });
        return { ok: true, output: result(data) };
      }
      case 'fetch_url': {
        const page = await api('POST', '/api/ai/fetch', { url: args.url });
        return { ok: true, output: result(page) };
      }
      default:
        return fail('ai_err_tool_unknown');
    }
  }

  window.WOAiTools = { execute, describe };
})();
