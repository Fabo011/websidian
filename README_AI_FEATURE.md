# AI Mode — technical overview

AI Mode adds a chat agent (the "cat agent") that can answer questions about the
vault and create, edit, rename and trash notes. The user chooses the model.

**Core design rule:** the agent runs **in the browser**. The browser is the only
place that can decrypt the vault (zero-knowledge E2E encryption, see
`public/js/crypto.js`), so the agent works the same for encrypted and
unencrypted vaults and the server never needs the vault key.

```
 Browser                                                      Server (NestJS)
 ┌──────────────────────────────────────────────┐            ┌──────────────────────────┐
 │ ai-chat-ui ── ai-agent ── ai-providers ──────┼──direct───▶│ (not involved)           │──▶ model (local / cloud)
 │                  │            └── server ────┼──/api/ai──▶│ server model proxy       │──▶ operator model
 │                  │                └── relay ─┼──/api/ai──▶│ relay (opt-in, CORS-less)│──▶ cloud model
 │              ai-tools ── ai-vault ── app.js  │            │                          │
 │                  │      (decrypt/encrypt,    │──/api/*───▶│ vault API (ciphertext)   │
 │                  │       search index)       │            │                          │
 │                  └── web tools ──────────────┼──/api/ai──▶│ web search / page fetch  │──▶ SearXNG/Brave/Tavily, web
 └──────────────────────────────────────────────┘            └──────────────────────────┘
```

## 1. Model connections

All providers use the **OpenAI-compatible Chat Completions API**
(`/models`, `/chat/completions`, SSE streaming, `tools`).

| Type | Where the call goes | Key | Notes |
| --- | --- | --- | --- |
| `openai` (custom endpoint) | Browser → endpoint directly | user's, optional | Ollama, LM Studio, vLLM, llama.cpp, Mistral, … Local models work on the hosted site: the browser on the user's machine calls `localhost`. Needs CORS on the model server (`OLLAMA_ORIGINS`, LM Studio "Enable CORS"). |
| `openai` + relay | Browser → `POST /api/ai/relay` → endpoint | user's (sent per request, never stored) | Only if `AI_RELAY_ENABLED=true`. For cloud endpoints without CORS. https only, public IPs only, only `/chat/completions` and `/models`. |
| `openrouter` | Browser → openrouter.ai | user's, via OAuth PKCE | "Sign in with OpenRouter"; the user sets a credit limit there. |
| `server` | Browser → `/api/ai/server/*` → `AI_PROVIDER_URL` | operator's (server only) | The operator's model for all users. May be internal (trusted, no SSRF guard). Prompts pass the server in plaintext; the UI says so. |

Direct calls use `credentials: 'omit'` (no websidian cookies to third parties).

## 2. Agent loop (`public/js/ai-agent.js`)

1. Messages sent = system prompt (+ optional `AI/Instructions.md`) + chat
   history, trimmed to **24,000 chars** (fits small local context windows).
   No notes are sent up front.
2. The model answers or calls tools. Tool results are appended as `tool`
   messages and the model is called again.
3. Up to **12 steps** per user message.
4. Fallbacks for local models:
   - Tool calls written as text (Qwen XML `<function=…>` or Hermes JSON inside
     `<tool_call>`, often in `reasoning_content`) are parsed back into real
     calls (`extractInlineToolCalls`).
   - Empty answer → one hidden "answer now" nudge, then `ai_err_empty`.
   - Model rejects `tools` → plain chat without vault access (notice shown).
   - Context overflow (`n_ctx`, …) → `ai_err_context` ("increase context length").
5. Token usage (from `usage` or estimated at chars/4) is counted towards the
   optional monthly soft limit.

## 3. Retrieval — how the agent finds notes

No embeddings, no server index. The server only holds ciphertext, so all
searching happens in the browser.

### 3.1 Search index (built before any question)

The agent reuses the app's existing full-text index (`buildSearchIndex` in
`public/js/app.js`), the same one the normal search uses:

1. **Warm-up:** after the app has loaded, the index is built in the background
   (`requestIdleCallback`), so the first question does not wait for it.
