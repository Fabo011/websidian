# websidian

## Contributors
Found a bug, missing a feature, or have an idea? Open an issue — everyone's welcome to report or suggest anything. Want to help build it? Subscribe via CodeTriage and start contributing.

[![Open Source Helpers](https://www.codetriage.com/fabo011/websidian/badges/users.svg)](https://www.codetriage.com/fabo011/websidian)

DeltaChat Channel to get in touch with users and developers: [DeltaChat Websidian Channel](https://i.delta.chat/#7361B6FDF86DB28C280288C059A8AEEB279F90A5&v=3&x=3YAGrusAf0NRp4uTHqyaf4vC&j=9WYUR47cJ6DKWB3GytfcLjje&s=B8fc0tnlW04RBr9JR-5-v_IJ&a=yqudjn6h8%40nine.testrun.org&n=Seb0011&b=Websidian)

---

## Self-Hosting
https://websidian.fabo011-cloud.de/docs

---

A small, self-hosted Obsidian-like markdown knowledge app.

- **Backend:** NestJS 11 (Express), server-rendered EJS — runs on **Node.js 24 LTS**
- **User store:** SQLite (TypeORM `sql.js` driver) at `data/app.db` by default,
  or **PostgreSQL** (`DB_TYPE=postgres`)
- **Vaults:** stored on the server's disk under `data/<storageId>/` by default,
  in **S3-compatible object storage** (`STORAGE_DRIVER=s3`), or on any
  **WebDAV server** (`STORAGE_DRIVER=webdav`, e.g. Nextcloud)
- **Auth:** username + password with **mandatory TOTP 2FA**, JWT in an httpOnly cookie
- **Zero-knowledge end-to-end encryption:** vault contents (notes, drawings,
  attachments) are encrypted **in your browser** with **AES-256-GCM**; the
  server only ever stores ciphertext it cannot read. A one-time **recovery key**
  is issued at registration to restore access if you forget your password.
  Encryption is the default and recommended; users who need their files readable
  straight from their own storage can turn it off per vault under
  **Settings → File storage → File encryption**. The switch applies to the
  **whole vault**: flipping it converts every file already in storage as well,
  in either direction, by downloading each file, converting it in the browser and
  writing it back. Reads tolerate both forms, so a conversion is safe to cancel
  and resume ("Finish conversion") and the vault stays fully usable while
  it is mixed. Chat logs and chat images always stay encrypted — a conversation
  also holds the other participant's messages
- **Account dashboard:** click your username to see storage usage against your
  quota and to delete your account (and all its data)
- **Features:** create/edit/delete markdown notes, nested folders, attachments
  (PDF/jpg/png), inline `.excalidraw` editing, Obsidian `[[wikilinks]]`,
  filename + client-side content search, folder/`.zip` import &amp; decrypted
  export, light / dark / maine-coon "cat" theme, responsive UI
- **AI Mode (optional):** a cat agent (bottom right) to chat with your vault —
  ask questions, search, and let it create, edit, rename or trash notes, each
  change shown as a diff you confirm. Bring your own model: **Sign in with
  OpenRouter** or connect any OpenAI-compatible endpoint (local Ollama / LM
  Studio, self-hosted vLLM, or a cloud API). The agent runs in your browser, so
  it works with encrypted vaults without the server ever seeing plaintext; API
  keys are stored encrypted with your vault key. Optional web search, an opt-in
  daily "since your last visit" briefing note, and a monthly token limit.
  Chats are saved as notes in `AI/Chats` (rename/reopen/delete), your own
  prompts live in `AI/Prompts`, standing instructions in `AI/Instructions.md`.
  How it works technically: [README_AI_FEATURE.md](./README_AI_FEATURE.md)
  Enable it under **Settings → AI**
- **Autosave:** edits to notes, drawings and boards are written to your storage
  a couple of seconds after you stop typing (throttled so it never hammers the
  backend), with a "last saved" indicator next to the Save button. It syncs
  through your connected storage — nothing is kept only in the browser — so the
  work follows you to other devices. Toggle it under **Settings → File storage →
  Autosave**; manual **Save** / `Ctrl`/`Cmd`+`S` always works too.

## Configuration

Copy `.env.example` to `.env` and adjust:

**Core**

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `PORT`               | `3065`               | HTTP port                                        |
| `JWT_SECRET`         | _(insecure default)_ | Secret for signing JWTs — set a strong value. Create with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`     |
| `JWT_EXPIRES_IN`     | `7d`                 | Authenticated session lifetime                   |
| `DATA_ROOT`          | `./data`             | Where the DB and local vaults live               |
| `APP_URL`            | `http://localhost:3065` | Public base URL (Stripe redirects, default CORS origin) |
| `ALLOW_REGISTRATION` | `true`               | Set `false` to disable self-service registration |
| `MAX_REGISTRATIONS`  | `0`                  | Cap registered users (`0` = unlimited)           |
| `COOKIE_SECURE`      | `false`              | Set `true` when served over HTTPS                |
| `CORS_ORIGINS`       | _(=`APP_URL`)_       | Comma-separated browser origins allowed to call the backend |

**Storage & quota**

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `USER_STORAGE_ENABLED` | `false`            | Bring-your-own storage: each user connects their own S3/WebDAV backend (set at registration, editable in the dashboard, credentials end-to-end encrypted with the vault key). When `true` the shared `STORAGE_DRIVER`/`S3_*`/`WEBDAV_*` backend is ignored, quota is self-service (default unlimited) and billing/plans are disabled. See [Bring-your-own storage](#bring-your-own-storage). |
| `PRIVATE_STORAGE_ALLOWLIST` | _(empty)_      | Comma-separated exact `hostname=IP` pairs that permit trusted user-provided storage hosts to resolve to RFC1918 or IPv6 ULA addresses; all other private and special addresses remain blocked. |
| `STORAGE_QUOTA_GB`   | `8`                  | Per-user storage limit in GB (`0` = unlimited). Ignored when `USER_STORAGE_ENABLED=true` |
| `MAX_UPLOAD_SIZE_MB` | `25`                 | Max JSON/urlencoded request body (caps a single note upload) |
| `MAX_UPLOAD_FILE_MB` | `2048`               | Max size of a single uploaded/imported file (MB) |
| `MAX_IMPORT_FILES`   | `20000`              | Max files accepted in one folder/zip import      |
| `MAX_IMPORT_TOTAL_MB`| `2048`               | Max total size of a single import (MB)           |
| `UPLOAD_REQUEST_TIMEOUT_MIN` | `30`         | How long (min) the server keeps an upload request open |
| `UPLOAD_EXCLUDE_PATTERNS` | `._*,.DS_Store,…` | Junk files excluded from uploads — comma-separated, case-insensitive globs (`*` wildcard) matched on the filename; empty to disable |
| `TUS_TMP_DIR`        | `<os-tmp>/websidian-tus` | Scratch dir where the tus server assembles incomplete chunked uploads |
| `TRASH_RETENTION_DAYS` | `7`                | Days deleted items stay in trash (`0` = immediate delete) |

**Rate limiting**

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `RATE_LIMIT_ENABLED` | `true`               | Throttle the `/auth` routes (login, register, 2fa) per user (`false` to disable) |
| `RATE_LIMIT_WINDOW_SECONDS` | `60`          | Length of the auth rate-limit window in seconds  |
| `RATE_LIMIT_MAX`     | `60`                 | Max auth requests per window, per user/IP        |
| `RATE_LIMIT_DASH_ENABLED` | `false`         | Throttle the `/api` dashboard data routes per user (`true` to enable) |
| `RATE_LIMIT_DASH_WINDOW_SECONDS` | `60`     | Length of the dashboard rate-limit window in seconds |
| `RATE_LIMIT_DASH_MAX` | `60`                | Max dashboard API requests per window, per user/IP |
| `SEARCH_CACHE_TTL_MS` | `15000`             | How long (ms) the server caches a user's flat file list for name search; `0` disables. New/renamed files may take up to this long to appear in name search |
| `GRAPH_CACHE_TTL_MS` | `300000`             | How long (ms) the client reuses an already-built wikilink graph before rebuilding; `0` disables |
| `MAX_OPEN_TABS`      | `8`                  | Max files open as tabs at once. Open tabs are cached in the browser so switching never reloads; opening more is refused until a tab is closed (minimum `1`) |
| `DEFAULT_THEME`     | `cat`                | Theme shown before a user picks their own: `cat` (maine coon palette, cat icons, landing-page mascot), `standard_dark` or `standard_light`. A user's own choice in Account settings always wins and syncs through their vault; unknown values fall back to `cat` |
| `CHAT_ENABLED`      | `true`               | Enable end-to-end encrypted 1:1 chat (WebSocket at `/ws/chat`). Messages are encrypted in the browser with an ECDH-derived key; the server only relays/queues ciphertext and history lives in each user's own vault storage. `false` hides the feature entirely |
| `CHAT_PENDING_TTL_DAYS` | `30`             | Days an undelivered (recipient offline) encrypted envelope stays in the transient server queue before the nightly job purges it. Only opaque ciphertext is queued (minimum `1`) |

**AI Mode**

| Variable             | Default | Purpose |
| -------------------- | ------- | ------- |
| `AI_ENABLED`         | `true`  | Offer AI Mode: users chat with their vault through a model they choose and pay for ("Sign in with OpenRouter" or any OpenAI-compatible endpoint such as Ollama, LM Studio, vLLM, Mistral). The agent runs in the browser, so encrypted notes are never decrypted on the server; provider keys are stored encrypted with the user's vault key. `false` hides the settings pane, the cat agent button and `/api/ai` |
| `AI_RELAY_ENABLED`   | `false` | Allow the optional server relay for model endpoints without CORS. Users opt in per endpoint; prompts then pass through the server in plaintext (never stored or logged). Only public `https` URLs ending in `/chat/completions` or `/models` are relayed |
| `AI_SEARCH_PROVIDER` | `none`  | Web search backend for the AI: `none`, `searxng`, `brave` or `tavily`. Searches are proxied so no search key reaches a browser |
| `AI_SEARCH_URL`      | —       | Base URL of your SearXNG instance (`AI_SEARCH_PROVIDER=searxng`, JSON format enabled) |
| `AI_SEARCH_API_KEY`  | —       | API key for Brave Search or Tavily |
| `AI_PROVIDER_URL`    | —       | Offer your own model to every user: base URL of any OpenAI-compatible server (LM Studio, Ollama, vLLM, llama.cpp, a LiteLLM gateway). Proxied by the server, so it may be internal and its key never reaches a browser; users are told their prompts pass the server |
| `AI_PROVIDER_API_KEY`| —       | Bearer key for `AI_PROVIDER_URL`, if needed |
| `AI_PROVIDER_MODELS` | —       | Comma-separated allow-list of model ids users may pick (empty = all listed by the server) |
| `AI_PROVIDER_NAME`   | `Server AI` | Name users see for the server model |

**Encryption (DB columns at rest)**

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `ENCRYPTION_ENABLED` | `true`               | Encrypt sensitive DB columns at rest (TOTP/Stripe) |
| `ENCRYPTION_KEY`     | _(from JWT_SECRET)_  | Master key for the DB-column encryption — keep stable |

**Database** (see [Database backend](#database-backend))

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `DB_TYPE`            | `sqlite`             | `sqlite` or `postgres`                           |
| `DB_HOST`            | `localhost`          | Postgres host (when `DB_TYPE=postgres`)          |
| `DB_PORT`            | `5432`               | Postgres port                                    |
| `DB_USERNAME`        | `postgres`           | Postgres user                                    |
| `DB_PASSWORD`        | _(empty)_            | Postgres password                                |
| `DB_DATABASE`        | `web_obsidian`       | Postgres database name                           |
| `DB_SSL`             | `false`              | `true` to connect over TLS                       |

**Vault storage backend** (see [Vault storage backend](#vault-storage-backend))

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `STORAGE_DRIVER`     | `local`              | `local` (filesystem), `s3` or `webdav`           |
| `S3_ENDPOINT`        | _(empty)_            | S3 endpoint (when `STORAGE_DRIVER=s3`)           |
| `S3_REGION`          | `us-east-1`          | S3 region                                        |
| `S3_BUCKET`          | _(empty)_            | S3 bucket name                                   |
| `S3_ACCESS_KEY_ID`   | _(empty)_            | S3 access key                                    |
| `S3_SECRET_ACCESS_KEY` | _(empty)_          | S3 secret key                                    |
| `S3_FORCE_PATH_STYLE`| `true`               | Path-style addressing (MinIO/some S3-compatibles) |
| `S3_PREFIX`          | _(empty)_            | Optional key prefix so multiple apps share one bucket |
| `WEBDAV_URL`         | _(empty)_            | WebDAV server base URL (when `STORAGE_DRIVER=webdav`) |
| `WEBDAV_USERNAME`    | _(empty)_            | WebDAV user (empty = unauthenticated)            |
| `WEBDAV_PASSWORD`    | _(empty)_            | WebDAV password                                  |
| `WEBDAV_AUTH_TYPE`   | `auto`               | `auto`, `password` (HTTP Basic), `digest` or `none` |
| `WEBDAV_BASE_PATH`   | _(empty)_            | Optional path prefix so multiple apps share one account |

**Billing / subscriptions (Stripe)** — optional

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `BILLING_ENABLED`    | _(on if `STRIPE_SECRET_KEY` set)_ | Switch the payment feature on/off   |
| `STRIPE_SECRET_KEY`  | _(empty)_            | Stripe secret key (enables checkout)             |
| `STRIPE_PRICE_PLUS`  | _(empty)_            | Recurring (annual) price ID for the paid plan (`STRIPE_PRICE_5GB` read as fallback) |
| `STORAGE_PLUS_GB`    | `3`                  | Storage size of the paid plan, in whole GB       |
| `PRICE_PLUS`         | _(empty)_            | Display-only suggested donation (e.g. `€10 / year`); `PRICE_5GB` fallback |
| `CONTACT_EMAIL`      | _(empty)_            | Contact shown for custom/larger storage requests |
| `PRIVILEGED_USERS`   | _(empty)_            | Comma-separated usernames (e.g. `userA,userB`) granted free dedicated storage; excluded from billing, no upgrade button. Independent of `STORAGE_QUOTA_GB`/`STORAGE_PLUS_GB`. Unioned with the `privileged_users` DB table |
| `STORAGE_PRIVILEGED_USERS_GB` | `20`       | Storage allowance for privileged users, in whole GB                |

**Legal pages** (opt-in — hidden unless set to `true`)

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `AGB`                | `false`              | Show AGB (German terms & conditions) page        |
| `IMPRINT`            | `false`              | Show Imprint page                                |
| `LEGAL_NOTICE`       | `false`              | Show Privacy policy page                         |
| `CODETRIAGE_BADGE`   | _(upstream badge)_   | CodeTriage contribution badge URL (developer area) |
| `DELTACHAT_CHANNEL`  | _(upstream channel)_ | DeltaChat channel invite URL (developer area)    |

**Self-hosting**

| Variable             | Default              | Purpose                                          |
| -------------------- | -------------------- | ------------------------------------------------ |
| `CLOUDFLARE_TOKEN`   | _(empty)_            | Cloudflare Tunnel token (HTTPS without opening ports) |

Generate a secret with `openssl rand -hex 32`.

### Database backend

`DB_TYPE` selects the database (default `sqlite`). For PostgreSQL set
`DB_TYPE=postgres` and configure `DB_HOST`, `DB_PORT`, `DB_USERNAME`,
`DB_PASSWORD`, `DB_DATABASE`, and `DB_SSL`. See `.env.example` for the full list.

### Vault storage backend

`STORAGE_DRIVER` selects where vault files are stored (default `local`, the
server's filesystem). An `s3` driver targeting S3-compatible object storage
(AWS S3, MinIO, Mega S3, etc.) is available with full configuration
(`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
`S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`, `S3_PREFIX`). Either way the
backend is a **blind blob store**: files are stored under an immutable random
`storageId` per account (never the username) and their contents are already
end-to-end encrypted ciphertext.

A `webdav` driver stores the same encrypted blobs on any WebDAV server under
`WEBDAV_BASE_PATH/<storageId>/…`. Configure it with `WEBDAV_URL`,
`WEBDAV_USERNAME`, `WEBDAV_PASSWORD`, `WEBDAV_AUTH_TYPE` (`auto` by default) and
an optional `WEBDAV_BASE_PATH`. Because the server only ever writes ciphertext,
the WebDAV host cannot read your notes.

**Tested / compatible WebDAV services** (anything speaking standard WebDAV
should work):

- **Nextcloud** / **ownCloud** — URL like
  `https://cloud.example.com/remote.php/dav/files/<user>`
- **Seafile** (WebDAV extension)
- **Synology NAS** (WebDAV Server package) and **QNAP** / **TrueNAS**
- **Apache** (`mod_dav`) or **Nginx** WebDAV modules — your own server
- **Infomaniak kDrive**, **IONOS HiDrive** / **Strato HiDrive**, **Koofr**,
  **pCloud**, **Yandex Disk**, **mailbox.org**, **Fastmail**
- **`rclone serve webdav`** — bridges almost any other cloud (Google Drive,
  Dropbox, Backblaze B2, OneDrive, …) to a local WebDAV endpoint

Note: end-to-end encryption already protects your content, so a provider's own
"client-side encryption" is not required.

### Bring-your-own storage

Set `USER_STORAGE_ENABLED=true` to stop hosting storage entirely: the server
keeps no default backend and each user connects **their own** storage instead.

- **At registration** the new account picks a backend after setting up 2FA —
  either an **S3-compatible** object store (Mega S4, Hetzner Object Storage, AWS
  S3, …) or a **WebDAV** server (Nextcloud, Box, Koofr, CloudMe, …), enters the
  credentials, and tests the connection before finishing. The provider choice is
  not critical because everything is end-to-end encrypted before upload — pick
  one you trust. websidian is tested end-to-end with **Nextcloud** (WebDAV) and
  **Mega S4** (S3).
- **In the dashboard** the user can change the provider/credentials at any time
  and set a self-imposed quota (in GB; default unlimited — it is their own
  storage). The usage bar still shows how much space they have used.
- **Existing accounts** without a provider see a one-time prompt to connect one
  (no need to register again).
- Credentials are **end-to-end encrypted**: the browser seals them with the
  user's vault key before saving, so the stored copy is unreadable for the
  server. After login the browser opens a **storage session**: it decrypts the
  credentials and hands them over for this login only. The server keeps them
  in `storage_sessions`, encrypted with a random per-session key that only the
  httpOnly `wo_ss` cookie holds, and deletes them on logout or expiry (same
  lifetime as `JWT_EXPIRES_IN`). A database dump or backup, even with
  `ENCRYPTION_KEY`, holds nothing that opens a user's storage. Without a
  session, storage requests answer `423 Locked` and the app reopens the
  session or asks the user to sign in again.
- Accounts created before this change are migrated at their next login (the
  old server-encrypted copy is sealed in the browser, then deleted). Expired
  trash of sealed accounts is purged when the user unlocks, not by the nightly
  job. Managed storage is unchanged (operator credentials).
- Connection failures surface a short reason; if it cannot be resolved, the
  user is pointed to `CONTACT_EMAIL`.
- Flow diagram: [`docs/architecture/diagrams/storage-credentials-flow.puml`](docs/architecture/diagrams/storage-credentials-flow.puml)
  (rendered to `public/diagrams/storage-credentials-flow.svg`, shown in the
  docs under Architecture).

### Multiple storage connections

Each account can keep several storage connections ("vaults") under
Settings → File storage, each with a name, description and optional quota.
Credentials are sealed with the vault key; name and description are plain
labels. The active connection is mirrored into the `users` storage columns,
so everything else keeps working on "the" storage.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/storage-connections` | List + active id |
| `POST /api/storage-connections` | Create (connection tested first) |
| `PATCH /api/storage-connections/:id` | Name, description, quota, credentials (re-tested) |
| `POST /api/storage-connections/:id/activate` | Switch vault (storage sessions are reset) |
| `POST /api/storage-connections/:id/inspect` | Count files already in that storage |
| `DELETE /api/storage-connections/:id` | Forget the entry; data in that storage stays |
| `POST /api/storage-connections/migrate` | Copy the active vault into another connection (NDJSON progress), then switch |

Copying is byte for byte (files stay encrypted as they are) and never
deletes anything in either storage. `mode: keep` copies only files missing in
the target, `overwrite` replaces existing ones. The target credentials are
sent decrypted for that one request and kept only in memory.

### Per-user data versions (`database_version.txt`)

Every user row has a `dataVersion` (`NULL` = 1, before versioning). The app
root ships `database_version.txt` with the version this build expects
(currently `3`). At login (`POST /auth/2fa`) the server runs every data
migration step between the user's version and that target, in order, and
stores the new version after each step. Users already at the target run no
migration code. New accounts start at the target.

| Version | Step |
| --- | --- |
| 2 | Storage credentials sealed with the vault key; the `ENCRYPTION_KEY` copy in `users.storageConfig` is removed. The browser does the sealing during that login (`POST /api/storage-session/migrate`), so the step stays pending until then. |

| 3 | Storage connections: the current storage becomes the first named connection (`storage_connections`). Registered by `StorageConnectionsService`. |

To add a migration: append a step to `DATA_MIGRATIONS` in
`src/users/data-migrations/data-migrations.ts` and raise
`database_version.txt` by one. Steps must be idempotent. The app refuses to
start if `database_version.txt` is higher than the newest step.

Clearing a column does not erase old copies everywhere: PostgreSQL keeps old
row versions until `VACUUM` (autovacuum, or `VACUUM (FULL) users;`), and
existing database backups still contain them. For the strongest guarantee,
rotate backups and ask users to change their storage password or access key
once.

In this mode the shared `STORAGE_DRIVER` / `S3_*` / `WEBDAV_*` settings and
billing/plans (`STORAGE_QUOTA_GB`, Stripe) are ignored.

### Storage quota

Each account is limited to `STORAGE_QUOTA_GB` (default **8 GB**). Writes,
uploads and imports that would exceed the quota are rejected. Set
`STORAGE_QUOTA_GB=0` for unlimited storage. (Paid upgrades for more storage are
planned.)

### Rate limiting

Two independent limiters guard the app, both keyed **per user** (per IP for
anonymous callers behind a NAT). When a limit is exceeded the endpoint responds
with HTTP `429` and the UI shows a clear toast asking the user to slow down.

**Auth limiter** (`/auth/*`: login, register, 2fa) throttles credential
guessing and account enumeration. It is **enabled by default**. Tune it with
`RATE_LIMIT_WINDOW_SECONDS` (default **60s** = "per minute") and `RATE_LIMIT_MAX`
(default **60** requests per window); set `RATE_LIMIT_ENABLED=false` to disable.

**Dashboard limiter** (`/api/*`: vault data routes) stops a single account from
hammering the storage backend — for example by reloading the page in a loop —
which caps S3/Mega S3 request costs and blunts trivial DDoS attempts. It is
**disabled by default**; set `RATE_LIMIT_DASH_ENABLED=true` to enable, then tune
with `RATE_LIMIT_DASH_WINDOW_SECONDS` and `RATE_LIMIT_DASH_MAX`. Note that one
page load fires several API calls (file tree + the opened note, etc.), so keep
`RATE_LIMIT_DASH_MAX` comfortably above the page reloads per minute you allow.

### Zero-knowledge end-to-end encryption

Vault contents are **end-to-end encrypted in your browser** — the server never
sees your password or any plaintext, and stores only opaque ciphertext.

- At registration the browser generates a random 256-bit **vault key (VK)** and
  encrypts every note, drawing and attachment with **AES-256-GCM** under it.
- The VK is wrapped twice: once with a key derived from your **password**
  (PBKDF2-SHA256, 600,000 iterations) and once with a key derived from a
  one-time **recovery key**. Only these two wrapped blobs are stored on the
  server; the VK itself never leaves your device.
- Because the server cannot read your files, **markdown rendering, full-text
  content search, and `.zip` export all run in your browser**. Filenames and
  folder names stay in plaintext so the vault tree still works server-side; only
  file *contents* are encrypted.

Encrypted blobs use the format `MAGIC("WOE1") | iv(12) | ciphertext+tag`.

> **Keep your recovery key.** It is shown **once** during sign-up and is the
> only way back in if you forget your password. If you lose **both** your
> password and your recovery key, your data is unrecoverable — by design,
> nobody (including the operator) can decrypt it for you.

The separate server-side `ENCRYPTION_KEY` (`ENCRYPTION_ENABLED=true`) is used
only to encrypt sensitive **database columns** (password hash, TOTP secrets,
Stripe IDs, and legacy storage credentials until they are migrated), not vault
content. Storage credentials and AI settings are sealed with the user's vault
key instead. Set a dedicated, stable value (`openssl rand -hex 32`) and back
it up.

The **Export** feature decrypts your vault in the browser and produces a
**decrypted** `.zip`, so you always keep a portable, platform-independent
backup.

## Run locally

Requires **Node.js 24+**.

```bash
npm install
npm run build:client   # bundles the in-browser editors, crypto, markdown & zip
npm run start:dev      # or: npm run build && npm run start:prod
```

Open http://localhost:3065, register an account, scan the QR code (or type the
shown secret) into an authenticator app, and confirm the 6-digit code. During
sign-up you are shown a **one-time recovery key** — save it before continuing;
it is the only way to regain access if you forget your password.

## Run with Docker

The published image targets **ARM (linux/arm64)** for Raspberry Pi and other
ARM Linux servers.

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up -d --build
```

Application data is persisted in `./data` (mounted into the container at
`/app/data`). Back up that folder on the host. To disable registration after
creating your account, set `ALLOW_REGISTRATION=false` and restart.

## Account & storage dashboard

Click your username in the top-right to open the **account dashboard**. It shows
your current storage consumption against your quota and lets you **delete your
account**. Deletion is permanent: it removes all your notes and files from
storage and your account record from the database (you must re-enter your
password to confirm).

## Importing an existing Obsidian vault

Use the **Import** button in the sidebar (or drag a folder onto the file tree)
and pick a folder — its structure is preserved. You can also drag individual
files in. Several-GB folders with thousands of files are fine.

Every file is encrypted **in your browser** before the first byte leaves, so the
server only ever receives ciphertext.

### Resumable, chunked uploads

Folder uploads run over the [tus](https://tus.io) resumable protocol
(Uppy + `@uppy/tus` on the client, `@tus/server` on the backend, endpoint
`/files`). This solves a hard constraint: the deployment sits behind a
**Cloudflare Zero Trust** proxy that caps every HTTP request body at **100 MB**.

- **Chunk size — why 50 MB.** Each file is uploaded in 50 MB chunks
  (`MAX_UPLOAD_FILE_MB` bounds a whole file, not a chunk). One chunk plus the tus
  protocol headers is comfortably under 100 MB, so no request ever trips the
  Cloudflare limit, with margin to spare. The chunk size is set in
  `client/upload-entry.js` (`CHUNK_SIZE`).
- **Folder structure.** For each file the browser reads its
  `webkitRelativePath` and sends it (path minus filename) as the tus
  `relativePath` metadata, plus `filename` and the destination `base` folder. On
  completion the server recreates the tree under the user's vault root.
- **How resume works.** tus tracks a per-upload byte offset; `@uppy/tus` stores
  the upload URL in `localStorage`. If the connection drops or the page reloads,
  re-selecting the same folder resumes each file from its stored offset instead
  of restarting at 0 — the progress UI shows it continuing. To make this safe
  with end-to-end encryption, files are encrypted **deterministically**
  (`WOCrypto.encryptBytesDeterministic`, IV derived from the plaintext's
  SHA-256), so re-encrypting a file after a refresh produces byte-identical
  ciphertext and the resumed bytes line up.
- **Path sanitization.** The client path is never trusted. Before writing,
  `sanitizeRelPath` (`src/common/path-safety.ts`) normalizes backslashes,
  strips leading slashes, and **rejects** `..` segments, drive letters (`C:`),
  and NUL bytes. A traversal attempt fails with a 400 rather than escaping the
  vault.
- **Concurrency & retries.** Up to 3 files upload in parallel; network errors
  auto-retry with backoff. The browser keeps only a few encrypted files in
  memory at once regardless of folder size.
- **Junk-file exclusion.** OS metadata sidecars (macOS `._*` AppleDouble forks,
  `.DS_Store`, Windows `Thumbs.db`/`desktop.ini`, …) are skipped before queueing
  and also rejected server-side, so they never silently consume vault storage.
  The list is configurable via `UPLOAD_EXCLUDE_PATTERNS` (see the env table);
  the upload panel reports how many files were skipped.

Anything that *does* land in your vault is **fully visible** in the file tree —
including dotfiles such as `.obsidian` or stray junk left over from older
uploads — so you can always see and delete what occupies your storage. Only the
internal `.keep` folder placeholders and the `.trash` recycle area stay hidden.

### Migration away from `.zip` uploads

The old workaround — zip a folder, upload one `.zip`, expand it client-side — is
gone. Native folder uploads with preserved structure replace it. Removed:

- the `.zip` choice in the Import dialog and its client-side unpack path
  (`runImport`); the export feature still builds a `.zip` in the browser, so the
  zip helper (`WOZip.zip`) stays.
- the old bulk `POST /api/import` multipart endpoint (it sent the whole folder in
  one request, which broke the 100 MB limit). Single small inline attachments
  still use `POST /api/upload`.
- the unused `adm-zip` dependency. There was never a server-side unzip step —
  the server only ever held ciphertext — so nothing else changed on the backend.

### Cloudflare / ingress notes

- Each chunk request is < 100 MB, satisfying the Cloudflare body limit. Confirm
  the **origin** (nginx/ingress) allows it too: set `client_max_body_size` to at
  least ~55 MB (one 50 MB chunk plus headers); larger is fine.
- The proxy and CORS must pass the tus headers both ways: `Tus-Resumable`,
  `Upload-Offset`, `Upload-Length`, `Upload-Metadata`, `Upload-Defer-Length`,
  `Upload-Concat`, and `Location`. These are allow-listed in `src/main.ts`
  (`enableCors`) and advertised by the tus server; a stripping proxy in front
  would break resume.
- `TUS_TMP_DIR` must be writable with room for the largest in-flight upload.

## Monitoring (Beszel)

Host and container utilisation (CPU, RAM, disk, network) with **history** is
tracked by [Beszel](https://beszel.dev) — a lightweight **hub** (web UI +
storage) plus a small **agent** per machine. History lives in a single SQLite
file, so backup = copy one folder.

**We use plain `docker run` / `docker service`, not `docker compose`.** The
agent needs the hub's **public key + token**, and those only exist **after** the
hub's first boot — a manual copy-paste step that no compose file can automate.
Compose adds nothing here, so it is intentionally not used.

> Complements **Portainer**: Portainer *manages* containers (deploy/logs/exec,
> real-time stats only — **no history**); Beszel *monitors* trends over time.
> Run both.

**Ports:** hub UI `8090` (bind to localhost only), agent `45876`.

Each setup below is **self-contained** — it lists **every** command, hub and
agent. Pick one.

---

### Setup A — Normal Docker (single host)

**1. Run the hub:**

```bash
docker run -d --name beszel --restart unless-stopped \
  -v /opt/beszel/data:/beszel_data \
  -p 127.0.0.1:8090:8090 \
  henrygd/beszel:latest
```

`-p 127.0.0.1:8090:8090` → UI on **localhost only**, never on the internet. Back
up `/opt/beszel/data` — that folder is the entire history.

**2. Open the UI over an SSH tunnel, register admin, copy the KEY:**

```bash
# on your laptop
ssh -fN -L 8090:127.0.0.1:8090 <user>@<server-ip>
# then open http://localhost:8090
```

Register the admin account. In **Add System** copy the **KEY** (the whole
`ssh-ed25519 …` line — a stray space breaks auth).

**3. Run the agent** (same box, after the hub is up):

```bash
docker run -d --name beszel-agent --restart unless-stopped \
  --network host \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -e KEY='<hub-public-key>' \
  -e LISTEN=45876 \
  henrygd/beszel-agent:latest
```

**4. Add System** in the UI: Name = anything, Host = `localhost`, Port =
`45876`. It flips **up** and charts the host + every container.

> No Docker on the box? Beszel ships a **binary agent** (install script at
> <https://beszel.dev>).

---

### Setup B — Docker Swarm (manager + workers)

**1. Run the hub on the manager node:**

```bash
docker run -d --name beszel --restart unless-stopped \
  -v /opt/beszel/data:/beszel_data \
  -p 127.0.0.1:8090:8090 \
  henrygd/beszel:latest
```

Back up `/opt/beszel/data` — that folder is the entire history.

**2. Open the UI over an SSH tunnel, register admin, copy the KEY:**

```bash
# on your laptop
ssh -fN -L 8090:127.0.0.1:8090 <user>@<manager-ip>
# then open http://localhost:8090
```

Register the admin account. In **Add System** copy the **KEY** (same key for all
nodes; paste the whole `ssh-ed25519 …` line).

**3. Deploy the agent as ONE global service** (run on the manager). Swarm places
one agent on **every** node — manager + all workers — and auto-adds any node
that joins later. No per-worker setup:

```bash
docker service create \
  --name beszel-agent \
  --mode global \
  --mount type=bind,src=/var/run/docker.sock,dst=/var/run/docker.sock,ro \
  --publish mode=host,target=45876,published=45876 \
  --env KEY='<hub-public-key>' \
  --env LISTEN=45876 \
  henrygd/beszel-agent:latest
```

`--publish mode=host` binds `45876` on **each node's own IP**, so the hub reaches
every agent. `45876` must be reachable **manager → each node** (internal
network), **not** from the internet.

**4. Add each node** in the UI → **Add System**:

- **Name** — e.g. `manager`, `worker-1`.
- **Host / IP** — manager = its host IP (or `host.docker.internal` if it
  resolves); workers = each worker's node IP.
- **Port** — `45876`.

Find node IPs with:

```bash
docker node ls
docker node inspect <node> --format '{{ .Status.Addr }}'
```

---

### Extra — a remote server the hub can't reach (home network / NAT)

Setups A and B need the hub to open a connection **in** to the agent on `45876`.
A box behind NAT (no port-forward) is unreachable that way — Cloudflare tunnels
don't help (they proxy HTTP, not `45876`). Use **WebSocket mode**: the agent
dials **out** to the hub instead.

Expose the hub at a URL (e.g. via your Cloudflare tunnel → `127.0.0.1:8090`),
then on the remote box:

```bash
docker run -d --name beszel-agent --restart unless-stopped \
  --network host \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -e KEY='<hub-public-key>' \
  -e TOKEN='<universal-token>' \
  -e HUB_URL='https://beszel.example.com' \
  -e LISTEN=45876 \
  henrygd/beszel-agent:latest
```

`HUB_URL` + `TOKEN` switch it to WebSocket; with a universal token it
**auto-registers** (no Add System step). If a Cloudflare **Access** policy
guards the hub hostname the agent gets **401** — exclude that hostname from
Access or use an Access service token.

> **VPS metrics look wrong** (shows the physical host's CPU/RAM)? Container-based
> VPS (OpenVZ/LXC) leak the host's `/proc` into the Docker agent. Install the
> agent as a **native binary** instead of in Docker, or use a **KVM** VPS.

## Continuous delivery

Pushing to `main` triggers the Forgejo Actions pipeline
(`.forgejo/workflows/release.yml`) which builds and tests the project, creates a
git tag, and builds & pushes a `linux/arm64` Docker image to the Github
container registry. Configure a `PACKAGE_TOKEN` secret (Github access token
with package read/write scopes) in the repository's Actions settings.

## License

websidian is **source-available** under the
[PolyForm Noncommercial License 1.0.0](./LICENSE).

You may self-host it for your own personal, noncommercial use, study it, and
modify it; you may also use the official hosted version or deploy the official
Docker image on your own server. You may **not** use it for any commercial
purpose, including offering it to others as a hosted service. The `LICENSE` file
governs in case of any conflict with this summary.


---

### Generate encryption key and jwt secret
run the following command twice
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

### Stripe testing
https://docs.stripe.com/testing