2. **First build:** `GET /api/files` lists every file with a version token
   (`mtime-size`). Each text-like note (`md`, `txt`, `json`, `csv`, code, …) is
   downloaded once, **decrypted locally** with the vault key, and kept in
   memory as plain text for searching (12 downloads in parallel).
3. **Persistent cache:** each note is also stored in IndexedDB (`wo-search`)
   **sealed again with the vault key** (AES-256-GCM) together with its version
   token. Nothing readable is written to disk.
4. **Later visits:** cached entries whose version token still matches are
   decrypted from IndexedDB (no network). Only new or changed notes are
   downloaded again; deleted notes are evicted from the cache.
5. **After changes:** writes, renames and deletes (by the user or the agent)
   invalidate the in-memory index; the next search re-syncs incrementally.
6. **Logout** clears the IndexedDB cache and forgets the vault key.

### 3.2 How the model uses it

The **model drives retrieval** with tools:

1. `search_vault {query}` → BM25 ranking over the browser's existing full-text
   index (`buildSearchIndex` in `app.js`: notes downloaded once, decrypted
   locally, cached re-encrypted in IndexedDB, re-synced by version token).
   Path terms count double, accents are folded. Returns the top 8 (max 20):
   path, score, ~300-char snippet. `AI/Chats` is excluded.
2. `read_note {path}` → full note via the normal decrypt path, max
   **6,000 chars** to the model.
3. The model repeats with other keywords if needed, then answers with
   `[[wikilinks]]`.

Only what the model reads leaves the browser. Matching is lexical: synonyms
are found only if the model tries them.

## 4. Tools and safety (`wo-ai-util.js`, `ai-tools.js`)

| Tool | Effect | Confirmation |
| --- | --- | --- |
| `search_vault`, `read_note`, `list_folder` | read | none |
| `create_note`, `edit_note` (full text or exact unique find/replace), `create_folder`, `rename_entry` | write | diff card; "Allow all in this chat" possible |
| `delete_entry` | moves to `.trash` (restorable) | **always** confirmed |
| `web_search`, `fetch_url` | web, via server | none (only if web search is on) |

- Every path is validated: no `..`, no absolute/drive paths, no hidden segments
  (`.trash`, `.websidian`, …).
- Writes go through `app.js` (`encryptContent` + `PUT /api/file`), so they
  follow the vault's encryption setting. Edits send the read `baseVersion` →
  `409` if the note changed in between.
- Open, unedited tabs are refreshed after an agent write; the tree and search
  index are invalidated.
- Prompt injection: the system prompt marks tool output as data; changes still
  need the user's confirmation.
- Tool output to the model is capped at 8,000 chars.

## 5. Data storage

| What | Where | Protection |
| --- | --- | --- |
| Providers, API keys, model, web/briefing/budget/saveChats settings | `users.aiConfig` (DB) | JSON sealed in the browser with the **vault key** (AES-256-GCM); server stores an opaque blob (max 64 KB) |
| AI Mode on/off, last briefing day | `users.aiEnabled`, `users.aiLastBriefingDay` | plain (no content) |
| Chats | `AI/Chats/<name>.md` in the vault | vault encryption setting |
| Prompts | `AI/Prompts/**/*.md` | vault encryption setting |
| Standing instructions | `AI/Instructions.md` (max 4,000 chars used) | vault encryption setting |
| Briefings | `<folder>/YYYY-MM-DD.md` (default `Briefings`) | vault encryption setting |

Columns live on the user row, so deleting the account removes them.

**Chat file format** (`wo-ai-chatfile.js`): readable markdown transcript, then
the machine copy as base64 JSON in `<!-- websidian-ai-chat:v1 … -->` (invisible
in the preview). Saved after every answer; tool output is cut to 2,000 chars.
On load, only `user`/`assistant`/`tool` roles are accepted. The file name is
the chat name; renaming the file renames the chat.

**Prompts:** front matter and a leading `# Title` are stripped; `{{input}}` →
typed text (else appended), `{{date}}` → today.

## 6. Daily briefing (`ai-briefing.js`)

Opt-in. No server cron (it could not decrypt the vault). On app open, if
enabled and not done today:

1. `POST /api/ai/briefing/claim {day}` (one device per day).
2. Collect notes changed since the last briefing (max 7 days; else 24 h) from
   `/api/files` version tokens, excluding the briefing folder and `AI/`.
   Max 25 notes, 3,000 chars each, 40,000 total.
3. One model call without tools → write `<folder>/YYYY-MM-DD.md`.
4. On failure `POST /api/ai/briefing/release` so a later visit retries.

## 7. Server API (`src/ai/`, all behind `JwtAuthGuard`, 403 if `AI_ENABLED=false`)

| Route | Purpose |
| --- | --- |
| `GET/PUT /api/ai/settings` | enabled flag + encrypted blob; GET also returns `relayAvailable`, `searchAvailable`, `serverModel` (name only) |
| `POST /api/ai/briefing/claim`, `/release` | once-per-day arbitration |
| `POST /api/ai/search` | web search proxy (SearXNG / Brave / Tavily), ≤10 results |
| `POST /api/ai/fetch` | page → text, SSRF-guarded on every redirect hop (max 3), 2 MB in, 20,000 chars out |
| `POST /api/ai/relay` | opt-in pass-through, streamed, 300 s timeout, nothing logged |
| `GET /api/ai/server/models`, `POST /api/ai/server/chat/completions` | operator model; body keys allow-listed, model checked against `AI_PROVIDER_MODELS`, model list cached 5 min |

Outbound HTTP: `AiHttpService` (SSRF guard from `src/common/ssrf-guard.ts`
for user-supplied URLs; operator URLs are trusted). The general `/api` rate
limit applies.

## 8. Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_ENABLED` | `true` | Master switch (UI + API) |
| `AI_RELAY_ENABLED` | `false` | Allow the CORS relay |
| `AI_SEARCH_PROVIDER` | `none` | `searxng` \| `brave` \| `tavily` |
| `AI_SEARCH_URL` | — | SearXNG base URL (JSON format enabled) |
| `AI_SEARCH_API_KEY` | — | Brave / Tavily key |
| `AI_PROVIDER_URL` | — | Operator model (OpenAI-compatible base URL) |
| `AI_PROVIDER_API_KEY` | — | Its key, if needed |
| `AI_PROVIDER_MODELS` | — | Comma-separated allow-list |
| `AI_PROVIDER_NAME` | `Server AI` | Name shown to users |

## 9. Files

| File | Role |
| --- | --- |
| `public/js/wo-ai-util.js` | Pure logic: config model, SSE parser, tool schemas + validation, BM25, diff, history trim, budget, briefing rules, local-model quirks |
| `public/js/wo-ai-chatfile.js` | Pure logic: chat file (de)serialization, names, prompt templates |
| `public/js/ai-store.js` | Settings load/save, vault-key sealing |
| `public/js/ai-providers.js` | Streaming adapter, model list, OpenRouter PKCE |
| `public/js/ai-vault.js` | Facade over `app.js` globals (read/write/rename/delete/search) |
| `public/js/ai-tools.js` | Tool execution + confirmation |
| `public/js/ai-agent.js` | Agent loop |
| `public/js/ai-history.js` | Chats, prompts, instructions in the vault |
| `public/js/ai-chat-ui.js` | Cat button, panel, confirm cards, history view, prompt menu |
| `public/js/ai-settings.js` | Settings → AI pane |
| `public/js/ai-briefing.js` | Daily briefing |
| `public/js/i18n-ai.js` | Strings (en, de) via `I18N.extend` |
| `public/css/ai.css` | Styles (button z-index 50, panel 80) |
| `src/ai/*` | Settings, web, relay, server model, outbound HTTP |

Tests: `src/ai/*.spec.ts` (backend) and `test-frontend/ai-*.spec.js`
(helpers, agent/tools with fakes, DOM visibility, en/de string parity).
