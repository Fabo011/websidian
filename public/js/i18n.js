'use strict';

/*
 * Lightweight client-side internationalization.
 *
 * - Detects the active language from a saved preference (localStorage), else
 *   from the browser (navigator.language), falling back to English.
 * - Translates static markup via [data-i18n] (textContent) and
 *   [data-i18n-attr] (e.g. "placeholder:key;title:key2") on load.
 * - Exposes window.I18N.t(key, vars) for dynamic strings in app.js.
 * - window.I18N.set(lang) switches language, persists it, re-applies markup,
 *   and notifies listeners via the 'wo-langchange' event.
 */
(function () {
  const dict = {
    en: {
      /* language switcher */
      lang_name: 'English',
      lang_switch: 'Language',

      /* topbar */
      search_placeholder: 'Search notes…',
      search_button: 'Search',
      search_exclude_label: 'Exclude folders from search:',
      search_no_folders: 'No folders yet — create one to filter your search.',
      search_exclude_title: 'Exclude "{name}" and its subfolders',
      search_excluded_title: 'Excluded — click to include "{name}" again',
      searching: 'Searching…',
      searching_contents: 'Searching note contents…',
      toggle_theme: 'Toggle light/dark',
      account_storage: 'Account & storage',
      logout: 'Logout',
      toggle_sidebar: 'Toggle sidebar',
      resize_sidebar: 'Resize sidebar',

      /* sidebar tools */
      tool_note: 'Note',
      tool_daily: 'Daily note',
      tool_template: 'Template',
      tool_calendar: 'Calendar',
      tool_file: 'Drawing',
      tool_folder: 'Folder',
      tool_upload: 'Upload files',
      tool_import: 'Import folder',
      tool_export: 'Export',
      tool_weblinks: 'Web links',
      tool_chat: 'Chat',
      title_new_chat: 'Start an end-to-end encrypted chat',
      chat_settings_title: 'Chat',
      nav_chat: 'Chat',
      chat_notif_group: 'Notifications',
      chat_settings_about:
        'Chats are end-to-end encrypted. Messages are encrypted in your browser and the history is stored only in your own connected file storage — never on the server.',
      chat_notif_setting:
        'Show a browser notification when a chat message arrives',
      chat_notif_hint:
        'Notifications appear while websidian is open in your browser. You can turn them off any time.',
      chat_sound_setting: 'Play a sound when a chat message arrives',
      chat_sound_hint:
        'A short sound plays when a message arrives while you are not looking at that conversation.',
      chat_notif_blocked_help:
        'Your browser is blocking notifications for this site, so we cannot turn them on. Allow notifications for this site in your browser settings (click the padlock/site-info icon in the address bar → Notifications → Allow), then reload the page and try again.',
      chat_disabled: 'Chat is disabled on this instance.',
      chat_new_title: 'New chat',
      chat_start: 'Start',
      chat_new_placeholder: 'Username of your chat partner',
      chat_starting: 'Starting chat…',
      chat_err_bad_username: 'Enter a valid username (3–32 letters or numbers).',
      chat_err_self: 'You cannot start a chat with yourself.',
      chat_err_no_user: 'No such user, or they have not enabled chat yet.',
      chat_err_empty: 'Message is empty.',
      chat_err_too_long: 'Message is too long.',
      chat_err_send: 'Could not send the message.',
      chat_err_history: 'Could not load the conversation history.',
      chat_err_attachment: 'Could not open the attachment.',
      chat_no_vault_files: 'There are no files in your vault to send yet.',
      chat_pick_vault: 'Send a vault file',
      chat_pick_search: 'Search files…',
      chat_attach_image: 'Send an image',
      chat_attach_vault: 'Send a vault file',
      chat_send_weblinks: 'Send web links (CSV)',
      chat_import_weblinks: 'Import to Web links',
      chat_import_folder: 'Import to vault',
      chat_import_folder_title: 'Import folder',
      chat_import_folder_confirm:
        'Unpack “{name}” into your vault? Its files and folder structure will be uploaded to your connected storage.',
      chat_folder_imported: 'Imported {n} file(s) into your vault.',
      chat_folder_empty: 'This archive is empty — nothing to import.',
      chat_import_file: 'Import to vault',
      chat_import_file_title: 'Import file',
      chat_import_file_confirm:
        'Save “{name}” into your vault? It will be uploaded to your connected storage.',
      chat_file_imported: 'Imported “{name}” into your vault.',
      chat_placeholder: 'Write a message…',
      chat_send: 'Send',
      chat_typing: '{user} is typing…',
      chat_connected: 'Connected',
      chat_reconnecting: 'Reconnecting…',
      chat_sent_image: 'Sent an image',
      chat_sent_file: 'Sent a file',
      chat_notif_title: 'New message from {user}',
      chat_notif_denied: 'Notifications are blocked in your browser settings.',
      chat_e2e_note:
        'End-to-end encrypted. Stored only in your connected storage — never on our servers or in a database. Full control stays with you.',
      chat_open: 'Open',
      chat_download: 'Download',
      chat_clear: 'Clear chat',
      chat_confirm_title: 'Delete',
      chat_delete_msg: 'Delete message',
      chat_delete_confirm: 'Delete this message? This cannot be undone.',
      chat_clear_confirm:
        'Delete the entire conversation and all its files? This cannot be undone.',
      chat_cleared: 'Conversation deleted.',
      chat_err_delete: 'Could not delete. Please try again.',
      chat_block_group: 'Blocked users',
      chat_block_hint:
        'Blocked users cannot send you messages. They are not told they are blocked.',
      chat_block_placeholder: 'username',
      chat_block_btn: 'Block',
      chat_block_none: 'You have not blocked anyone.',
      chat_unblock: 'Unblock',
      chat_err_not_setup:
        'This user exists but has not opened chat yet. Ask them to open websidian once — they do not need to be online.',
      chat_new_message: 'New message from @{user}',
      chat_launcher_title: 'Chats',
      chat_launcher_new_group: 'Start a new chat',
      chat_launcher_existing_group: 'Your conversations',
      chat_launcher_empty: 'No conversations yet. Start one above.',
      chat_launcher_search: 'Type a username…',
      chat_launcher_start: 'Start chat',
      chat_attach_folder: 'Send a vault folder',
      chat_pick_folder: 'Send a vault folder',
      chat_no_vault_folders: 'There are no folders in your vault to send yet.',
      chat_zipping_folder: 'Packing folder…',
      kanban_launcher_title: 'Kanban boards',
      kanban_launcher_new: 'New board',
      kanban_launcher_empty: 'No boards yet. Create one above.',
      kanban_launcher_open_group: 'Open a board',
      tool_graph: 'Graph',
      group_show: 'Show this group',
      group_hide: 'Hide this group',
      group_create: 'Create',
      group_view: 'View',
      group_manage: 'Manage',
      tools_actions: 'Actions',
      tools_toggle_hide: 'Hide actions',
      tools_toggle_show: 'Show actions',
      tools_resize: 'Resize actions area',
      title_new_daily: "Create or open today's daily note",
      title_new_template: 'Create a reusable note template in the Templates folder',
      title_calendar: 'Open the calendar of files by day',
      calendar_title: 'Calendar',
      calendar_intro:
        'Every day shows the files you created or changed. Pick a day to see and open them.',
      calendar_prev: 'Previous month',
      calendar_next: 'Next month',
      calendar_today: 'Today',
      calendar_loading: 'Loading calendar…',
      calendar_failed: 'Could not load the calendar.',
      calendar_day_empty: 'No files changed on this day.',
      calendar_files_n: '{n} files',
      template_pick_title: 'Choose a template',
      template_pick_hint:
        'Start from a blank note, or pick one of your templates in the Templates folder.',
      template_blank: 'Blank note',
      template_load_failed: 'Could not load the template; created a blank note.',
      prompt_new_template_title: 'New template',
      prompt_new_template_msg:
        'Templates are saved in the Templates folder. Use {{date}}, {{time}} and {{title}} as placeholders.',
      daily_notes_title: 'Daily notes',
      daily_path_hint:
        'Folder where "Daily note" saves today\'s note. The file is named after the date (e.g. 2026-07-09.md).',
      daily_path_label: 'Daily notes folder',
      daily_path_ph: 'Daily',
      daily_path_save: 'Save daily notes folder',
      daily_path_saved: 'Daily notes folder saved.',
      title_graph: 'Open the wikilink graph',
      graph_title: 'Graph',
      graph_empty: 'No notes to graph yet. Create notes and connect them with [[wikilinks]].',
      graph_hint: 'Tap a dot to see its name, then tap the name to open it.',
      graph_zoom_in: 'Zoom in',
      graph_zoom_out: 'Zoom out',
      graph_refresh: 'Rebuild the graph',
      graph_building: 'Building graph…',
      graph_failed: 'Could not build the graph.',
      title_new_note: 'Create a new markdown note',
      title_new_file: 'Create a new Excalidraw drawing',
      title_new_folder: 'Create a new folder',
      title_upload: 'Upload files from your computer',
      title_import: 'Import folders or a whole vault (.zip)',
      title_export: 'Download the whole vault as a .zip',
      title_weblinks: 'Open the web link manager',
      selected_folder: 'Selected folder',
      files_aria: 'Files',

      /* web link manager */
      weblinks_title: 'Web links',
      weblinks_intro:
        'Save links once, then always reach them from your vault. Useful so you never forget a link again — and safer too: evaluate a link a single time, store it, and you always open exactly that link instead of a manipulated one.',
      weblinks_add: 'Add link',
      weblinks_add_tip: 'Add a new web link',
      weblinks_import: 'Import CSV (supported format)',
      weblinks_import_tip: 'Import links from a CSV file (Linky format supported)',
      weblinks_export: 'Export CSV',
      weblinks_export_tip: 'Export links as CSV (all or by category)',
      weblinks_export_pick: 'Export which links?',
      weblinks_export_all: 'All links',
      weblinks_exported: 'Links exported',
      weblinks_del_cat: 'Delete category',
      weblinks_del_cat_tip: 'Delete a category and all its links',
      weblinks_del_cat_pick: 'Delete which category?',
      weblinks_del_cat_msg:
        'Delete the “{category}” category and all {n} link(s) in it? This cannot be undone.',
      weblinks_del_cat_done: 'Deleted {n} link(s)',
      weblinks_no_categories: 'No categories yet.',
      weblinks_search: 'Search links…',
      weblinks_none: 'No web links yet. Add one or import a CSV.',
      weblinks_count_n: '{n} link(s)',
      weblinks_field_url: 'URL',
      weblinks_field_name: 'Name',
      weblinks_field_category: 'Category',
      weblinks_category_ph: 'Search or add a category…',
      weblinks_field_description: 'Description',
      weblinks_field_username: 'Username',
      weblinks_field_contact_name: 'Contact name',
      weblinks_field_contact_phone: 'Contact phone',
      weblinks_field_contact_email: 'Contact email',
      weblinks_field_notes: 'Notes',
      weblinks_edit: 'Edit link',
      weblinks_delete_title: 'Delete link',
      weblinks_delete_msg: 'Delete this web link?',
      weblinks_invalid_url: 'Enter a valid http(s) URL.',
      weblinks_open: 'Open link',
      weblinks_copy: 'Copy link',
      weblinks_copied: 'Link copied',
      weblinks_copy_failed: 'Could not copy the link.',
      weblinks_saved: 'Link saved',
      weblinks_deleted: 'Link deleted',
      weblinks_imported_n: 'Imported {n} link(s)',
      weblinks_import_failed: 'Could not import the CSV file.',
      weblinks_load_failed: 'Could not open the web link manager.',
      /* Contacts (vCard) */
      tool_contacts: 'Contacts',
      title_contacts: 'Open your vCard contacts',
      contacts_title: 'Contacts',
      contacts_toolbar: 'Contacts actions',
      contacts_book: 'Address book',
      contacts_book_tip: 'Address book (.vcf file)',
      contacts_new_book: 'New address book',
      contacts_new_book_tip: 'Create a new, empty address book (.vcf file)',
      contacts_new_book_msg: 'The address book is saved as a .vcf file in the contacts folder.',
      contacts_new_book_ph: 'e.g. Family',
      contacts_create: 'Create',
      contacts_del_book: 'Delete address book',
      contacts_del_book_tip: 'Delete this address book and all its contacts',
      contacts_del_book_msg: 'Delete {book} with its {n} contact(s)? It is moved to the trash.',
      contacts_add: 'Add contact',
      contacts_add_tip: 'Add a new contact',
      contacts_import: 'Import vCard',
      contacts_import_tip: 'Import contacts from .vcf files (vCard 2.1, 3.0, 4.0)',
      contacts_export: 'Export vCard',
      contacts_export_tip: 'Download this address book as a .vcf file for your phone',
      contacts_search: 'Search contacts…',
      contacts_count_n: '{n} contact(s)',
      contacts_none: 'No contacts in this address book yet. Add one or import a vCard file.',
      contacts_no_books: 'No address books yet. Create one, add a contact or import a vCard (.vcf) file.',
      contacts_no_books_short: 'No address book',
      contacts_no_match: 'No contacts match your search.',
      contacts_field_given: 'First name',
      contacts_field_family: 'Last name',
      contacts_field_fn: 'Display name',
      contacts_fn_ph: 'Built from first and last name if empty',
      contacts_field_org: 'Organization',
      contacts_field_title: 'Job title',
      contacts_field_nickname: 'Nickname',
      contacts_field_phones: 'Phone numbers',
      contacts_field_emails: 'Email addresses',
      contacts_field_phone: 'Phone number',
      contacts_field_email: 'Email',
      contacts_field_street: 'Street',
      contacts_field_postal: 'Postal code',
      contacts_field_city: 'City',
      contacts_field_region: 'State / region',
      contacts_field_country: 'Country',
      contacts_field_bday: 'Birthday',
      contacts_field_url: 'Website',
      contacts_field_note: 'Notes',
      contacts_field_address: 'Address',
      contacts_field_type: 'Type',
      contacts_add_phone: 'Add phone',
      contacts_add_email: 'Add email',
      contacts_remove_row: 'Remove',
      contacts_type_cell: 'Mobile',
      contacts_type_home: 'Home',
      contacts_type_work: 'Work',
      contacts_type_fax: 'Fax',
      contacts_type_pager: 'Pager',
      contacts_type_other: 'Other',
      contacts_edit: 'Edit contact',
      contacts_delete: 'Delete contact',
      contacts_delete_msg: 'Delete {name}?',
      contacts_deleted: 'Contact deleted',
      contacts_saved: 'Contact saved',
      contacts_save_failed: 'Could not save the address book.',
      contacts_load_failed: 'Could not open the contacts.',
      contacts_err_empty: 'Enter at least a name, organization, phone number or email.',
      contacts_err_email: 'Enter a valid email address.',
      contacts_err_book_name: 'Enter a name for the address book.',
      contacts_err_book_exists: 'An address book with this name already exists.',
      contacts_book_created: 'Address book created',
      contacts_book_deleted: 'Address book deleted',
      contacts_dup_title: 'Contacts already exist',
      contacts_dup_msg: '{n} of {total} imported contact(s) are already in this address book. What should happen to them?',
      contacts_dup_more: '…and {n} more',
      contacts_dup_overwrite_all: 'Overwrite all',
      contacts_dup_skip_all: 'Skip all',
      contacts_import_failed: 'No contacts found in the selected file(s).',
      contacts_import_new_book: 'Create a new address book',
      contacts_import_into: 'Add to {book}',
      contacts_import_pick: 'Import {n} contact(s) into…',
      contacts_imported: 'Imported: {added} new, {overwritten} overwritten, {skipped} skipped',
      contacts_export_v3: 'vCard 3.0 (recommended, most phones)',
      contacts_export_v21: 'vCard 2.1 (older phones)',
      contacts_export_pick: 'Export as…',
      contacts_exported: 'vCard exported',
      contacts_export_one: 'Export this contact',

      /* content / views */
      welcome: 'Welcome',
      welcome_text: 'Select a note from the sidebar, or create a new one.',
      open_files: 'Files',
      open_files_title: 'Show files',
      view: 'View',
      edit: 'Edit',
      save: 'Save',
      download: 'Download',
      title_toggle_view: 'Switch between editing and reading',
      no_preview: 'No preview available for this file type.',
      loading_editor: 'Loading editor…',
      excalidraw_failed: 'Failed to load Excalidraw editor.',
      epub_prev: 'Previous page',
      epub_next: 'Next page',
      pdf_zoom_in: 'Zoom in',
      pdf_zoom_out: 'Zoom out',

      /* markdown toolbar tooltips */
      md_bold_tip: 'Bold — wrap text in ** ** · e.g. **important**',
      md_highlight_tip: 'Highlight — wrap text in == == · e.g. ==important==',
      md_heading_tip: 'Heading — pick a level (#, ##, …) · e.g. # Title',
      md_list_tip: 'Bullet list — start a line with "- " · e.g. - item',
      md_check_tip: 'Task list — start a line with "- [ ] " · e.g. - [ ] to do',
      md_image_tip: 'Embed image — ![[file]] · e.g. ![[diagram.png]]',
      md_wikilink_tip: 'Internal link — [[Note]] · e.g. [[The System]]',
      wikilink_no_match: 'No matching notes',

      /* context menu */
      rename: 'Rename',
      ctx_new_note: 'New note',
      ctx_new_file: 'New drawing',
      ctx_new_folder: 'New folder',
      ctx_upload: 'Upload files here',
      ctx_import: 'Import folder here',
      ctx_download: 'Download',
      delete: 'Delete',
      copy: 'Copy',

      /* dashboard / settings */
      settings: 'Settings',
      open_settings: 'Settings',
      settings_search: 'Find a setting…',
      settings_no_results: 'No settings match your search.',
      nav_general: 'General',
      nav_storage: 'File storage',
      nav_account: 'Account',
      nav_back: 'Settings',
      appearance: 'Appearance',
      theme: 'Theme',
      theme_light: 'Light',
      theme_dark: 'Dark',
      theme_cat: 'Cat',
      font_size: 'Font size',
      font_small: 'Small',
      font_default: 'Default',
      font_large: 'Large',
      font_xlarge: 'XLarge',
      contrast: 'Contrast',
      contrast_normal: 'Normal',
      contrast_high: 'High',
      contact_title: 'Contact & support',
      contact_hint:
        'Questions, problems connecting your file storage, or a feature request? Get in touch.',
      contact_none: 'No contact address is configured for this instance.',
      discussions_hint:
        'Join discussions and announcements — share feedback, feature ideas, and report bugs.',
      open_discussions: 'GitHub Discussions',
      copy_email: 'Copy email address',
      support_title: 'Support websidian',
      support_hint:
        'websidian is a non-profit project. A voluntary donation helps cover development & server costs.',
      storage_connection: 'Connection',
      storage_connected_to: 'Connected to {provider}',
      storage_usage_title: 'Storage used',
      storage_usage_hint: 'How much of your vault storage is currently in use.',
      storage_no_migration:
        'There is no automatic migration yet. If you switch storage, export your vault first and import it again into the new storage — otherwise your existing notes will not appear.',
      storage_docs_title: 'Documentation',
      storage_docs_hint:
        'Step-by-step guides (with screenshots) for connecting Nextcloud (WebDAV) and Mega S4 (S3).',
      account: 'Account',
      close: 'Close',
      signed_in_as: 'Signed in as',
      storage: 'Storage',
      loading: 'Loading…',
      free_plan_hint: 'Free plan. Upgrades for more storage are coming soon.',
      danger_zone: 'Danger zone',
      security: 'Security',
      help: 'Help',
      docs_hint: 'Learn how syncing, backups, 2FA and encryption work.',
      open_docs: 'Open documentation',
      change_password: 'Change password',
      change_password_hint:
        'Changing your password requires your current password and a code from your authenticator app.',
      current_password: 'Current password',
      new_password: 'New password',
      confirm_new_password: 'Confirm new password',
      totp_code: 'Authenticator code',
      cp_fill_all: 'Please fill in all fields.',
      cp_too_short: 'New password must be at least 8 characters.',
      cp_mismatch: 'New passwords do not match.',
      cp_bad_code: 'Enter the 6-digit code from your authenticator.',
      cp_success: 'Password changed.',
      cp_failed: 'Could not change password.',
      cp_wrong_current: 'Your current password is incorrect.',

      /* end-to-end encryption: unlock + recovery */
      unlock_title: 'Unlock your vault',
      unlock_msg:
        'Enter your password to unlock your end-to-end encrypted notes.',
      unlock_action: 'Unlock',
      unlock_failed_title: 'Could not unlock',
      unlock_failed_msg:
        'That password could not unlock your vault. Please try again.',
      recovery_key_title: 'Save your recovery key',
      recovery_key_help:
        'Your notes are end-to-end encrypted. This recovery key is the only way to regain access if you forget your password. We cannot see it or reset it. Store it somewhere safe and offline.',
      recovery_download: 'Download .txt',
      recovery_confirm:
        'I have saved my recovery key. I understand it cannot be recovered if lost.',
      reset_totp: 'Reset authenticator (2FA)',
      reset_totp_hint:
        'Switching to a new phone or authenticator app? Reset your two-factor authentication to pair a new device.',
      reset_totp_verify_hint:
        "Confirm it's you with your current password and a code from your current authenticator.",
      reset_totp_scan_hint:
        'Scan this QR code with your new authenticator app (or enter the secret manually), then enter a code from it to finish.',
      rt_current_code: 'Current authenticator code',
      rt_new_code: 'New authenticator code',
      rt_success: 'Authenticator updated.',
      rt_failed: 'Could not reset authenticator.',
      copied: 'Copied',
      delete_account_hint:
        'Deleting your account permanently removes all your notes, files and account data. This cannot be undone.',
      delete_account: 'Delete account',
      usage_unlimited: '{used} used (unlimited)',
      usage_of: '{used} of {total} used ({pct}%)',
      usage_error: 'Could not load storage usage.',

      /* bring-your-own storage */
      storage_provider: 'Storage provider',
      storage_provider_hint:
        'Connect or change the storage your encrypted vault is saved to. websidian never hosts your files.',
      storage_current: 'Current',
      storage_not_connected: 'Not connected',
      storage_choose_provider: 'Connect your storage',
      storage_choose_hint:
        'Choose where your encrypted vault is stored to finish — managed storage hosted by websidian, or bring your own. You can change it anytime in your dashboard.',
      storage_encrypted_note:
        'Your browser encrypts these credentials with your vault key before saving them, so websidian cannot read the stored copy. They are only used while you are signed in.',
      storage_type_managed: 'Managed storage (hosted by websidian)',
      storage_type_webdav: 'WebDAV (Nextcloud & similar)',
      storage_type_s3: 'S3-compatible object storage',
      storage_managed_help:
        "Store your encrypted vault on websidian's own storage — nothing to set up, no S3 or Nextcloud account needed. You get {free} for free; need more? Upgrade under Billing for up to {planGb} GB.",
      storage_webdav_help:
        'Enter your WebDAV server URL and login. For Nextcloud use the WebDAV URL from Settings → "WebDAV" and an app password.',
      storage_s3_help:
        'Enter your bucket and access keys. For Mega S4 use your S4 endpoint and its region (e.g. https://s3.eu-central-2.s4.mega.io / eu-central-2).',
      storage_providers_label: 'Providers:',
      storage_url: 'Server URL',
      storage_username: 'Username',
      storage_password: 'Password / app password',
      storage_authtype: 'Authentication',
      storage_auth_auto: 'Auto-detect',
      storage_auth_password: 'Basic (password)',
      storage_auth_digest: 'Digest',
      storage_auth_none: 'None',
      storage_basepath: 'Sub-folder (optional)',
      storage_endpoint: 'Endpoint',
      storage_region: 'Region',
      storage_bucket: 'Bucket',
      storage_accesskey: 'Access key ID',
      storage_secretkey: 'Secret access key',
      storage_secret_saved: 'Saved — leave blank to keep, type to replace',
      storage_pathstyle: 'Use path-style addressing (needed by most S3-compatibles)',
      storage_prefix: 'Key prefix (optional)',
      storage_quota: 'Storage limit in GB (optional)',
      storage_quota_hint:
        'It is your own storage, so this is just a self-imposed cap. Leave at 0 for unlimited.',
      storage_test: 'Test connection',
      storage_testing: 'Testing connection…',
      storage_test_ok: 'Connected successfully.',
      storage_save: 'Save storage settings',
      storage_saved: 'Storage settings saved.',
      storage_finish: 'Connect & finish',
      storage_save_failed: 'Could not save your storage settings.',
      storage_setup_title: 'Connect your storage',
      storage_setup_msg:
        "You haven't connected a storage provider yet. Connect one to start saving your encrypted notes — you don't need to register again.",
      storage_setup_btn: 'Set up storage',
      storage_err_auth: 'Authentication failed — check your credentials/keys.',
      storage_err_unreachable:
        'Could not reach the server — check the URL/endpoint and your connection.',
      storage_err_notfound:
        'Bucket or path not found — check the bucket/URL and sub-folder.',
      storage_err_tls: 'TLS/certificate error — check the server certificate.',
      storage_err_config: 'The configuration is incomplete or invalid.',
      storage_err_unknown: 'Could not connect to the storage.',
      storage_contact: 'If this keeps failing, contact {email}.',
      storage_help_link: 'How to connect (with screenshots)',
      storage_need_help: 'Need help? Contact',

      /* landing: ways to run */
      deploy_title: 'Ways to run websidian',
      deploy_lead:
        'Three ways to run it, all the same end-to-end encrypted vault. Pick how much infrastructure you want to look after yourself.',
      deploy_hosted_title: 'Hosted: bring your storage and AI model',
      deploy_hosted_desc:
        'Use websidian.fabo011-cloud.de. You bring your storage (Mega S4, any S3 bucket or Nextcloud/WebDAV) and your AI model (e.g. local in LM Studio). We manage the infrastructure: web hosting, SSL, database, scaling, server security and security patches.',
      deploy_managed_title: 'Fully managed',
      deploy_soon: 'Coming soon',
      deploy_managed_desc:
        'The same hosted app, plus a managed storage account — nothing to connect at all. Not available yet; planned for the future.',
      deploy_self_title: 'Fully self-hosted',
      deploy_self_desc:
        'For you and your family. Everything runs on your own server for full privacy — but you take care of the infrastructure yourself. Start from our example compose files.',
      deploy_self_cta: 'Self-hosting guide',
      deploy_hosted_donate_note:
        'Free to use — if it helps you, a donation toward our server costs is much appreciated.',
      deploy_hosted_donate: 'Donate',
      deploy_managed_pay: 'Payment required — managed storage is a paid plan.',
      deploy_self_help_note:
        "Free and open source. We'd really appreciate your help developing websidian.",
      deploy_self_help: 'Help us develop',

      /* landing: storage options + support */
      byo_title: 'Your storage, your choice',
      byo_lead:
        'Everything is end-to-end encrypted before it leaves your browser, so whichever storage you pick only ever holds ciphertext it cannot read.',
      storage_opt_own_title: 'Bring your own storage',
      storage_opt_own_desc:
        'Connect your own S3-compatible bucket (e.g. Mega S4) or a WebDAV server (e.g. Nextcloud). websidian never hosts these files — you pay your provider directly, and there is no storage limit from us.',
      storage_opt_managed_title: 'Managed storage',
      storage_opt_managed_desc:
        "No account to set up — store on websidian's own storage. Free up to {free}. Need more? Under Billing you can raise it to {planGb} GB — a voluntary donation toward storage & server costs.",
      storage_opt_managed_price: 'Suggested donation for the upgrade:',
      support_contact: 'Need help? Contact us',
      support_donate: 'Donate via PayPal',
      support_note:
        'websidian is a non-profit open-source project. Donations are voluntary and only help cover server costs — there is nothing to buy.',

      /* docs: storage + connect guide + architecture */
      toc_storage: 'Where your vault is stored',
      toc_connect: 'Connecting your storage',
      toc_architecture: 'Architecture',
      toc_selfhost: 'Self-hosting',
      docs_cat_user: 'User Documentation',
      docs_cat_arch: 'Architecture',
      docs_cat_selfhost: 'Self-Hosting',
      docs_title: 'Documentation',
      docs_lead:
        'Short and to the point: what you need to know to use websidian effectively.',
      docs_toc_what: 'What websidian is',
      docs_toc_sync: 'Changes are not real-time',
      docs_toc_backup: 'Backing up your vault',
      docs_toc_trash: 'Deleting files (trash)',
      docs_toc_twofa: 'Two-factor authentication',
      docs_toc_encryption: 'End-to-end encryption',
      docs_toc_password: 'Recovery key & no reset',
      docs_toc_weblinks: 'Web links',
      docs_toc_tabs: 'Open tabs & the tab limit',
      docs_toc_files: 'Supported files',
      docs_what_h: 'What websidian is (and is not)',
      docs_what_p1:
        'websidian is an independent open-source project. It is <strong>not</strong> the original Obsidian (obsidian.md), not affiliated with it, and not a competing product. The name only describes the idea: an Obsidian-style markdown vault you reach from a web browser.',
      docs_what_p2:
        'The original Obsidian is a desktop/mobile app that stores notes locally on each device and uses a separate sync service to keep devices in step. websidian works the other way around: your vault lives on the server and you simply log in.',
      docs_what_p3:
        'Why does that matter? In many organisations &mdash; companies, agencies, enterprise laptops &mdash; you are not allowed to install private sync clients or arbitrary apps. A local-vault-plus-sync setup is then impossible. A web browser, however, is almost always available, so your knowledge vault stays reachable. On top of that:',
      docs_what_li1: 'Nothing to install &mdash; no app, no sync client.',
      docs_what_li2: 'No local storage used on your phone or PC.',
      docs_what_li3:
        'End-to-end encrypted &mdash; your browser encrypts everything, so only you can read it.',
      docs_what_li4:
        'Deliberately simple: just what you need day to day, not a feature maze.',
      docs_what_quote:
        'The human brain is made for having ideas, not for holding them. websidian is your second brain.',
      docs_sync_h: 'Changes are not real-time',
      docs_sync_p1:
        'If you edit on device A, then look at device B, you must <strong>reload the browser on device B</strong> to see the change. Updates are not pushed live.',
      docs_sync_p2:
        'This is a direct consequence of end-to-end encryption: content is stored as ciphertext and only decrypted in your browser when you request it, so each device sees the latest version the next time it loads a note &mdash; not the instant it changes elsewhere.',
      docs_backup_h: 'Backing up your vault',
      docs_backup_p1:
        'Click <strong>Export</strong> in the sidebar. Your entire vault is downloaded as a single <code>.zip</code> file with the original folder structure.',
      docs_backup_p2:
        'The export is <strong>decrypted in your browser</strong> on the way out, so the zip is a portable, platform-independent backup you can open anywhere or re-import later.',
      docs_trash_h: 'Deleting files (trash & recovery window)',
      docs_trash_p1:
        'When you delete a file or folder it is <strong>not erased right away</strong>. It is moved to a hidden, per-account trash so an accidental deletion can be recovered. While an item sits in the trash it is hidden from your file tree, but it still <strong>counts toward your storage quota</strong> until it is permanently removed.',
      docs_trash_p2:
        'A daily clean-up job permanently removes items that have been in the trash longer than a fixed <strong>retention window</strong> &mdash; <strong>7 days by default</strong>. The job runs once a day, so the retention setting controls <em>how long an item stays recoverable</em>, not how often the clean-up runs. After the window passes the item is gone for good and cannot be restored.',
      docs_trash_p3:
        'Self-hosting? The window is configurable with the <code>TRASH_RETENTION_DAYS</code> environment variable (set it to <code>0</code> to disable the trash entirely so deletions are immediate).',
      docs_twofa_h: 'Two-factor authentication (2FA / TOTP)',
      docs_twofa_p1:
        'TOTP (Time-based One-Time Password) is the 6-digit code that rotates every 30 seconds in an authenticator app. On sign-in you provide your password <em>and</em> the current code, so a stolen password alone is not enough to reach your vault.',
      docs_twofa_p2:
        '2FA is <strong>required</strong>, not optional, because your notes are sensitive and a single secret is too weak to protect them. Set it up once during registration by scanning the QR code.',
      docs_twofa_p3:
        'Got a new phone or switched authenticator app? You can <strong>change (reset) your authenticator</strong> any time from the dashboard under <em>Account &rarr; Security &rarr; Reset authenticator (2FA)</em>. For your safety the reset requires your current password <em>and</em> a code from your existing authenticator; you then scan a fresh QR code and confirm a code from the new device to switch over. The old code stops working as soon as the new one is confirmed.',
      docs_enc_h: 'End-to-end encryption (zero-knowledge)',
      docs_enc_p1:
        'Every file &mdash; notes, drawings, attachments, documents &mdash; is encrypted <strong>in your browser</strong> with AES-256-GCM before it is uploaded. The server only ever stores ciphertext it cannot read, so nobody &mdash; not even the operator &mdash; can see your content.',
      docs_enc_p2:
        'When you sign up, your browser generates a random vault key and locks it with a key derived from your password (PBKDF2, 600,000 iterations). Your password and the vault key <strong>never leave your device</strong>. Because the server is blind to your content, things that would normally happen server-side &mdash; markdown rendering, full-text content search and the <a href="#backup">export</a> &mdash; all run locally in your browser instead.',
      docs_enc_p3:
        'Filenames and folder names stay readable on the server so your file tree keeps working; only the <em>contents</em> of files are encrypted.',
      docs_enc_p4:
        'Encryption is on by default and that is the recommended setting. If you need your files readable directly from your own storage &mdash; to open them with another app, for example &mdash; you can turn it off under <strong>Settings &rarr; File storage &rarr; File encryption</strong>. The switch applies to your <strong>whole vault</strong>: every file already in your storage is converted as well, not just the ones you save afterwards, so on a large vault it takes a while &mdash; each file is downloaded, converted in your browser and written back. You can stop a conversion and finish it later with <strong>Finish conversion</strong>; files are readable in websidian throughout, whichever form they are in. Your chats are the one exception and always stay encrypted, because a conversation also contains the other person&rsquo;s messages. With encryption off, anyone who can read your storage can read your files.',
      docs_pw_h: 'Recovery key &mdash; and why there is no password reset',
      docs_pw_p1:
        'Because only you can decrypt your vault, we <strong>cannot reset your password</strong> for you &mdash; there is no &ldquo;forgot password&rdquo; e-mail that could ever give someone access. Instead, when you register you are shown a one-time <strong>recovery key</strong>. It unlocks your vault independently of your password, so it is your way back in if you ever forget it.',
      docs_pw_p2:
        'You must confirm you have saved the recovery key before you can finish signing up, and you can download it as a text file. <strong>Store it somewhere safe and separate from your password</strong> (a password manager is ideal).',
      docs_pw_p3:
        'You can change your password any time from the dashboard (current password + a 2FA code are required); this simply re-locks the same vault key under your new password. But if you lose <strong>both</strong> your password and your recovery key, your data is <strong>permanently unrecoverable</strong> &mdash; by design, no one can decrypt it for you.',
      docs_pw_p4:
        'We strongly recommend a password manager &mdash; for example <a href="https://bitwarden.com" target="_blank" rel="noopener noreferrer">Bitwarden</a> &mdash; to store your password, your recovery key, and your 2FA secret (Bitwarden can generate the TOTP codes for you).',
      docs_wl_h: 'Web links (save a link once, open it safely forever)',
      docs_wl_p1:
        'The <strong>Web links</strong> manager lets you keep your important links inside your vault &mdash; with a name, category and description &mdash; instead of scattering them across browser bookmarks. Open the manager from the toolbar, add a link or import a CSV (the Linky export format is supported), and search across everything you saved.',
      docs_wl_p2:
        '<strong>The idea.</strong> Your bookmarks normally live inside one browser on one device. Reinstall the browser, switch machines, or log in from a locked-down work computer and they are gone. Web links live in your encrypted vault, so they travel with your account: save a link once and reach it from anywhere you can open websidian.',
      docs_wl_p3:
        '<strong>Why it is safer.</strong> The risky moment with any link is the <em>first</em> time &mdash; that is when you judge whether a URL really points where it claims. Vet a link once, store the exact address, and from then on you always open <em>that</em> verified URL. You are no longer re-reading a link someone pasted into an email or chat, where the visible text can hide a different, manipulated destination. The stored URL is end-to-end encrypted like the rest of your vault.',
      docs_wl_p4:
        '<strong>Independent of the browser.</strong> Because the links are kept server-side in your vault rather than in a browser profile, they are not tied to any one browser, extension or sync account. Nothing to install, nothing to export when you move devices &mdash; just log in and your trusted links are there.',
      docs_tabs_h: 'Open tabs & the tab limit',
      docs_tabs_p1:
        'Files you open are kept as <strong>tabs</strong>, like in a code editor, so you can switch between several notes, drawings, the calendar, the graph and web links without anything reloading. A small counter at the left of the tab bar shows how many tabs are open and the maximum, for example <code>3/8</code>.',
      docs_tabs_p2:
        '<strong>Why there is a limit.</strong> Each open file holds a live connection to your storage. If too many files were open at once, your storage backend &mdash; especially a <strong>WebDAV</strong> server &mdash; could be overloaded by the many simultaneous connections and become slow or unreliable. The limit keeps that connection healthy.',
      docs_tabs_move:
        '<strong>Rearranging tabs.</strong> Drag a tab to move it anywhere in the bar &mdash; press and hold on a touchscreen, then drag. With the keyboard, <code>Ctrl</code>/<code>Cmd</code> + <code>Shift</code> + <code>Page&nbsp;Up</code>/<code>Page&nbsp;Down</code> moves the current tab one place. The order is remembered, so a reload brings the tabs back the way you arranged them.',
      docs_tabs_p3:
        '<strong>What happens when it is full.</strong> When the counter turns red you have reached the maximum. Opening another file does nothing until you <strong>close a tab</strong> first &mdash; your open files are never closed automatically and nothing is lost. Close a tab with its &times; button or a middle-click, then open the next file.',
      docs_files_h: 'Supported files',
      docs_files_p1:
        'Beyond markdown and Excalidraw, you can browse a wide range of files like in a code editor &mdash; <code>.py</code>, <code>.ts</code>, <code>.js</code>, <code>.json</code>, <code>.yaml</code>, <code>.toml</code>, <code>.sh</code>, <code>.html</code>, <code>.css</code>, <code>.conf</code> and many more &mdash; with syntax highlighting. Word (<code>.docx</code>), Excel (<code>.xlsx</code>/<code>.xls</code>) and OpenDocument (<code>.odt</code>/<code>.ods</code>) files render read-only in the browser, and EPUB (<code>.epub</code>) e-books open in a paginated reader. All of them are end-to-end encrypted in your browser just like your notes.',
      docs_arch_li_auth:
        '<strong>HTTP-only auth token</strong> &mdash; the session cookie is HTTP-only, so it cannot be read or manipulated by XSS JavaScript attacks.',
      docs_arch_li_nest:
        '<strong>NestJS backend</strong> with server-side rendered EJS views.',
      docs_arch_li_cf:
        '<strong>Cloudflare Zero Trust tunnel</strong> into the <code>fabo011-cloud.de</code> private network.',
      docs_arch_li_swarm:
        '<strong>Docker Swarm</strong> for container orchestration.',
      docs_arch_li_pg:
        '<strong>PostgreSQL</strong> database for user data; sensitive columns (password hash, TOTP, billing ids) encrypted at rest. Storage credentials and AI keys are encrypted in the browser with the vault key.',
      docs_arch_li_crypto:
        '<strong>Browser WebCrypto</strong> for end-to-end encryption &mdash; all file contents are encrypted client-side (AES-256-GCM) before upload.',
      storage_h: 'Where your vault is stored',
      storage_p1:
        'websidian does not host your files. You connect your own storage when you sign up (and can change it any time in the dashboard), so your encrypted vault lives on a backend you control. Whatever you pick is a blind blob store: only end-to-end encrypted ciphertext is ever written, so the host cannot read your notes. Because everything is already encrypted in your browser, you do not need a provider with its own “client-side encryption”.',
      storage_p2:
        'Two kinds of storage are supported, and the provider choice is not critical (it only ever sees ciphertext) — pick one you trust:',
      storage_li_managed:
        "Managed storage — if this instance offers it, store on websidian's own storage with nothing to set up. It is free up to the included allowance; you can raise the limit under Billing. No S3 or Nextcloud account of your own is needed.",
      storage_li_s3:
        'S3-compatible object storage — e.g. Mega S4 (very inexpensive) or Hetzner Object Storage (Germany), also AWS S3, MinIO, …',
      storage_li_webdav:
        'WebDAV — e.g. Nextcloud (self-hosting) or Koofr (Europe).',
      storage_tested:
        'websidian is tested end-to-end with Nextcloud and Koofr (WebDAV) and Mega S4 (S3). See the next section for how to connect.',
      connect_h: 'Connecting your storage',
      connect_webdav_h: 'WebDAV (Nextcloud)',
      connect_webdav_url:
        'In Nextcloud open Files, then click "Files settings" at the bottom-left of the file list. Copy the WebDAV URL shown there and paste it into the "Server URL" field when connecting.',
      connect_apppw_h: 'Use an app password',
      connect_apppw_body:
        'In Nextcloud go to Settings → Security and create a dedicated app password, then use it instead of your normal account password.',
      connect_apppw_why:
        'Why an app password? When your account has two-factor authentication (2FA) enabled, your normal password does not work over WebDAV — an app password is required. It is also safer in general: you can revoke it at any time without changing your main password.',
      connect_managed_soon:
        'Coming soon: managed storage — just sign in and start, with no need to bring your own storage provider. We host your encrypted vault for you (it only ever sees ciphertext).',
      connect_tested_h: 'Tested compatible providers',
      connect_tested_intro:
        'These providers are verified end-to-end. Others may work, but these are the recommended, tested choices:',
      connect_tested_nextcloud:
        '<strong>Nextcloud</strong> (WebDAV) — self-hosted (<a href="https://nextcloud.com/" target="_blank" rel="noopener noreferrer">nextcloud.com</a>) or hosted for you, e.g. <a href="https://www.hetzner.com/storage/storage-share/" target="_blank" rel="noopener noreferrer">Hetzner Storage Share</a>',
      connect_tested_koofr:
        '<strong>Koofr</strong> (WebDAV) — cloud, Europe (Slovenia) · <a href="https://koofr.eu/" target="_blank" rel="noopener noreferrer">koofr.eu</a>',
      connect_tested_megas4:
        '<strong>Mega S4</strong> (S3-compatible) — cloud, multiple regions incl. Europe (Amsterdam) · <a href="https://mega.io/objectstorage" target="_blank" rel="noopener noreferrer">mega.io</a>',
      connect_creds_h: 'Example connection settings',
      connect_creds_intro:
        'The exact fields to enter for each tested provider:',
      connect_tbl_provider: 'Provider',
      connect_tbl_field: 'Field',
      connect_tbl_value: 'Value / example',
      connect_val_koofr_user: 'Your account email',
      connect_val_koofr_pw: 'App password (create it in the Koofr dashboard)',
      connect_val_nc_user: 'Your Nextcloud username (not your email)',
      connect_val_nc_pw: 'App password (Settings → Security)',
      connect_val_mega_endpoint:
        'e.g. https://s3.eu-amsterdam.megas4.com (Europe / Amsterdam)',
      connect_val_mega_region: 'e.g. eu-amsterdam (must match your endpoint)',
      connect_val_mega_bucket: 'e.g. websidian (create it in the Mega dashboard)',
      connect_val_mega_keys: 'Copy both from the Mega dashboard',
      connect_koofr_h: 'Koofr (WebDAV)',
      connect_koofr_body:
        'In the Koofr dashboard create a dedicated app password, then connect with the WebDAV URL https://app.koofr.net/dav/Koofr, your account email as the username, and that app password. The screenshot below shows where to create the app password.',
      connect_koofr_img_alt:
        'Koofr dashboard showing where to create an app password',
      connect_s3_h: 'S3 (Mega S4 & similar)',
      connect_s3_body:
        'Create a bucket and an access key pair in your provider. For Mega S4 use the S4 endpoint and its region — for example https://s3.eu-amsterdam.megas4.com and eu-amsterdam — then enter the bucket, access key ID and secret access key when connecting.',
      connect_help_contact:
        'Stuck? Your credentials are encrypted with your vault key and the connection test shows a precise error if something is wrong. If you cannot resolve it, contact support.',
      arch_h: 'Architecture (for technical users)',
      arch_storage_li:
        'Bring-your-own storage — each account connects its own S3-compatible or WebDAV backend as a blind blob store for the encrypted vault contents (keyed by a random per-account ID). websidian itself stores no vault files.',
      arch_scale_h: 'Scaling with Docker Swarm',
      arch_scale_p:
        "websidian is stateless at the app layer — the encrypted vault lives in each user's own storage and all shared state is in PostgreSQL — so it scales horizontally with Docker Swarm mode. The app service runs as multiple replicas across swarm nodes (load-balanced via the swarm routing mesh / DNS round-robin); to handle more load you simply raise the replica count or add nodes. Cloudflare tunnel replicas front the cluster, and a single PostgreSQL instance (on a manager node) holds accounts and the encrypted storage credentials.",

      /* self-hosting */
      selfhost_h: 'Self-hosting',
      selfhost_intro:
        'Three ways to run your own instance. All use the published image <code>ghcr.io/fabo011/websidian:latest</code>.',
      selfhost_opts_h: 'Choose your setup',
      selfhost_opt_full:
        '<strong>Everything, including Nextcloud</strong> — websidian, a Cloudflare tunnel, PostgreSQL and a Nextcloud server (WebDAV storage) all on your machine, sharing one Postgres server. Use <a href="https://github.com/Fabo011/websidian/blob/main/docker-compose-complete-example.yml" target="_blank" rel="noopener noreferrer"><code>docker-compose-complete-example.yml</code></a>.',
      selfhost_opt_ext:
        '<strong>websidian + tunnel + PostgreSQL, external storage</strong> — self-host the app, the tunnel and the database, then connect an external S3/WebDAV provider for the files (<code>USER_STORAGE_ENABLED=true</code>). Start from the same <a href="https://github.com/Fabo011/websidian/blob/main/docker-compose-complete-example.yml" target="_blank" rel="noopener noreferrer"><code>docker-compose-complete-example.yml</code></a> and drop the Nextcloud service.',
      selfhost_opt_min:
        '<strong>websidian + tunnel, no PostgreSQL</strong> — the leanest setup: without Postgres, websidian falls back to a minimal SQLite database and local storage. Use <a href="https://github.com/Fabo011/websidian/blob/main/docker-compose-min.yaml" target="_blank" rel="noopener noreferrer"><code>docker-compose-min.yaml</code></a>.',
      selfhost_cf_note:
        'Cloudflare Tunnel is only an example — any reverse proxy or zero-trust tunnel that terminates TLS works just as well (Caddy, nginx, Traefik, …).',
      selfhost_https_warn:
        '<strong>HTTPS is required</strong> for any access other than <code>http://localhost</code>. It is not only a security best practice: end-to-end encryption uses the browser <strong>WebCrypto API</strong> (<code>crypto.subtle</code>), which browsers only expose in a <em>secure context</em> — i.e. HTTPS (or localhost). Over plain HTTP on a real domain or IP the crypto API is unavailable and the app will not work — this affects <strong>smartphones in particular</strong>. Put a reverse proxy or tunnel with a valid TLS certificate in front (Caddy, nginx, Traefik, Cloudflare Tunnel, …) and serve the app over <code>https://</code>, with <code>APP_URL</code> and <code>CORS_ORIGINS</code> set to your <code>https://</code> domain.',
      selfhost_env_note:
        'You do <strong>not</strong> need Docker secrets to self-host — a plain <code>.env</code> file works. The app reads each secret from <code>&lt;NAME&gt;_FILE</code> when that is set, otherwise from the normal environment variable. Docker secrets are only used in the production Swarm deployment.',
      selfhost_min_h: 'Minimal (SQLite, local storage)',
      selfhost_min_p:
        'Everything in one container — no database, no external storage to connect. Best for a single user or a small private group. Data is kept in a local volume.',
      selfhost_min_create:
        '<strong>1.</strong> Create a file named <code>docker-compose.yaml</code>, paste this in and save:',
      selfhost_min_start: '<strong>2.</strong> Start it from the same folder:',
      selfhost_min_alt: 'Prefer a single command? Same setup, no compose file needed:',
      selfhost_min_after:
        '<strong>3.</strong> Open <code>http://localhost:3065</code> and register the first account. <strong>Change <code>JWT_SECRET</code> and <code>ENCRYPTION_KEY</code></strong> before exposing the app publicly — the defaults are public and insecure. Set <code>ALLOW_REGISTRATION=false</code> after registering to stop new sign-ups.',
      code_copy: 'Copy',
      code_copied: 'Copied!',
      selfhost_complete_h: 'Complete (PostgreSQL + tunnel)',
      selfhost_complete_p:
        'For a public deployment: PostgreSQL for the database and a Cloudflare (or any) tunnel in front. Use <code>docker-compose-complete-example.yml</code> as the starting point, set your own values in a <code>.env</code> file next to it, then run:',
      selfhost_complete_vars:
        'At minimum set <code>JWT_SECRET</code>, <code>ENCRYPTION_KEY</code>, <code>DB_PASSWORD</code>, <code>APP_URL</code> and <code>CORS_ORIGINS</code>. With <code>USER_STORAGE_ENABLED=true</code> each account connects its own S3/WebDAV storage; leave it <code>false</code> to store vaults locally.',

      /* plans & billing */
      plan: 'Plan',
      current_plan: 'Current plan',
      plan_free: 'Free — {free}',
      plan_plus_name: '{gb} GB',
      plan_valid_until: 'Valid until',
      upgrade_plus_gb: 'Get {gb} GB',
      upgrade_plus_priced: 'Get {gb} GB — {price}',
      plan_donation_note:
        'A voluntary donation toward storage & server costs — websidian is non-profit.',
      donate: 'Donate',
      commercial_use_note:
        'Commercial use requires a paid plan. For commercial licensing, get in touch:',
      manage_billing: 'Manage subscription',
      billing_unavailable: 'Paid upgrades are currently unavailable.',
      billing_error: 'Could not start the donation. Please try again.',
      checkout_success: 'Thank you — your plan is now active.',
      checkout_canceled: 'Checkout canceled. No changes were made.',
      plan_privileged_hint: 'You have complimentary top-tier access — no payment required.',
      plan_warn_expiring:
        'Your plan will not renew and ends in {days} day(s). Donate again to keep it, or reduce your vault to {free} — otherwise your account will be deleted.',
      plan_blacklisted:
        'Your vault is over the free {free} limit without an active plan. Upgrade or reduce your vault to {free}, or your account will be deleted.',
      choose_plan: 'Choose your plan',
      choose_plan_hint:
        'Start free with {free}, or get more storage. You can change this anytime in your dashboard.',
      plan_free_card: 'Free',
      plan_free_desc: '{free} of storage. No payment required.',
      plan_plus_card: 'More storage',
      plan_plus_desc:
        'More encrypted storage. A voluntary donation toward storage & server costs (billed annually).',
      continue_free: 'Continue with free {free}',
      upgrade_pay: 'Upgrade & pay',

      /* modal defaults */
      ok: 'OK',
      cancel: 'Cancel',

      /* flashes / prompts */
      saved: 'Saved',
      reloaded_latest: 'Reloaded latest version',
      save_cancelled: 'Save cancelled',
      network_error: 'Network error. Please try again.',
      rate_limited_title: 'Too many requests',
      rate_limited: 'Too many requests. Please slow down and try again in a moment.',
      rate_limited_retry: 'Too many requests. Please wait {seconds}s and try again.',
      wrong_password: 'Incorrect password. Account was not deleted.',
      could_not_delete: 'Could not delete account.',
      need_extension: 'Please include a file extension (e.g. .excalidraw).',
      could_not_create: 'Could not create file',
      could_not_move: 'Could not move item',
      moved_to: 'Moved to {target}',
      vault_root: 'Vault root',
      uploaded_n: 'Uploaded {n} file(s)',
      imported_n: 'Imported {n} file(s)',
      preparing_download: 'Preparing vault download…',
      export_failed: 'Could not export your vault. Please try again.',
      download_failed: 'Could not download. Please try again.',
      opening_file: 'Opening…',
      uploading: 'Uploading…',
      importing: 'Importing…',
      import_title: 'Import folders',
      import_choose_hint: 'Import a whole vault to get started, or add more folders to an existing vault. The folder structure is preserved.',
      import_folder: 'Folder',
      import_folder_desc: 'Pick a whole folder. It uploads in resumable chunks with the structure preserved — your browser will ask you to confirm.',
      import_resume_note: 'Large uploads resume automatically if the connection drops or the page reloads.',
      import_limit_note: 'Limits: up to {maxImportTotal} total per import, {maxUploadSize} per file, and {maxImportFiles} files.',
      import_total_too_large: 'The selected files total {total}, but a single import is limited to {maxImportTotal}. Please select less.',
      too_many_files: 'You selected {count} files, but a single import is limited to {maxImportFiles}. Please import fewer files.',
      file_too_large: '“{name}” is too large to upload. Each file is limited to {maxUploadSize}.',
      up_title: 'Uploading folder',
      up_pause_all: 'Pause all',
      up_resume_all: 'Resume all',
      up_retry_all: 'Retry failed',
      up_cancel_all: 'Cancel all',
      up_pause: 'Pause',
      up_resume: 'Resume',
      up_cancel: 'Cancel',
      up_retry: 'Retry',
      up_eta: 'ETA',
      up_files_count: '{done} / {total} files',
      up_status_queued: 'Queued',
      up_status_uploading: 'Uploading',
      up_status_paused: 'Paused',
      up_status_complete: 'Done',
      up_status_error: 'Failed',
      up_status_retrying: 'Retrying',
      up_status_resuming: 'Resuming',
      up_done_all: 'All {n} file(s) uploaded.',
      up_done_partial: '{ok} uploaded, {failed} failed. Retry the failed files below.',
      up_skipped_note: '{n} system file(s) skipped (e.g. .DS_Store)',
      progress_files: '{done} / {total} files',
      export_progress: 'Exporting vault…',
      export_packaging: 'Packaging archive…',
      delete_progress: 'Deleting…',
      deleting: 'Deleting…',
      title_trash: 'Open the trash to restore or permanently delete items',
      tool_trash: 'Trash',
      trash_title: 'Trash',
      trash_hint:
        'Deleted items are kept here so you can restore them. Emptying the trash deletes everything in it permanently.',
      trash_restore: 'Restore',
      trash_empty: 'Empty trash',
      trash_empty_state: 'The trash is empty.',
      trash_load_failed: 'Could not load the trash.',
      trash_restored: 'Restored “{name}”.',
      trash_restore_failed_title: 'Restore failed',
      trash_restore_failed_msg: 'The item could not be restored. Please try again.',
      trash_empty_confirm:
        'Permanently delete everything in the trash? This cannot be undone.',
      trash_emptying: 'Emptying trash…',
      trash_emptied: 'Trash emptied.',
      trash_empty_failed_title: 'Could not empty trash',
      trash_empty_failed_msg:
        'Something went wrong while emptying the trash. Please try again.',
      delete_failed_title: 'Delete failed',
      delete_failed_msg: 'The item could not be deleted. Please try again.',
      upload_failed_title: 'Upload failed',
      upload_failed_msg: 'Something went wrong while uploading. Please try again.',
      request_timeout: 'The upload took too long and was stopped. Check your connection and try with fewer or smaller files.',
      network_error: 'Network error — the upload could not be completed. Please try again.',
      import_failed_title: 'Import failed',
      import_failed_msg: 'Something went wrong while importing. Please try again.',
      open_failed_title: 'Could not open file',
      open_failed_msg: 'Something went wrong while opening this file. Please try again.',
      no_matches: 'No matches',

      /* tabs */
      tabs_aria: 'Open files',
      close_tab: 'Close tab',
      tab_unsaved: 'Unsaved changes',
      tabs_limit: 'Tab limit reached ({max}). Close a tab to open another.',
      tabs_count_tip:
        'Open tabs. Up to {max} files can be open at once — this limit protects your storage connection (e.g. WebDAV) from being overloaded by too many open files. Close a tab to open another.',
      tabs_count_tip_adjust:
        'Open tabs ({max} max). Click to change the limit in File storage settings.',
      tabs_setting_title: 'Open tabs',
      tabs_setting_hint:
        'The maximum number of files you can keep open at once. A higher limit opens more concurrent connections to your storage. You can set up to 25.',
      tabs_setting_default: 'Default: {n}. Maximum: {max}.',
      tabs_setting_saved: 'Open-tab limit updated.',
      autosave_setting_title: 'Autosave',
      autosave_setting_label: 'Automatically save changes as you edit',
      autosave_setting_hint:
        'When on, edits to notes, drawings and boards are saved to your storage a couple of seconds after you stop typing — nothing is kept only in this browser, so every device stays in sync. When off, use Save (or Ctrl/Cmd+S). Writes are throttled to protect your storage connection.',
      autosave_saved: 'Autosave setting updated.',
      sync_enc_title: 'File encryption',
      sync_enc_label: 'Encrypt my files',
      sync_enc_hint:
        'On (recommended): files are encrypted in your browser, so your storage provider only ever holds unreadable data. Off: files are stored exactly as they are, so you can open them with other apps directly from your storage. Switching applies to your <strong>whole vault</strong> — every file already in storage is converted too, which can take a while on a large vault. Your chats stay encrypted either way, and you can switch back at any time.',
      sync_enc_off_notice:
        'Encryption is off. Your files are stored unencrypted and anyone with access to your storage can read them.',
      sync_enc_off_title: 'Turn off file encryption?',
      sync_enc_off_confirm:
        'This decrypts your whole vault: every file already in your storage is rewritten unencrypted, and so is everything you save from now on. Anyone who can read your storage can then read them. Your chats stay encrypted. On a large vault this takes a while, and you can turn encryption back on at any time.',
      sync_enc_off_ok: 'Decrypt my vault',
      sync_enc_on_title: 'Turn on file encryption?',
      sync_enc_on_confirm:
        'This encrypts your whole vault: every file already in your storage is rewritten as encrypted, and so is everything you save from now on. Your storage provider can then no longer read any of it. On a large vault this takes a while — every file is downloaded, encrypted in your browser and written back.',
      sync_enc_on_ok: 'Encrypt my vault',
      sync_enc_resume_note:
        'A conversion was not finished, so some files are still in the other form. They are perfectly readable here — run it again to finish the rest.',
      sync_enc_resume_btn: 'Finish conversion',
      sync_enc_converting_on: 'Encrypting your vault…',
      sync_enc_converting_off: 'Decrypting your vault…',
      sync_enc_convert_listing: 'Looking at your files…',
      sync_enc_convert_done: 'Vault converted. {n} file(s) rewritten.',
      sync_enc_convert_cancelled:
        'Conversion stopped. {n} file(s) were converted; the rest are unchanged and still readable. Use “Finish conversion” to complete it.',
      sync_enc_convert_partial:
        '{n} file(s) converted, {failed} could not be converted. Those are unchanged and still readable — use “Finish conversion” to try them again.',
      sync_enc_convert_failed_title: 'Conversion incomplete',
      sync_enc_convert_failed: 'Your vault could not be converted.',
      autosave_conflict:
        'Autosave paused: this file was changed on another device. Save manually to resolve.',
      last_saved_saving: 'Saving…',
      last_saved_unsaved: 'Unsaved changes',
      last_saved_prefix: 'Saved {when}',
      saved_just_now: 'just now',
      saved_secs_ago: '{count}s ago',
      saved_mins_ago: '{count} min ago',
      saved_hours_ago: '{count} h ago',
      saved_days_ago: '{count} d ago',
      tab_unsaved_title: 'Close without saving?',
      tab_unsaved_msg: '“{name}” has unsaved changes. Close it anyway?',
      discard: 'Discard',

      prompt_new_note_title: 'New note',
      prompt_new_note_ph: 'Note name',
      prompt_new_file_title: 'New drawing',
      prompt_new_file_msg: 'Name your drawing — defaults to .excalidraw if no extension is given.',
      prompt_new_file_ph: 'drawing name',
      prompt_new_folder_title: 'New folder',
      prompt_new_folder_ph: 'Folder name',
      prompt_rename_ph: 'New name',
      confirm_delete_msg: 'Delete "{name}"? This cannot be undone.',
      conflict_file_title: 'File changed elsewhere',
      conflict_file_msg:
        'This file was changed elsewhere since you opened it. Overwrite with your version, or reload the latest?',
      overwrite: 'Overwrite',
      reload_latest: 'Reload latest',
      conflict_drawing_title: 'Drawing changed elsewhere',
      conflict_drawing_msg:
        'This drawing was changed elsewhere since you opened it. Overwrite with your version?',
      tool_kanban: 'Kanban board',
      title_new_kanban: 'Create a new Kanban board with customizable columns',
      ctx_new_kanban: 'New Kanban board',
      prompt_new_kanban_title: 'New Kanban board',
      prompt_new_kanban_msg:
        'Name your board — defaults to .kanban if no extension is given.',
      prompt_new_kanban_ph: 'board name',
      conflict_kanban_title: 'Board changed elsewhere',
      conflict_kanban_msg:
        'This board was changed elsewhere since you opened it. Overwrite with your version?',
      kanban_confirm_title: 'Delete',
      kanban_default_col1: 'To Do',
      kanban_default_col2: 'In Progress',
      kanban_default_col3: 'Done',
      kanban_add_column: 'Add column',
      kanban_add_card: 'Add card',
      kanban_column_title_ph: 'Column title',
      kanban_card_title_ph: 'Card title',
      kanban_card_desc_ph: 'Description (optional)',
      kanban_delete_column: 'Delete column',
      kanban_delete_card: 'Delete card',
      kanban_save_card: 'Save',
      kanban_cancel: 'Cancel',
      kanban_confirm_delete_column: 'Delete this column and all its cards?',
      kanban_empty: 'No cards yet',
      kanban_link_note: 'Linked note',
      kanban_link_none: '(none)',
      kanban_url: 'Link (URL)',
      kanban_url_ph: 'https://…',
      kanban_due: 'Due date',
      kanban_open_note: 'Open linked note',
      kanban_open_url: 'Open link',
      kanban_new_note: 'Create & link a new note',
      kanban_drag_column: 'Drag to reorder column',
      prompt_new_kanban_note_title: 'New linked note',
      prompt_new_kanban_note_msg:
        'Name the note — defaults to .md and is linked to this card.',
      calendar_due_card: '{card} — {board}',
      del_acc_msg:
        'This permanently deletes your account and ALL your notes and files. Enter your password to confirm.',
      del_acc_ph: 'Your password',
      del_acc_ok: 'Delete forever',

      /* auth */
      signin: 'Sign in',
      username: 'Username',
      password: 'Password',
      continue: 'Continue',
      twofa_title: 'Two-factor code',
      twofa_help: 'Enter the 6-digit code from your authenticator app.',
      code: 'Code',
      verify_signin: 'Verify & sign in',
      no_account: 'No account?',
      create_one: 'Create one',
      create_account: 'Create account',
      reg_username_hint: '3–32 chars: letters, numbers, dashes, underscores.',
      reg_password_hint: 'At least 8 characters.',
      setup_2fa: 'Set up two-factor auth',
      setup_2fa_help:
        'Scan the QR code with your authenticator app, or enter the secret manually.',
      secret: 'Secret',
      copy: 'Copy',
      reg_pwmanager_before: 'Tip: use a password manager such as',
      reg_pwmanager_after:
        'to store your password, recovery key and TOTP secret. Your vault is end-to-end encrypted: if you lose your password, only the recovery key can restore access — so keep them safe.',
      reg_browser_support:
        'Best tested on Chromium browsers (Chrome, Brave) and Firefox. Your browser must support the Web Crypto API.',
      verification_code: 'Verification code',
      confirm_finish: 'Confirm & finish',
      have_account: 'Already have an account?',

      /* landing */
      nav_signin: 'Sign in',
      nav_create: 'Create account',
      nav_plans: 'Plans',
      nav_docs: 'Docs',
      home: 'Home',
      back_home: 'Back to home',
      back_to_vault: 'Back to vault',
      why_title: 'Why websidian — and what it is not',
      why_not:
        'websidian is an independent open-source project. It is not the original Obsidian (obsidian.md), not affiliated with it, and not a competitor. The name only describes the idea: an Obsidian-style markdown vault you open in any browser.',
      why_reason:
        'The original Obsidian keeps notes locally on each device and relies on a sync service to keep them aligned. In many companies you simply cannot install private sync clients or extra apps on enterprise laptops — so that setup is impossible. A browser is almost always available, so your vault stays reachable. Nothing to install, no local storage used on your phone or PC, and no encrypted backups for you to manage. Everything is end-to-end encrypted in your browser, so the server only ever stores unreadable ciphertext.',
      why_brain:
        'It is intentionally simple — just what you need in daily work and private life. The human brain is made for having ideas, not for holding them. This is your second brain.',
      why_learn_more: 'Read the documentation →',
      pricing_title: 'Simple, end-to-end encrypted storage',
      pricing_lead:
        'Start free with {free}. Need more room? Make a voluntary donation — every plan is end-to-end encrypted, readable only by you.',
      pricing_free_name: 'Free',
      pricing_free_amount: '{free}',
      pricing_free_desc: 'End-to-end encrypted storage. No payment required.',
      pricing_plus_desc:
        'End-to-end encrypted storage. A voluntary donation toward storage & server costs.',
      pricing_donation_note:
        'websidian is a non-profit open-source project. The contribution is a voluntary donation to help cover storage and server costs — not a commercial purchase.',
      pricing_per_year: ' / year',
      pricing_more: 'Need more storage?',
      pricing_contact_us: 'Contact us.',
      cat_hero_line:
        'Dogs sniff things out. Cats keep secrets. Your notes are end-to-end encrypted and guarded by a cat.',
      hero_title: 'Your knowledge vault, in the browser.',
      hero_lead:
        'websidian is an open-source, privacy-first knowledge vault you reach from any browser. Take notes, organize nested folders, sketch with Excalidraw and read PDFs — all online, with nothing to install. Everything is end-to-end encrypted in your browser, so only you can read your vault — not even the server can. The Cat Agent, a private AI that can run fully on your own computer, answers questions about your notes and creates, edits, renames or deletes them for you.',
      hero_open: 'Open your vault',
      hero_create_free: 'Create a free account',
      hero_selfhost: 'Self-hosting',
      diff_title: 'How it differs from Obsidian',
      diff_lead:
        'The original Obsidian is a desktop app that keeps your notes offline on each device and relies on a separate sync service to keep them in step. websidian flips that around: your vault lives online, end-to-end encrypted, and you simply log in.',
      card_nosync_h: 'Nothing to sync',
      card_nosync_p:
        'There is no sync to set up or pay for. Your notes are always in one place — log in from a laptop, PC or phone and pick up exactly where you left off.',
      card_browser_h: 'Browser-native',
      card_browser_p:
        'Built for the cloud and the browser instead of an offline desktop install. Open a tab on any device and your full vault is there.',
      card_secure_h: 'Account-based & secure',
      card_secure_p:
        'Access is protected by your account with required two-factor authentication (2FA). Privacy comes first — no tracking, no analytics.',
      card_enc_h: 'Zero-knowledge encryption',
      card_enc_p:
        'Your notes, drawings and files are encrypted in your browser with AES-256-GCM. The server only ever receives ciphertext, so nobody — not even us — can read your vault. Your storage credentials and AI keys are encrypted the same way.',
      card_oss_h: 'Open source',
      card_oss_p:
        'The full source code is public. Use the hosted version or self-host it yourself from the published container image.',
      features_title: 'Features',
      features_lead:
        'All the everyday building blocks of the original offline Obsidian — available online.',
      feat_notes: 'Markdown notes with live preview',
      feat_folders: 'Nested folders to organize your vault',
      feat_links: 'Wiki-style links between notes',
      feat_weblinks: 'Web link manager — save & reopen trusted links',
      feat_contacts: 'Contacts — vCard address books, import & export for your phone',
      feat_kanban: 'Kanban boards — plan visually, cards link to your notes',
      feat_chat:
        'End-to-end encrypted chat — send files & whole folders that save straight into your vault',
      feat_excalidraw: 'Excalidraw drawing integration',
      feat_pdf: 'Built-in PDF viewer',
      feat_epub: 'EPUB e-book reader',
      feat_attach: 'Attachments & file uploads',
      feat_search: 'Full-text search that runs in your browser',
      feat_export: 'Export your whole vault as a decrypted zip',
      feat_2fa: 'Two-factor authentication (2FA)',
      feat_enc: 'Zero-knowledge end-to-end encryption',
      feat_recovery: 'Recovery key to restore access if you forget your password',
      feat_themes: 'Light & dark themes',
      e2e_title: 'Zero-knowledge by design',
      e2e_lead:
        'Your vault is encrypted and decrypted entirely in your browser. Your password never leaves your device, and the server only ever stores ciphertext it cannot read.',
      e2e_point_keys_h: 'Only you hold the keys',
      e2e_point_keys_p:
        'Your encryption key is derived from your password in your browser and is never sent to the server. We physically cannot read your notes, drawings or files.',
      e2e_point_recovery_h: 'Keep your recovery key safe',
      e2e_point_recovery_p:
        'When you sign up you receive a one-time recovery key. It is the only way back in if you ever forget your password. Store it somewhere safe.',
      e2e_point_lost_h: 'Lost password, lost data',
      e2e_point_lost_p:
        'Because nobody but you can decrypt your vault, we cannot reset your password for you. If you lose both your password and your recovery key, the data is gone for good.',
      cta_title: 'Ready to start?',
      capacity_left_before: '',
      capacity_left_after:
        'registration spots remaining — capacity is limited while we scale.',

      /* footer */
      footer_love_pre: 'Developed with',
      footer_love_post: 'by',
      footer_source: 'Source code (Github)',
      footer_github: 'GitHub',
      footer_deploy: 'Deployment',
      footer_imprint: 'Imprint',
      footer_privacy: 'Privacy',
      footer_agb: 'AGB',
      footer_dev: 'For contributors',
      footer_codetriage: 'Help triage issues on CodeTriage',
      footer_deltachat: 'DeltaChat channel',
      footer_disclaimer:
        'websidian is an independent, separate open-source project. It has no connection, affiliation, or partnership with Obsidian (obsidian.md). “Obsidian" is a trademark of its respective owner and is referenced here only for comparison.',

      /* Developer area (account dashboard + docs) */
      dev_title: 'Developer area',
      dev_hint:
        'websidian is open source. Help triage issues or join the contributor chat.',
      dev_codetriage: 'Help triage issues on CodeTriage',
      dev_deltachat: 'DeltaChat channel',
      dev_h: 'Developer area',
      dev_p: 'websidian is open source and community-driven. Help triage issues or join the contributor chat.',
      dev_deltachat_pre: 'Chat with contributors on our',
      dev_env_note:
        "Both links are configurable via the <code>CODETRIAGE_BADGE</code> and <code>DELTACHAT_CHANNEL</code> environment variables; unset, they fall back to the upstream project's own badge and channel.",

      /* Imprint page */
      imp_title: 'Legal Notice (Imprint)',
      imp_intro:
        'Information pursuant to § 5 ECG and § 24 Austrian Media Act (Austria)',

      imp_s1_h: 'Service Provider / Media Owner / Responsible for Content',
      imp_s1_p1: 'Fabian Waismayer<br />Vienna<br />Austria',
      imp_s1_p2:
        'E-mail: <a href="mailto:websidian@proton.me">websidian@proton.me</a>',

      imp_s2_h: 'Project',
      imp_s2_name: 'Websidian – Open Source Online Service',
      imp_s2_p1:
        'The publicly available online service is operated and maintained by the service provider named above. The underlying software is open source and additionally developed with contributions from the community.',

      imp_s3_h: 'Liability',
      imp_s3_p1:
        'Despite careful preparation of the content, no guarantee is given for accuracy, completeness, or timeliness.',
      imp_s3_p2:
        'The operators of external links are solely responsible for their content.',

      /* Privacy page */
      pp_title: 'Privacy Policy',

      pp_s1_h: '1. General',
      pp_s1_p1:
        'Websidian is an open-source online service designed to process as little personal data as possible.',

      pp_s2_h: '2. User Account',
      pp_s2_p1: 'A user account is required to use the service.',
      pp_s2_p2: 'Only the following data is stored:',
      pp_s2_li1: 'freely chosen username',
      pp_s2_li2: 'password hash (no plaintext password)',
      pp_s2_li3: 'mandatory two-factor authentication data',
      pp_s2_li4:
        'encrypted connection details for the storage you connect (host, keys) — stored encrypted, never in plaintext',
      pp_s2_p3: 'Registration with an email address or real name is not required.',

      pp_s3_h: '3. Content and Encryption',
      pp_s3_p1:
        'All user data is encrypted by default using end-to-end encryption (E2E).',
      pp_s3_p2: 'The operator has no access to unencrypted user content.',
      pp_s3_p3: 'Decryption takes place exclusively on the users’ devices.',
      pp_s3_p4:
        'Your files are stored on the storage provider you connect yourself (e.g. your own S3 bucket or WebDAV/Nextcloud server) — not by websidian. websidian holds no copy of your files; it only stores the connection credentials for that storage, encrypted at rest.',

      pp_s4_h: '4. Technical Data',
      pp_s4_p1:
        'The service only processes technical data that is strictly necessary for its operation.',
      pp_s4_p2:
        'No permanent storage of IP addresses or similar access data takes place.',

      pp_s5_h: '5. Donations',
      pp_s5_p1:
        'websidian is a non-profit project. Voluntary donations are optional and handled entirely by an external provider (e.g. PayPal).',
      pp_s5_p2:
        'websidian does not process or store any payment or credit-card data.',
      pp_s5_p3: 'The donation provider’s own privacy policy applies.',

      pp_s6_h: '6. Data Security',
      pp_s6_p1:
        'The service uses technical and organizational security measures, in particular:',
      pp_s6_li1: 'end-to-end encryption of all content',
      pp_s6_li2: 'encrypted database storage',
      pp_s6_li3: 'mandatory two-factor authentication',
      pp_s6_li4: 'modern authentication methods',

      pp_s7_h: '7. Data Deletion',
      pp_s7_p1:
        'Users may delete their account and all associated data at any time, unless technical or legal restrictions apply.',

      pp_s8_h: '8. User Rights',
      pp_s8_p1:
        'Under applicable data protection law, users have in particular the right to:',
      pp_s8_li1: 'access',
      pp_s8_li2: 'rectification',
      pp_s8_li3: 'erasure',
      pp_s8_li4: 'restriction of processing',
      pp_s8_li5: 'complaint to a data protection authority',

      pp_s9_h: '9. Contact',
      pp_s9_p1:
        'Inquiries regarding data protection can be submitted via the contact address provided in the imprint.',

      /* AGB page */
      agb_title: 'Terms of Service',

      agb_s1_h: '1. General',
      agb_s1_p1:
        'This online service is operated as a privacy first, non-profit private open-source project. Use of the service is voluntary.',
      agb_s1_p2:
        'The operator aims to maintain high availability and targets an uptime of 99.9%. However, no specific level of availability or permanent operation of the service can be guaranteed.',

      agb_s2_h: '2. User Accounts',
      agb_s2_p1: 'Certain features may require the creation of a user account.',
      agb_s2_p2:
        'Users are responsible for maintaining the security of their account credentials.',
      agb_s2_p3:
        'The operator strives to implement appropriate technical and organizational security measures, including modern encryption methods, database security, and a two-factor authentication.',

      agb_s3_h: '3. Storage',
      agb_s3_p1: 'Each user receives a free storage allowance.',
      agb_s3_p2:
        'Additional storage may be unlocked through support payments. Available storage plans and limits are published on the website.',
      agb_s3_p3:
        'Users have no entitlement to future free storage increases or unchanged storage allocations.',

      agb_s4_h: '4. Availability',
      agb_s4_p1: 'The operator makes reasonable efforts to provide a reliable service.',
      agb_s4_p2:
        'Maintenance, technical issues, security measures, or service changes may result in temporary interruptions or limitations.',
      agb_s4_p3:
        'Planned maintenance or extended outages will be announced through the dashboard or other appropriate communication channels whenever possible.',

      agb_s5_h: '5. Acceptable Use',
      agb_s5_p1:
        'Users may not store, distribute, or make available any unlawful content through the service.',
      agb_s5_p2: 'This includes, but is not limited to, content that:',
      agb_s5_li1: 'violates applicable laws,',
      agb_s5_li2: 'contains malware or malicious code,',
      agb_s5_li3: 'infringes the rights of third parties,',
      agb_s5_li4: 'is used for abusive or fraudulent purposes.',
      agb_s5_p3:
        'The operator may remove content or restrict/suspend accounts if there is a reasonable suspicion of a violation of these Terms.',

      agb_s6_h: '6. Backups and Data Protection',
      agb_s6_p1: 'Users remain responsible for maintaining their own backups.',
      agb_s6_p2:
        'The operator may provide data export or download functionality. The availability of such functionality does not constitute a guarantee against data loss.',
      agb_s6_p3:
        'Despite reasonable technical safeguards, data loss cannot be completely ruled out.',

      agb_s7_h: '7. Liability',
      agb_s7_p1: 'The service is provided on a best-effort basis.',
      agb_s7_p2:
        'To the extent permitted by law, the operator shall not be liable for data loss, service interruptions, loss of profits, or any indirect damages.',
      agb_s7_p3:
        'Liability for intentional misconduct or gross negligence remains unaffected.',

      agb_s8_h: '8. Service Changes',
      agb_s8_p1:
        'The operator may modify, extend, restrict, or discontinue features of the service.',
      agb_s8_p2:
        'Users will be informed of significant changes whenever reasonably possible.',

      agb_s9_h: '9. Termination',
      agb_s9_p1: 'Users may delete their accounts at any time.',
      agb_s9_p2:
        'The operator may discontinue the service in whole or in part. Where reasonably possible, advance notice will be provided through the dashboard, project repository, or other appropriate communication channels.',

      agb_s10_h: '10. Contact',
      agb_s10_p1:
        'Questions regarding the service may be submitted using the contact information provided on the website.',
    },

    de: {
      lang_name: 'Deutsch',
      lang_switch: 'Sprache',

      search_placeholder: 'Notizen durchsuchen…',
      search_button: 'Suchen',
      search_exclude_label: 'Ordner von Suche ausschließen:',
      search_no_folders: 'Noch keine Ordner — erstelle einen, um die Suche zu filtern.',
      search_exclude_title: '„{name}“ und Unterordner ausschließen',
      search_excluded_title: 'Ausgeschlossen — klicken, um „{name}“ wieder einzuschließen',
      searching: 'Suche läuft…',
      searching_contents: 'Durchsuche Notizinhalte…',
      toggle_theme: 'Hell/Dunkel umschalten',
      account_storage: 'Konto & Speicher',
      logout: 'Abmelden',
      toggle_sidebar: 'Seitenleiste umschalten',
      resize_sidebar: 'Seitenleiste anpassen',

      tool_note: 'Notiz',
      tool_daily: 'Tagesnotiz',
      tool_template: 'Vorlage',
      tool_calendar: 'Kalender',
      tool_file: 'Zeichnung',
      tool_folder: 'Ordner',
      tool_upload: 'Dateien hochladen',
      tool_import: 'Ordner importieren',
      tool_export: 'Exportieren',
      tool_weblinks: 'Weblinks',
      tool_chat: 'Chat',
      title_new_chat: 'Einen Ende-zu-Ende-verschlüsselten Chat starten',
      chat_settings_title: 'Chat',
      nav_chat: 'Chat',
      chat_notif_group: 'Benachrichtigungen',
      chat_settings_about:
        'Chats sind Ende-zu-Ende-verschlüsselt. Nachrichten werden in deinem Browser verschlüsselt und der Verlauf wird nur in deinem eigenen verbundenen Dateispeicher gespeichert — niemals auf dem Server.',
      chat_notif_setting:
        'Eine Browser-Benachrichtigung anzeigen, wenn eine Chat-Nachricht eintrifft',
      chat_notif_hint:
        'Benachrichtigungen erscheinen, während websidian im Browser geöffnet ist. Du kannst sie jederzeit deaktivieren.',
      chat_sound_setting: 'Einen Ton abspielen, wenn eine Chat-Nachricht eintrifft',
      chat_sound_hint:
        'Ein kurzer Ton erklingt, wenn eine Nachricht eintrifft, während du nicht auf diese Unterhaltung schaust.',
      chat_notif_blocked_help:
        'Dein Browser blockiert Benachrichtigungen für diese Seite, daher können wir sie nicht aktivieren. Erlaube Benachrichtigungen für diese Seite in den Browser-Einstellungen (Schloss-/Info-Symbol in der Adressleiste → Benachrichtigungen → Erlauben), lade die Seite neu und versuche es erneut.',
      chat_disabled: 'Chat ist auf dieser Instanz deaktiviert.',
      chat_new_title: 'Neuer Chat',
      chat_start: 'Starten',
      chat_new_placeholder: 'Benutzername deines Chat-Partners',
      chat_starting: 'Chat wird gestartet…',
      chat_err_bad_username:
        'Gib einen gültigen Benutzernamen ein (3–32 Buchstaben oder Zahlen).',
      chat_err_self: 'Du kannst keinen Chat mit dir selbst starten.',
      chat_err_no_user:
        'Benutzer nicht gefunden oder Chat noch nicht aktiviert.',
      chat_err_empty: 'Nachricht ist leer.',
      chat_err_too_long: 'Nachricht ist zu lang.',
      chat_err_send: 'Nachricht konnte nicht gesendet werden.',
      chat_err_history: 'Der Chat-Verlauf konnte nicht geladen werden.',
      chat_err_attachment: 'Anhang konnte nicht geöffnet werden.',
      chat_no_vault_files:
        'In deinem Tresor gibt es noch keine Dateien zum Senden.',
      chat_pick_vault: 'Tresor-Datei senden',
      chat_pick_search: 'Dateien suchen…',
      chat_attach_image: 'Ein Bild senden',
      chat_attach_vault: 'Eine Tresor-Datei senden',
      chat_send_weblinks: 'Weblinks senden (CSV)',
      chat_import_weblinks: 'In Weblinks importieren',
      chat_import_folder: 'In Tresor importieren',
      chat_import_folder_title: 'Ordner importieren',
      chat_import_folder_confirm:
        '„{name}“ in deinen Tresor entpacken? Die Dateien und die Ordnerstruktur werden in deinen verbundenen Speicher hochgeladen.',
      chat_folder_imported: '{n} Datei(en) in deinen Tresor importiert.',
      chat_folder_empty: 'Dieses Archiv ist leer — nichts zu importieren.',
      chat_import_file: 'In Tresor importieren',
      chat_import_file_title: 'Datei importieren',
      chat_import_file_confirm:
        '„{name}“ in deinen Tresor speichern? Sie wird in deinen verbundenen Speicher hochgeladen.',
      chat_file_imported: '„{name}“ in deinen Tresor importiert.',
      chat_placeholder: 'Nachricht schreiben…',
      chat_send: 'Senden',
      chat_typing: '{user} schreibt…',
      chat_connected: 'Verbunden',
      chat_reconnecting: 'Verbindung wird wiederhergestellt…',
      chat_sent_image: 'Hat ein Bild gesendet',
      chat_sent_file: 'Hat eine Datei gesendet',
      chat_notif_title: 'Neue Nachricht von {user}',
      chat_notif_denied:
        'Benachrichtigungen sind in deinen Browser-Einstellungen blockiert.',
      chat_e2e_note:
        'Ende-zu-Ende-verschlüsselt. Nur in deinem verbundenen Speicher gespeichert — niemals auf unseren Servern oder in einer Datenbank. Du behältst die volle Kontrolle.',
      chat_open: 'Öffnen',
      chat_download: 'Herunterladen',
      chat_clear: 'Chat löschen',
      chat_confirm_title: 'Löschen',
      chat_delete_msg: 'Nachricht löschen',
      chat_delete_confirm:
        'Diese Nachricht löschen? Das kann nicht rückgängig gemacht werden.',
      chat_clear_confirm:
        'Die gesamte Unterhaltung und alle zugehörigen Dateien löschen? Das kann nicht rückgängig gemacht werden.',
      chat_cleared: 'Unterhaltung gelöscht.',
      chat_err_delete: 'Löschen fehlgeschlagen. Bitte erneut versuchen.',
      chat_block_group: 'Blockierte Benutzer',
      chat_block_hint:
        'Blockierte Benutzer können dir keine Nachrichten senden. Sie werden nicht darüber informiert, dass sie blockiert sind.',
      chat_block_placeholder: 'Benutzername',
      chat_block_btn: 'Blockieren',
      chat_block_none: 'Du hast niemanden blockiert.',
      chat_unblock: 'Freigeben',
      chat_err_not_setup:
        'Dieser Benutzer existiert, hat den Chat aber noch nicht geöffnet. Bitte ihn, websidian einmal zu öffnen — online sein muss er nicht.',
      chat_new_message: 'Neue Nachricht von @{user}',
      chat_launcher_title: 'Chats',
      chat_launcher_new_group: 'Neuen Chat starten',
      chat_launcher_existing_group: 'Deine Unterhaltungen',
      chat_launcher_empty: 'Noch keine Unterhaltungen. Starte oben eine.',
      chat_launcher_search: 'Benutzernamen eingeben…',
      chat_launcher_start: 'Chat starten',
      chat_attach_folder: 'Einen Tresor-Ordner senden',
      chat_pick_folder: 'Einen Tresor-Ordner senden',
      chat_no_vault_folders: 'Es gibt noch keine Ordner in deinem Tresor zum Senden.',
      chat_zipping_folder: 'Ordner wird gepackt…',
      kanban_launcher_title: 'Kanban-Boards',
      kanban_launcher_new: 'Neues Board',
      kanban_launcher_empty: 'Noch keine Boards. Erstelle oben eins.',
      kanban_launcher_open_group: 'Ein Board öffnen',
      tool_graph: 'Graph',
      group_show: 'Diese Gruppe einblenden',
      group_hide: 'Diese Gruppe ausblenden',
      group_create: 'Erstellen',
      group_view: 'Ansicht',
      group_manage: 'Verwalten',
      tools_actions: 'Aktionen',
      tools_toggle_hide: 'Aktionen ausblenden',
      tools_toggle_show: 'Aktionen einblenden',
      tools_resize: 'Aktionsbereich anpassen',
      title_new_daily: 'Heutige Tagesnotiz erstellen oder öffnen',
      title_new_template: 'Wiederverwendbare Notizvorlage im Ordner „Templates“ erstellen',
      title_calendar: 'Kalender der Dateien nach Tag öffnen',
      calendar_title: 'Kalender',
      calendar_intro:
        'Jeder Tag zeigt die Dateien, die du erstellt oder geändert hast. Wähle einen Tag, um sie zu sehen und zu öffnen.',
      calendar_prev: 'Vorheriger Monat',
      calendar_next: 'Nächster Monat',
      calendar_today: 'Heute',
      calendar_loading: 'Kalender wird geladen…',
      calendar_failed: 'Kalender konnte nicht geladen werden.',
      calendar_day_empty: 'An diesem Tag wurden keine Dateien geändert.',
      calendar_files_n: '{n} Dateien',
      template_pick_title: 'Vorlage wählen',
      template_pick_hint:
        'Mit einer leeren Notiz beginnen oder eine deiner Vorlagen aus dem Ordner „Templates“ wählen.',
      template_blank: 'Leere Notiz',
      template_load_failed:
        'Vorlage konnte nicht geladen werden; leere Notiz erstellt.',
      prompt_new_template_title: 'Neue Vorlage',
      prompt_new_template_msg:
        'Vorlagen werden im Ordner „Templates“ gespeichert. Nutze {{date}}, {{time}} und {{title}} als Platzhalter.',
      daily_notes_title: 'Tagesnotizen',
      daily_path_hint:
        'Ordner, in dem „Tagesnotiz“ die heutige Notiz speichert. Die Datei wird nach dem Datum benannt (z. B. 2026-07-09.md).',
      daily_path_label: 'Ordner für Tagesnotizen',
      daily_path_ph: 'Daily',
      daily_path_save: 'Ordner für Tagesnotizen speichern',
      daily_path_saved: 'Ordner für Tagesnotizen gespeichert.',
      title_graph: 'Wikilink-Graph öffnen',
      graph_title: 'Graph',
      graph_empty: 'Noch keine Notizen für den Graph. Erstelle Notizen und verbinde sie mit [[Wikilinks]].',
      graph_hint: 'Auf einen Punkt tippen, um den Namen zu sehen, dann auf den Namen tippen zum Öffnen.',
      graph_zoom_in: 'Vergrößern',
      graph_zoom_out: 'Verkleinern',
      graph_refresh: 'Graph neu aufbauen',
      graph_building: 'Graph wird erstellt…',
      graph_failed: 'Graph konnte nicht erstellt werden.',
      title_new_note: 'Neue Markdown-Notiz erstellen',
      title_new_file: 'Neue Excalidraw-Zeichnung erstellen',
      title_new_folder: 'Neuen Ordner erstellen',
      title_upload: 'Dateien von deinem Computer hochladen',
      title_import: 'Ordner oder ganzen Tresor (.zip) importieren',
      title_export: 'Gesamten Tresor als .zip herunterladen',
      title_weblinks: 'Weblink-Verwaltung öffnen',
      selected_folder: 'Ausgewählter Ordner',
      files_aria: 'Dateien',

      /* Weblink-Verwaltung */
      weblinks_title: 'Weblinks',
      weblinks_intro:
        'Speichere Links einmal und erreiche sie danach immer aus deinem Tresor. Praktisch, damit du nie wieder einen Link vergisst — und sicherer: bewerte einen Link ein einziges Mal, speichere ihn und öffne danach immer genau diesen Link statt eines manipulierten.',
      weblinks_add: 'Link hinzufügen',
      weblinks_add_tip: 'Einen neuen Weblink hinzufügen',
      weblinks_import: 'CSV importieren (unterstütztes Format)',
      weblinks_import_tip: 'Links aus einer CSV-Datei importieren (Linky-Format unterstützt)',
      weblinks_export: 'CSV exportieren',
      weblinks_export_tip: 'Links als CSV exportieren (alle oder nach Kategorie)',
      weblinks_export_pick: 'Welche Links exportieren?',
      weblinks_export_all: 'Alle Links',
      weblinks_exported: 'Links exportiert',
      weblinks_del_cat: 'Kategorie löschen',
      weblinks_del_cat_tip: 'Eine Kategorie und alle ihre Links löschen',
      weblinks_del_cat_pick: 'Welche Kategorie löschen?',
      weblinks_del_cat_msg:
        'Kategorie „{category}“ und alle {n} Link(s) darin löschen? Das kann nicht rückgängig gemacht werden.',
      weblinks_del_cat_done: '{n} Link(s) gelöscht',
      weblinks_no_categories: 'Noch keine Kategorien.',
      weblinks_search: 'Links suchen…',
      weblinks_none: 'Noch keine Weblinks. Füge einen hinzu oder importiere eine CSV.',
      weblinks_count_n: '{n} Link(s)',
      weblinks_field_url: 'URL',
      weblinks_field_name: 'Name',
      weblinks_field_category: 'Kategorie',
      weblinks_category_ph: 'Kategorie suchen oder hinzufügen…',
      weblinks_field_description: 'Beschreibung',
      weblinks_field_username: 'Benutzername',
      weblinks_field_contact_name: 'Kontaktname',
      weblinks_field_contact_phone: 'Kontakttelefon',
      weblinks_field_contact_email: 'Kontakt-E-Mail',
      weblinks_field_notes: 'Notizen',
      weblinks_edit: 'Link bearbeiten',
      weblinks_delete_title: 'Link löschen',
      weblinks_delete_msg: 'Diesen Weblink löschen?',
      weblinks_invalid_url: 'Gib eine gültige http(s)-URL ein.',
      weblinks_open: 'Link öffnen',
      weblinks_copy: 'Link kopieren',
      weblinks_copied: 'Link kopiert',
      weblinks_copy_failed: 'Der Link konnte nicht kopiert werden.',
      weblinks_saved: 'Link gespeichert',
      weblinks_deleted: 'Link gelöscht',
      weblinks_imported_n: '{n} Link(s) importiert',
      weblinks_import_failed: 'Die CSV-Datei konnte nicht importiert werden.',
      weblinks_load_failed: 'Die Weblink-Verwaltung konnte nicht geöffnet werden.',
      /* Contacts (vCard) */
      tool_contacts: 'Kontakte',
      title_contacts: 'Deine vCard-Kontakte öffnen',
      contacts_title: 'Kontakte',
      contacts_toolbar: 'Kontakt-Aktionen',
      contacts_book: 'Adressbuch',
      contacts_book_tip: 'Adressbuch (.vcf-Datei)',
      contacts_new_book: 'Neues Adressbuch',
      contacts_new_book_tip: 'Ein neues, leeres Adressbuch (.vcf-Datei) anlegen',
      contacts_new_book_msg: 'Das Adressbuch wird als .vcf-Datei im Ordner „contacts“ gespeichert.',
      contacts_new_book_ph: 'z. B. Familie',
      contacts_create: 'Anlegen',
      contacts_del_book: 'Adressbuch löschen',
      contacts_del_book_tip: 'Dieses Adressbuch mit allen Kontakten löschen',
      contacts_del_book_msg: '{book} mit {n} Kontakt(en) löschen? Es wird in den Papierkorb verschoben.',
      contacts_add: 'Kontakt hinzufügen',
      contacts_add_tip: 'Einen neuen Kontakt hinzufügen',
      contacts_import: 'vCard importieren',
      contacts_import_tip: 'Kontakte aus .vcf-Dateien importieren (vCard 2.1, 3.0, 4.0)',
      contacts_export: 'vCard exportieren',
      contacts_export_tip: 'Dieses Adressbuch als .vcf-Datei für dein Handy herunterladen',
      contacts_search: 'Kontakte suchen…',
      contacts_count_n: '{n} Kontakt(e)',
      contacts_none: 'Noch keine Kontakte in diesem Adressbuch. Füge einen hinzu oder importiere eine vCard-Datei.',
      contacts_no_books: 'Noch keine Adressbücher. Lege eines an, füge einen Kontakt hinzu oder importiere eine vCard-Datei (.vcf).',
      contacts_no_books_short: 'Kein Adressbuch',
      contacts_no_match: 'Keine Kontakte passen zu deiner Suche.',
      contacts_field_given: 'Vorname',
      contacts_field_family: 'Nachname',
      contacts_field_fn: 'Anzeigename',
      contacts_fn_ph: 'Wird aus Vor- und Nachname gebildet, wenn leer',
      contacts_field_org: 'Organisation',
      contacts_field_title: 'Position',
      contacts_field_nickname: 'Spitzname',
      contacts_field_phones: 'Telefonnummern',
      contacts_field_emails: 'E-Mail-Adressen',
      contacts_field_phone: 'Telefonnummer',
      contacts_field_email: 'E-Mail',
      contacts_field_street: 'Straße',
      contacts_field_postal: 'Postleitzahl',
      contacts_field_city: 'Ort',
      contacts_field_region: 'Bundesland / Region',
      contacts_field_country: 'Land',
      contacts_field_bday: 'Geburtstag',
      contacts_field_url: 'Webseite',
      contacts_field_note: 'Notizen',
      contacts_field_address: 'Adresse',
      contacts_field_type: 'Typ',
      contacts_add_phone: 'Telefon hinzufügen',
      contacts_add_email: 'E-Mail hinzufügen',
      contacts_remove_row: 'Entfernen',
      contacts_type_cell: 'Mobil',
      contacts_type_home: 'Privat',
      contacts_type_work: 'Arbeit',
      contacts_type_fax: 'Fax',
      contacts_type_pager: 'Pager',
      contacts_type_other: 'Sonstige',
      contacts_edit: 'Kontakt bearbeiten',
      contacts_delete: 'Kontakt löschen',
      contacts_delete_msg: '{name} löschen?',
      contacts_deleted: 'Kontakt gelöscht',
      contacts_saved: 'Kontakt gespeichert',
      contacts_save_failed: 'Das Adressbuch konnte nicht gespeichert werden.',
      contacts_load_failed: 'Die Kontakte konnten nicht geöffnet werden.',
      contacts_err_empty: 'Gib mindestens einen Namen, eine Organisation, eine Telefonnummer oder eine E-Mail an.',
      contacts_err_email: 'Gib eine gültige E-Mail-Adresse ein.',
      contacts_err_book_name: 'Gib einen Namen für das Adressbuch ein.',
      contacts_err_book_exists: 'Ein Adressbuch mit diesem Namen existiert bereits.',
      contacts_book_created: 'Adressbuch angelegt',
      contacts_book_deleted: 'Adressbuch gelöscht',
      contacts_dup_title: 'Kontakte existieren bereits',
      contacts_dup_msg: '{n} von {total} importierten Kontakt(en) sind bereits in diesem Adressbuch. Was soll mit ihnen passieren?',
      contacts_dup_more: '…und {n} weitere',
      contacts_dup_overwrite_all: 'Alle überschreiben',
      contacts_dup_skip_all: 'Alle überspringen',
      contacts_import_failed: 'In den gewählten Dateien wurden keine Kontakte gefunden.',
      contacts_import_new_book: 'Neues Adressbuch anlegen',
      contacts_import_into: 'Zu {book} hinzufügen',
      contacts_import_pick: '{n} Kontakt(e) importieren in…',
      contacts_imported: 'Importiert: {added} neu, {overwritten} überschrieben, {skipped} übersprungen',
      contacts_export_v3: 'vCard 3.0 (empfohlen, die meisten Handys)',
      contacts_export_v21: 'vCard 2.1 (ältere Handys)',
      contacts_export_pick: 'Exportieren als…',
      contacts_exported: 'vCard exportiert',
      contacts_export_one: 'Diesen Kontakt exportieren',

      welcome: 'Willkommen',
      welcome_text:
        'Wähle eine Notiz in der Seitenleiste aus oder erstelle eine neue.',
      open_files: 'Dateien',
      open_files_title: 'Dateien anzeigen',
      view: 'Lesen',
      edit: 'Bearbeiten',
      save: 'Speichern',
      download: 'Herunterladen',
      title_toggle_view: 'Zwischen Bearbeiten und Lesen wechseln',
      no_preview: 'Für diesen Dateityp ist keine Vorschau verfügbar.',
      loading_editor: 'Editor wird geladen…',
      excalidraw_failed: 'Der Excalidraw-Editor konnte nicht geladen werden.',
      epub_prev: 'Vorherige Seite',
      epub_next: 'Nächste Seite',
      pdf_zoom_in: 'Vergrößern',
      pdf_zoom_out: 'Verkleinern',

      /* Markdown-Werkzeugleiste */
      md_bold_tip: 'Fett — Text in ** ** einfassen · z. B. **wichtig**',
      md_highlight_tip: 'Hervorheben — Text in == == einfassen · z. B. ==wichtig==',
      md_heading_tip: 'Überschrift — Ebene wählen (#, ##, …) · z. B. # Titel',
      md_list_tip: 'Aufzählung — Zeile mit „- " beginnen · z. B. - Eintrag',
      md_check_tip: 'Aufgabenliste — Zeile mit „- [ ] " beginnen · z. B. - [ ] Aufgabe',
      md_image_tip: 'Bild einbetten — ![[Datei]] · z. B. ![[diagramm.png]]',
      md_wikilink_tip: 'Interner Link — [[Notiz]] · z. B. [[The System]]',
      wikilink_no_match: 'Keine passenden Notizen',

      rename: 'Umbenennen',
      ctx_new_note: 'Neue Notiz',
      ctx_new_file: 'Neue Zeichnung',
      ctx_new_folder: 'Neuer Ordner',
      ctx_upload: 'Dateien hierher hochladen',
      ctx_import: 'Ordner hierher importieren',
      ctx_download: 'Herunterladen',
      delete: 'Löschen',
      copy: 'Kopieren',

      /* Dashboard / Einstellungen */
      settings: 'Einstellungen',
      open_settings: 'Einstellungen',
      settings_search: 'Einstellung suchen…',
      settings_no_results: 'Keine Einstellung passt zu deiner Suche.',
      nav_general: 'Allgemein',
      nav_storage: 'Dateispeicher',
      nav_account: 'Konto',
      nav_back: 'Einstellungen',
      appearance: 'Darstellung',
      theme: 'Design',
      theme_light: 'Hell',
      theme_dark: 'Dunkel',
      theme_cat: 'Katze',
      font_size: 'Schriftgröße',
      font_small: 'Klein',
      font_default: 'Standard',
      font_large: 'Groß',
      font_xlarge: 'Sehr groß',
      contrast: 'Kontrast',
      contrast_normal: 'Normal',
      contrast_high: 'Hoch',
      contact_title: 'Kontakt & Support',
      contact_hint:
        'Fragen, Probleme beim Verbinden deines Dateispeichers oder ein Funktionswunsch? Melde dich.',
      contact_none: 'Für diese Instanz ist keine Kontaktadresse hinterlegt.',
      discussions_hint:
        'Nimm an Diskussionen und Ankündigungen teil — teile Feedback, Funktionsideen und melde Fehler.',
      open_discussions: 'GitHub Discussions',
      copy_email: 'E-Mail-Adresse kopieren',
      support_title: 'websidian unterstützen',
      support_hint:
        'websidian ist ein gemeinnütziges Projekt. Eine freiwillige Spende hilft, Entwicklungs- und Serverkosten zu decken.',
      storage_connection: 'Verbindung',
      storage_connected_to: 'Verbunden mit {provider}',
      storage_usage_title: 'Belegter Speicher',
      storage_usage_hint: 'Wie viel deines Tresor-Speichers aktuell belegt ist.',
      storage_no_migration:
        'Es gibt noch keine automatische Migration. Wenn du den Speicher wechselst, exportiere zuerst deinen Tresor und importiere ihn erneut in den neuen Speicher — sonst erscheinen deine bestehenden Notizen nicht.',
      storage_docs_title: 'Dokumentation',
      storage_docs_hint:
        'Schritt-für-Schritt-Anleitungen (mit Screenshots) zum Verbinden von Nextcloud (WebDAV) und Mega S4 (S3).',
      account: 'Konto',
      close: 'Schließen',
      signed_in_as: 'Angemeldet als',
      storage: 'Speicher',
      loading: 'Wird geladen…',
      free_plan_hint:
        'Kostenloser Tarif. Mehr Speicher ist bald verfügbar.',
      danger_zone: 'Gefahrenbereich',
      security: 'Sicherheit',
      help: 'Hilfe',
      docs_hint: 'Erfahre, wie Synchronisierung, Backups, 2FA und Verschlüsselung funktionieren.',
      open_docs: 'Dokumentation öffnen',
      change_password: 'Passwort ändern',
      change_password_hint:
        'Zum Ändern deines Passworts sind dein aktuelles Passwort und ein Code aus deiner Authenticator-App erforderlich.',
      current_password: 'Aktuelles Passwort',
      new_password: 'Neues Passwort',
      confirm_new_password: 'Neues Passwort bestätigen',
      totp_code: 'Authenticator-Code',
      cp_fill_all: 'Bitte fülle alle Felder aus.',
      cp_too_short: 'Das neue Passwort muss mindestens 8 Zeichen lang sein.',
      cp_mismatch: 'Die neuen Passwörter stimmen nicht überein.',
      cp_bad_code: 'Gib den 6-stelligen Code aus deiner Authenticator-App ein.',
      cp_success: 'Passwort geändert.',
      cp_failed: 'Passwort konnte nicht geändert werden.',
      cp_wrong_current: 'Dein aktuelles Passwort ist falsch.',

      /* Ende-zu-Ende-Verschlüsselung: Entsperren + Wiederherstellung */
      unlock_title: 'Tresor entsperren',
      unlock_msg:
        'Gib dein Passwort ein, um deine Ende-zu-Ende-verschlüsselten Notizen zu entsperren.',
      unlock_action: 'Entsperren',
      unlock_failed_title: 'Entsperren fehlgeschlagen',
      unlock_failed_msg:
        'Mit diesem Passwort konnte dein Tresor nicht entsperrt werden. Bitte versuche es erneut.',
      recovery_key_title: 'Speichere deinen Wiederherstellungsschlüssel',
      recovery_key_help:
        'Deine Notizen sind Ende-zu-Ende-verschlüsselt. Dieser Wiederherstellungsschlüssel ist die einzige Möglichkeit, wieder Zugriff zu erhalten, falls du dein Passwort vergisst. Wir können ihn weder sehen noch zurücksetzen. Bewahre ihn sicher und offline auf.',
      recovery_download: '.txt herunterladen',
      recovery_confirm:
        'Ich habe meinen Wiederherstellungsschlüssel gespeichert. Mir ist bewusst, dass er nicht wiederhergestellt werden kann, wenn er verloren geht.',
      reset_totp: 'Authenticator zurücksetzen (2FA)',
      reset_totp_hint:
        'Neues Smartphone oder eine neue Authenticator-App? Setze deine Zwei-Faktor-Authentifizierung zurück, um ein neues Gerät zu koppeln.',
      reset_totp_verify_hint:
        'Bestätige mit deinem aktuellen Passwort und einem Code aus deiner aktuellen Authenticator-App, dass du es bist.',
      reset_totp_scan_hint:
        'Scanne diesen QR-Code mit deiner neuen Authenticator-App (oder gib den Schlüssel manuell ein) und gib anschließend einen Code daraus ein, um abzuschließen.',
      rt_current_code: 'Aktueller Authenticator-Code',
      rt_new_code: 'Neuer Authenticator-Code',
      rt_success: 'Authenticator aktualisiert.',
      rt_failed: 'Authenticator konnte nicht zurückgesetzt werden.',
      copied: 'Kopiert',
      delete_account_hint:
        'Beim Löschen deines Kontos werden alle Notizen, Dateien und Kontodaten dauerhaft entfernt. Dies kann nicht rückgängig gemacht werden.',
      delete_account: 'Konto löschen',
      usage_unlimited: '{used} belegt (unbegrenzt)',
      usage_of: '{used} von {total} belegt ({pct}%)',
      usage_error: 'Speichernutzung konnte nicht geladen werden.',

      /* Eigener Speicher */
      storage_provider: 'Speicheranbieter',
      storage_provider_hint:
        'Verbinde oder ändere den Speicher, in dem dein verschlüsselter Tresor abgelegt wird. websidian hostet deine Dateien nie selbst.',
      storage_current: 'Aktuell',
      storage_not_connected: 'Nicht verbunden',
      storage_choose_provider: 'Speicher verbinden',
      storage_choose_hint:
        'Wähle zum Abschluss, wo dein verschlüsselter Tresor gespeichert wird — verwalteter Speicher von websidian oder dein eigener. Du kannst dies jederzeit im Dashboard ändern.',
      storage_encrypted_note:
        'Dein Browser verschlüsselt diese Zugangsdaten mit deinem Vault-Schlüssel, bevor sie gespeichert werden. websidian kann die gespeicherte Kopie nicht lesen. Sie werden nur genutzt, solange du angemeldet bist.',
      storage_type_managed: 'Verwalteter Speicher (gehostet von websidian)',
      storage_type_webdav: 'WebDAV (Nextcloud & ähnliche)',
      storage_type_s3: 'S3-kompatibler Objektspeicher',
      storage_managed_help:
        'Speichere deinen verschlüsselten Tresor auf dem Speicher von websidian — nichts einzurichten, kein S3- oder Nextcloud-Konto nötig. {free} bekommst du kostenlos; brauchst du mehr? Unter „Abrechnung“ auf bis zu {planGb} GB upgraden.',
      storage_webdav_help:
        'Gib die URL und den Login deines WebDAV-Servers ein. Bei Nextcloud die WebDAV-URL aus Einstellungen → „WebDAV“ und ein App-Passwort verwenden.',
      storage_s3_help:
        'Gib Bucket und Zugangsschlüssel ein. Für Mega S4 den S4-Endpunkt und seine Region nutzen (z. B. https://s3.eu-central-2.s4.mega.io / eu-central-2).',
      storage_providers_label: 'Anbieter:',
      storage_url: 'Server-URL',
      storage_username: 'Benutzername',
      storage_password: 'Passwort / App-Passwort',
      storage_authtype: 'Authentifizierung',
      storage_auth_auto: 'Automatisch erkennen',
      storage_auth_password: 'Basic (Passwort)',
      storage_auth_digest: 'Digest',
      storage_auth_none: 'Keine',
      storage_basepath: 'Unterordner (optional)',
      storage_endpoint: 'Endpunkt',
      storage_region: 'Region',
      storage_bucket: 'Bucket',
      storage_accesskey: 'Access Key ID',
      storage_secretkey: 'Secret Access Key',
      storage_secret_saved: 'Gespeichert — leer lassen zum Beibehalten, eingeben zum Ersetzen',
      storage_pathstyle:
        'Path-Style-Adressierung verwenden (von den meisten S3-Kompatiblen benötigt)',
      storage_prefix: 'Schlüssel-Präfix (optional)',
      storage_quota: 'Speicherlimit in GB (optional)',
      storage_quota_hint:
        'Es ist dein eigener Speicher — dies ist nur eine selbst gesetzte Obergrenze. 0 = unbegrenzt.',
      storage_test: 'Verbindung testen',
      storage_testing: 'Verbindung wird getestet…',
      storage_test_ok: 'Erfolgreich verbunden.',
      storage_save: 'Speichereinstellungen sichern',
      storage_saved: 'Speichereinstellungen gesichert.',
      storage_finish: 'Verbinden & abschließen',
      storage_save_failed: 'Speichereinstellungen konnten nicht gesichert werden.',
      storage_setup_title: 'Speicher verbinden',
      storage_setup_msg:
        'Du hast noch keinen Speicheranbieter verbunden. Verbinde einen, um deine verschlüsselten Notizen zu speichern — eine erneute Registrierung ist nicht nötig.',
      storage_setup_btn: 'Speicher einrichten',
      storage_err_auth:
        'Authentifizierung fehlgeschlagen — prüfe deine Zugangsdaten/Schlüssel.',
      storage_err_unreachable:
        'Server nicht erreichbar — prüfe URL/Endpunkt und deine Verbindung.',
      storage_err_notfound:
        'Bucket oder Pfad nicht gefunden — prüfe Bucket/URL und Unterordner.',
      storage_err_tls: 'TLS-/Zertifikatsfehler — prüfe das Server-Zertifikat.',
      storage_err_config: 'Die Konfiguration ist unvollständig oder ungültig.',
      storage_err_unknown: 'Verbindung zum Speicher nicht möglich.',
      storage_contact: 'Wenn es weiterhin fehlschlägt, kontaktiere {email}.',
      storage_help_link: 'So verbindest du (mit Screenshots)',
      storage_need_help: 'Brauchst du Hilfe? Kontakt',

      /* Startseite: Betriebsarten */
      deploy_title: 'Wege, websidian zu betreiben',
      deploy_lead:
        'Drei Betriebsarten, immer derselbe Ende-zu-Ende verschlüsselte Tresor. Wähle, wie viel Infrastruktur du selbst betreuen möchtest.',
      deploy_hosted_title: 'Gehostet: eigenen Speicher und eigenes KI-Modell mitbringen',
      deploy_hosted_desc:
        'Nutze websidian.fabo011-cloud.de. Du bringst deinen Speicher (Mega S4, jeder S3-Bucket oder Nextcloud/WebDAV) und dein KI-Modell (z. B. lokal in LM Studio) mit. Wir kümmern uns um die Infrastruktur: Webhosting, SSL, Datenbank, Skalierung, Serversicherheit und Sicherheitsupdates.',
      deploy_managed_title: 'Voll verwaltet',
      deploy_soon: 'Bald verfügbar',
      deploy_managed_desc:
        'Dieselbe gehostete App, plus ein verwaltetes Speicherkonto — gar nichts zu verbinden. Noch nicht verfügbar; für die Zukunft geplant.',
      deploy_self_title: 'Voll selbst gehostet',
      deploy_self_desc:
        'Für dich und deine Familie. Alles läuft auf deinem eigenen Server für volle Privatsphäre — aber du kümmerst dich selbst um die Infrastruktur. Starte mit unseren Beispiel-Compose-Dateien.',
      deploy_self_cta: 'Anleitung fürs Self-Hosting',
      deploy_hosted_donate_note:
        'Kostenlos nutzbar — wenn es dir hilft, freuen wir uns über eine Spende für unsere Serverkosten.',
      deploy_hosted_donate: 'Spenden',
      deploy_managed_pay: 'Zahlung erforderlich — verwalteter Speicher ist ein kostenpflichtiger Tarif.',
      deploy_self_help_note:
        'Kostenlos und quelloffen. Über deine Hilfe bei der Entwicklung von websidian freuen wir uns sehr.',
      deploy_self_help: 'Hilf mit zu entwickeln',

      /* Startseite: Speicheroptionen + Unterstützung */
      byo_title: 'Dein Speicher, deine Wahl',
      byo_lead:
        'Alles wird Ende-zu-Ende verschlüsselt, bevor es deinen Browser verlässt — egal welchen Speicher du wählst, dort liegt nur Chiffretext, den niemand lesen kann.',
      storage_opt_own_title: 'Eigenen Speicher verbinden',
      storage_opt_own_desc:
        'Verbinde deinen eigenen S3-kompatiblen Bucket (z. B. Mega S4) oder einen WebDAV-Server (z. B. Nextcloud). websidian hostet diese Dateien nie — du zahlst direkt bei deinem Anbieter, und von uns gibt es kein Speicherlimit.',
      storage_opt_managed_title: 'Verwalteter Speicher',
      storage_opt_managed_desc:
        'Kein Konto einzurichten — speichere auf dem Speicher von websidian. Kostenlos bis {free}. Mehr nötig? Unter „Abrechnung“ kannst du auf {planGb} GB erhöhen — eine freiwillige Spende für Speicher- & Serverkosten.',
      storage_opt_managed_price: 'Empfohlene Spende für das Upgrade:',
      support_contact: 'Brauchst du Hilfe? Kontaktiere uns',
      support_donate: 'Per PayPal spenden',
      support_note:
        'websidian ist ein gemeinnütziges Open-Source-Projekt. Spenden sind freiwillig und decken nur Serverkosten — es gibt nichts zu kaufen.',

      /* Doku: Speicher + Verbindungsanleitung + Architektur */
      toc_storage: 'Wo dein Tresor gespeichert wird',
      toc_connect: 'Speicher verbinden',
      toc_architecture: 'Architektur',
      toc_selfhost: 'Self-Hosting',
      docs_cat_user: 'Nutzer-Dokumentation',
      docs_cat_arch: 'Architektur',
      docs_cat_selfhost: 'Self-Hosting',
      docs_title: 'Dokumentation',
      docs_lead:
        'Kurz und auf den Punkt: was du wissen musst, um websidian effektiv zu nutzen.',
      docs_toc_what: 'Was websidian ist',
      docs_toc_sync: 'Änderungen sind nicht in Echtzeit',
      docs_toc_backup: 'Deinen Tresor sichern',
      docs_toc_trash: 'Dateien löschen (Papierkorb)',
      docs_toc_twofa: 'Zwei-Faktor-Authentifizierung',
      docs_toc_encryption: 'Ende-zu-Ende-Verschlüsselung',
      docs_toc_password: 'Wiederherstellungsschlüssel & kein Zurücksetzen',
      docs_toc_weblinks: 'Weblinks',
      docs_toc_tabs: 'Offene Tabs & das Tab-Limit',
      docs_toc_files: 'Unterstützte Dateien',
      docs_what_h: 'Was websidian ist (und was nicht)',
      docs_what_p1:
        'websidian ist ein unabhängiges Open-Source-Projekt. Es ist <strong>nicht</strong> das ursprüngliche Obsidian (obsidian.md), nicht mit ihm verbunden und kein Konkurrenzprodukt. Der Name beschreibt nur die Idee: ein Markdown-Tresor im Obsidian-Stil, den du über einen Webbrowser erreichst.',
      docs_what_p2:
        'Das ursprüngliche Obsidian ist eine Desktop-/Mobil-App, die Notizen lokal auf jedem Gerät speichert und einen separaten Sync-Dienst nutzt, um die Geräte abzugleichen. websidian funktioniert andersherum: dein Tresor liegt auf dem Server und du meldest dich einfach an.',
      docs_what_p3:
        'Warum ist das wichtig? In vielen Organisationen &mdash; Firmen, Agenturen, Unternehmens-Laptops &mdash; darfst du keine privaten Sync-Clients oder beliebige Apps installieren. Eine Einrichtung mit lokalem Tresor plus Sync ist dann unmöglich. Ein Webbrowser ist jedoch fast immer verfügbar, sodass dein Wissens-Tresor erreichbar bleibt. Darüber hinaus:',
      docs_what_li1:
        'Nichts zu installieren &mdash; keine App, kein Sync-Client.',
      docs_what_li2:
        'Kein lokaler Speicher auf deinem Handy oder PC belegt.',
      docs_what_li3:
        'Ende-zu-Ende-verschlüsselt &mdash; dein Browser verschlüsselt alles, sodass nur du es lesen kannst.',
      docs_what_li4:
        'Bewusst einfach: genau das, was du täglich brauchst, kein Funktions-Labyrinth.',
      docs_what_quote:
        'Das menschliche Gehirn ist dafür gemacht, Ideen zu haben, nicht sie zu behalten. websidian ist dein zweites Gehirn.',
      docs_sync_h: 'Änderungen sind nicht in Echtzeit',
      docs_sync_p1:
        'Wenn du auf Gerät A bearbeitest und dann auf Gerät B schaust, musst du <strong>den Browser auf Gerät B neu laden</strong>, um die Änderung zu sehen. Aktualisierungen werden nicht live übertragen.',
      docs_sync_p2:
        'Das ist eine direkte Folge der Ende-zu-Ende-Verschlüsselung: Inhalte werden als Chiffretext gespeichert und nur in deinem Browser entschlüsselt, wenn du sie anforderst. Jedes Gerät sieht die neueste Version erst, wenn es eine Notiz das nächste Mal lädt &mdash; nicht in dem Moment, in dem sie sich anderswo ändert.',
      docs_backup_h: 'Deinen Tresor sichern',
      docs_backup_p1:
        'Klicke in der Seitenleiste auf <strong>Export</strong>. Dein gesamter Tresor wird als einzelne <code>.zip</code>-Datei mit der ursprünglichen Ordnerstruktur heruntergeladen.',
      docs_backup_p2:
        'Der Export wird beim Herunterladen <strong>in deinem Browser entschlüsselt</strong>, sodass das Zip ein portables, plattformunabhängiges Backup ist, das du überall öffnen oder später wieder importieren kannst.',
      docs_trash_h: 'Dateien löschen (Papierkorb & Wiederherstellungsfenster)',
      docs_trash_p1:
        'Wenn du eine Datei oder einen Ordner löschst, wird sie <strong>nicht sofort entfernt</strong>. Sie wird in einen versteckten, kontoeigenen Papierkorb verschoben, damit ein versehentliches Löschen rückgängig gemacht werden kann. Solange ein Element im Papierkorb liegt, ist es aus deinem Dateibaum ausgeblendet, zählt aber weiterhin <strong>zu deinem Speicherkontingent</strong>, bis es endgültig entfernt wird.',
      docs_trash_p2:
        'Ein täglicher Aufräumjob entfernt Elemente endgültig, die länger als ein festes <strong>Aufbewahrungsfenster</strong> im Papierkorb liegen &mdash; <strong>standardmäßig 7 Tage</strong>. Der Job läuft einmal am Tag, daher steuert die Einstellung, <em>wie lange ein Element wiederherstellbar bleibt</em>, nicht wie oft das Aufräumen läuft. Nach Ablauf des Fensters ist das Element endgültig weg und kann nicht wiederhergestellt werden.',
      docs_trash_p3:
        'Selbst gehostet? Das Fenster ist über die Umgebungsvariable <code>TRASH_RETENTION_DAYS</code> konfigurierbar (setze sie auf <code>0</code>, um den Papierkorb ganz zu deaktivieren, sodass Löschungen sofort erfolgen).',
      docs_twofa_h: 'Zwei-Faktor-Authentifizierung (2FA / TOTP)',
      docs_twofa_p1:
        'TOTP (Time-based One-Time Password) ist der 6-stellige Code, der in einer Authenticator-App alle 30 Sekunden wechselt. Beim Anmelden gibst du dein Passwort <em>und</em> den aktuellen Code ein, sodass ein gestohlenes Passwort allein nicht ausreicht, um deinen Tresor zu erreichen.',
      docs_twofa_p2:
        '2FA ist <strong>erforderlich</strong>, nicht optional, weil deine Notizen sensibel sind und ein einzelnes Geheimnis zu schwach ist, um sie zu schützen. Richte es einmal bei der Registrierung ein, indem du den QR-Code scannst.',
      docs_twofa_p3:
        'Neues Handy oder Authenticator-App gewechselt? Du kannst deinen <strong>Authenticator jederzeit ändern (zurücksetzen)</strong> &mdash; im Dashboard unter <em>Konto &rarr; Sicherheit &rarr; Authenticator zurücksetzen (2FA)</em>. Zu deiner Sicherheit erfordert das Zurücksetzen dein aktuelles Passwort <em>und</em> einen Code aus deinem bestehenden Authenticator; danach scannst du einen neuen QR-Code und bestätigst einen Code vom neuen Gerät, um zu wechseln. Der alte Code funktioniert nicht mehr, sobald der neue bestätigt ist.',
      docs_enc_h: 'Ende-zu-Ende-Verschlüsselung (Zero-Knowledge)',
      docs_enc_p1:
        'Jede Datei &mdash; Notizen, Zeichnungen, Anhänge, Dokumente &mdash; wird <strong>in deinem Browser</strong> mit AES-256-GCM verschlüsselt, bevor sie hochgeladen wird. Der Server speichert nur Chiffretext, den er nicht lesen kann, sodass niemand &mdash; nicht einmal der Betreiber &mdash; deine Inhalte sehen kann.',
      docs_enc_p2:
        'Bei der Registrierung erzeugt dein Browser einen zufälligen Tresorschlüssel und sperrt ihn mit einem aus deinem Passwort abgeleiteten Schlüssel (PBKDF2, 600.000 Iterationen). Dein Passwort und der Tresorschlüssel <strong>verlassen niemals dein Gerät</strong>. Weil der Server deine Inhalte nicht kennt, laufen Dinge, die normalerweise serverseitig passieren würden &mdash; Markdown-Rendering, Volltextsuche und der <a href="#backup">Export</a> &mdash; stattdessen lokal in deinem Browser.',
      docs_enc_p3:
        'Datei- und Ordnernamen bleiben auf dem Server lesbar, damit dein Dateibaum funktioniert; nur die <em>Inhalte</em> der Dateien sind verschlüsselt.',
      docs_enc_p4:
        'Verschlüsselung ist standardmäßig aktiviert und das ist die empfohlene Einstellung. Wenn du deine Dateien direkt aus deinem eigenen Speicher lesen können musst &mdash; etwa um sie mit einer anderen App zu öffnen &mdash; kannst du sie unter <strong>Einstellungen &rarr; Dateispeicher &rarr; Dateiverschlüsselung</strong> ausschalten. Das Umschalten gilt für deinen <strong>gesamten Tresor</strong>: Auch jede bereits in deinem Speicher liegende Datei wird umgewandelt, nicht nur die danach gespeicherten &mdash; bei einem großen Tresor dauert das also eine Weile, denn jede Datei wird heruntergeladen, im Browser umgewandelt und zurückgeschrieben. Du kannst eine Umwandlung stoppen und sie später mit <strong>Umwandlung abschließen</strong> fortsetzen; die Dateien bleiben durchgehend in websidian lesbar, in welcher Form auch immer. Deine Chats sind die einzige Ausnahme und bleiben immer verschlüsselt, weil eine Unterhaltung auch die Nachrichten der anderen Person enthält. Ist die Verschlüsselung aus, kann jeder, der deinen Speicher lesen kann, deine Dateien lesen.',
      docs_pw_h:
        'Wiederherstellungsschlüssel &mdash; und warum es kein Zurücksetzen des Passworts gibt',
      docs_pw_p1:
        'Da nur du deinen Tresor entschlüsseln kannst, können wir <strong>dein Passwort nicht für dich zurücksetzen</strong> &mdash; es gibt keine „Passwort vergessen“-E-Mail, die jemandem jemals Zugang verschaffen könnte. Stattdessen wird dir bei der Registrierung ein einmaliger <strong>Wiederherstellungsschlüssel</strong> angezeigt. Er entsperrt deinen Tresor unabhängig von deinem Passwort und ist somit dein Weg zurück, falls du es je vergisst.',
      docs_pw_p2:
        'Du musst bestätigen, dass du den Wiederherstellungsschlüssel gespeichert hast, bevor du die Registrierung abschließen kannst, und du kannst ihn als Textdatei herunterladen. <strong>Bewahre ihn sicher und getrennt von deinem Passwort auf</strong> (ein Passwort-Manager ist ideal).',
      docs_pw_p3:
        'Du kannst dein Passwort jederzeit im Dashboard ändern (aktuelles Passwort + ein 2FA-Code sind erforderlich); dabei wird derselbe Tresorschlüssel einfach neu unter deinem neuen Passwort gesperrt. Verlierst du jedoch <strong>sowohl</strong> dein Passwort als auch deinen Wiederherstellungsschlüssel, sind deine Daten <strong>endgültig nicht wiederherstellbar</strong> &mdash; konstruktionsbedingt kann niemand sie für dich entschlüsseln.',
      docs_pw_p4:
        'Wir empfehlen dringend einen Passwort-Manager &mdash; zum Beispiel <a href="https://bitwarden.com" target="_blank" rel="noopener noreferrer">Bitwarden</a> &mdash;, um dein Passwort, deinen Wiederherstellungsschlüssel und dein 2FA-Geheimnis zu speichern (Bitwarden kann die TOTP-Codes für dich erzeugen).',
      docs_wl_h: 'Weblinks (einen Link einmal speichern, ihn für immer sicher öffnen)',
      docs_wl_p1:
        'Mit dem <strong>Weblinks</strong>-Manager kannst du deine wichtigen Links in deinem Tresor aufbewahren &mdash; mit Name, Kategorie und Beschreibung &mdash;, statt sie über Browser-Lesezeichen zu verstreuen. Öffne den Manager über die Werkzeugleiste, füge einen Link hinzu oder importiere eine CSV (das Linky-Exportformat wird unterstützt) und durchsuche alles, was du gespeichert hast.',
      docs_wl_p2:
        '<strong>Die Idee.</strong> Deine Lesezeichen leben normalerweise in einem Browser auf einem Gerät. Installiere den Browser neu, wechsle den Rechner oder melde dich von einem abgeschotteten Arbeitsrechner an &mdash; und sie sind weg. Weblinks liegen in deinem verschlüsselten Tresor, also reisen sie mit deinem Konto: einen Link einmal speichern und ihn von überall erreichen, wo du websidian öffnen kannst.',
      docs_wl_p3:
        '<strong>Warum es sicherer ist.</strong> Der riskante Moment bei jedem Link ist das <em>erste</em> Mal &mdash; da beurteilst du, ob eine URL wirklich dorthin führt, wo sie behauptet. Prüfe einen Link einmal, speichere die genaue Adresse, und ab dann öffnest du immer <em>diese</em> verifizierte URL. Du liest nicht mehr einen Link nach, den jemand in eine E-Mail oder einen Chat eingefügt hat, wo der sichtbare Text ein anderes, manipuliertes Ziel verbergen kann. Die gespeicherte URL ist wie der Rest deines Tresors Ende-zu-Ende-verschlüsselt.',
      docs_wl_p4:
        '<strong>Unabhängig vom Browser.</strong> Da die Links serverseitig in deinem Tresor liegen und nicht in einem Browserprofil, sind sie nicht an einen einzelnen Browser, eine Erweiterung oder ein Sync-Konto gebunden. Nichts zu installieren, nichts zu exportieren, wenn du das Gerät wechselst &mdash; einfach anmelden und deine vertrauten Links sind da.',
      docs_tabs_h: 'Offene Tabs & das Tab-Limit',
      docs_tabs_p1:
        'Geöffnete Dateien werden als <strong>Tabs</strong> gehalten, wie in einem Code-Editor, sodass du zwischen mehreren Notizen, Zeichnungen, dem Kalender, dem Graph und den Weblinks wechseln kannst, ohne dass etwas neu lädt. Ein kleiner Zähler links in der Tab-Leiste zeigt, wie viele Tabs offen sind und wie viele maximal möglich sind, zum Beispiel <code>3/8</code>.',
      docs_tabs_p2:
        '<strong>Warum es ein Limit gibt.</strong> Jede offene Datei hält eine aktive Verbindung zu deinem Speicher. Wären zu viele Dateien gleichzeitig geöffnet, könnte dein Speicher-Backend &mdash; besonders ein <strong>WebDAV</strong>-Server &mdash; durch die vielen gleichzeitigen Verbindungen überlastet und langsam oder unzuverlässig werden. Das Limit hält diese Verbindung gesund.',
      docs_tabs_move:
        '<strong>Tabs umsortieren.</strong> Zieh einen Tab an eine beliebige Stelle der Leiste &mdash; auf dem Touchscreen gedrückt halten und dann ziehen. Mit der Tastatur verschiebt <code>Strg</code>/<code>Cmd</code> + <code>Umschalt</code> + <code>Bild&nbsp;auf</code>/<code>Bild&nbsp;ab</code> den aktuellen Tab um eine Position. Die Reihenfolge wird gemerkt, ein Neuladen stellt die Tabs also so wieder her, wie du sie angeordnet hast.',
      docs_tabs_p3:
        '<strong>Was passiert, wenn es voll ist.</strong> Wird der Zähler rot, hast du das Maximum erreicht. Eine weitere Datei zu öffnen bewirkt nichts, bis du zuerst einen <strong>Tab schließt</strong> &mdash; deine offenen Dateien werden nie automatisch geschlossen und nichts geht verloren. Schließe einen Tab mit seinem &times;-Knopf oder per Mittelklick und öffne dann die nächste Datei.',
      docs_files_h: 'Unterstützte Dateien',
      docs_files_p1:
        'Über Markdown und Excalidraw hinaus kannst du eine breite Palette von Dateien wie in einem Code-Editor durchsehen &mdash; <code>.py</code>, <code>.ts</code>, <code>.js</code>, <code>.json</code>, <code>.yaml</code>, <code>.toml</code>, <code>.sh</code>, <code>.html</code>, <code>.css</code>, <code>.conf</code> und viele mehr &mdash; mit Syntaxhervorhebung. Word- (<code>.docx</code>), Excel- (<code>.xlsx</code>/<code>.xls</code>) und OpenDocument-Dateien (<code>.odt</code>/<code>.ods</code>) werden im Browser schreibgeschützt dargestellt, und EPUB-E-Books (<code>.epub</code>) öffnen sich in einem seitenweisen Reader. Sie alle werden wie deine Notizen in deinem Browser Ende-zu-Ende-verschlüsselt.',
      docs_arch_li_auth:
        '<strong>HTTP-only-Auth-Token</strong> &mdash; das Sitzungs-Cookie ist HTTP-only, sodass es von XSS-JavaScript-Angriffen nicht gelesen oder manipuliert werden kann.',
      docs_arch_li_nest:
        '<strong>NestJS-Backend</strong> mit serverseitig gerenderten EJS-Views.',
      docs_arch_li_cf:
        '<strong>Cloudflare-Zero-Trust-Tunnel</strong> in das private Netzwerk <code>fabo011-cloud.de</code>.',
      docs_arch_li_swarm:
        '<strong>Docker Swarm</strong> für die Container-Orchestrierung.',
      docs_arch_li_pg:
        '<strong>PostgreSQL</strong>-Datenbank für Nutzerdaten; sensible Spalten (Passwort-Hash, TOTP, Abrechnungs-IDs) ruhend verschlüsselt. Speicher-Zugangsdaten und KI-Schlüssel werden im Browser mit dem Vault-Schlüssel verschlüsselt.',
      docs_arch_li_crypto:
        '<strong>Browser-WebCrypto</strong> für Ende-zu-Ende-Verschlüsselung &mdash; alle Dateiinhalte werden clientseitig (AES-256-GCM) vor dem Upload verschlüsselt.',
      storage_h: 'Wo dein Tresor gespeichert wird',
      storage_p1:
        'websidian hostet deine Dateien nicht. Du verbindest deinen eigenen Speicher bei der Registrierung (und kannst ihn jederzeit im Dashboard ändern) — dein verschlüsselter Tresor liegt also auf einem Backend, das du kontrollierst. Egal was du wählst: Es ist ein blinder Blob-Speicher, in den nur Ende-zu-Ende-verschlüsselter Chiffretext geschrieben wird, sodass der Host deine Notizen nicht lesen kann. Da im Browser bereits alles verschlüsselt wird, brauchst du keinen Anbieter mit eigener „clientseitiger Verschlüsselung“.',
      storage_p2:
        'Die Wahl des Anbieters ist unkritisch (er sieht nur Chiffretext) — nimm einen, dem du vertraust:',
      storage_li_managed:
        'Verwalteter Speicher — falls diese Instanz ihn anbietet, speichere auf dem Speicher von websidian, ohne etwas einzurichten. Kostenlos bis zum enthaltenen Kontingent; das Limit kannst du unter „Abrechnung“ erhöhen. Kein eigenes S3- oder Nextcloud-Konto nötig.',
      storage_li_s3:
        'S3-kompatibler Objektspeicher — z. B. Mega S4 (sehr günstig) oder Hetzner Object Storage (Deutschland), auch AWS S3, MinIO, …',
      storage_li_webdav:
        'WebDAV — z. B. Nextcloud (Self-Hosting) oder Koofr (Europa).',
      storage_tested:
        'websidian ist mit Nextcloud und Koofr (WebDAV) sowie Mega S4 (S3) vollständig getestet. Im nächsten Abschnitt steht, wie du verbindest.',
      connect_h: 'Speicher verbinden',
      connect_webdav_h: 'WebDAV (Nextcloud)',
      connect_webdav_url:
        'Öffne in Nextcloud „Dateien“ und klicke unten links auf „Dateieinstellungen“. Kopiere die dort angezeigte WebDAV-URL und füge sie beim Verbinden in das Feld „Server-URL“ ein.',
      connect_apppw_h: 'App-Passwort verwenden',
      connect_apppw_body:
        'Gehe in Nextcloud zu Einstellungen → Sicherheit und erstelle ein eigenes App-Passwort; verwende es statt deines normalen Kontopassworts.',
      connect_apppw_why:
        'Warum ein App-Passwort? Wenn dein Konto Zwei-Faktor-Authentifizierung (2FA) aktiviert hat, funktioniert dein normales Passwort über WebDAV nicht — ein App-Passwort ist erforderlich. Es ist generell sicherer: Du kannst es jederzeit widerrufen, ohne dein Hauptpasswort zu ändern.',
      connect_managed_soon:
        'Demnächst: verwalteter Speicher — einfach anmelden und loslegen, kein eigener Speicheranbieter nötig. Wir hosten deinen verschlüsselten Tresor für dich (er sieht nur Chiffretext).',
      connect_tested_h: 'Getestete kompatible Anbieter',
      connect_tested_intro:
        'Diese Anbieter sind vollständig getestet. Andere können funktionieren, aber diese sind die empfohlenen, geprüften Optionen:',
      connect_tested_nextcloud:
        '<strong>Nextcloud</strong> (WebDAV) — selbst gehostet (<a href="https://nextcloud.com/" target="_blank" rel="noopener noreferrer">nextcloud.com</a>) oder für dich gehostet, z. B. <a href="https://www.hetzner.com/storage/storage-share/" target="_blank" rel="noopener noreferrer">Hetzner Storage Share</a>',
      connect_tested_koofr:
        '<strong>Koofr</strong> (WebDAV) — Cloud, Europa (Slowenien) · <a href="https://koofr.eu/" target="_blank" rel="noopener noreferrer">koofr.eu</a>',
      connect_tested_megas4:
        '<strong>Mega S4</strong> (S3-kompatibel) — Cloud, mehrere Regionen inkl. Europa (Amsterdam) · <a href="https://mega.io/objectstorage" target="_blank" rel="noopener noreferrer">mega.io</a>',
      connect_creds_h: 'Beispiel-Verbindungseinstellungen',
      connect_creds_intro:
        'Die genauen Felder, die du für jeden getesteten Anbieter eingibst:',
      connect_tbl_provider: 'Anbieter',
      connect_tbl_field: 'Feld',
      connect_tbl_value: 'Wert / Beispiel',
      connect_val_koofr_user: 'Deine Konto-E-Mail',
      connect_val_koofr_pw: 'App-Passwort (im Koofr-Dashboard erstellen)',
      connect_val_nc_user: 'Dein Nextcloud-Benutzername (nicht deine E-Mail)',
      connect_val_nc_pw: 'App-Passwort (Einstellungen → Sicherheit)',
      connect_val_mega_endpoint:
        'z. B. https://s3.eu-amsterdam.megas4.com (Europa / Amsterdam)',
      connect_val_mega_region:
        'z. B. eu-amsterdam (muss zum Endpunkt passen)',
      connect_val_mega_bucket:
        'z. B. websidian (im Mega-Dashboard erstellen)',
      connect_val_mega_keys: 'Beide aus dem Mega-Dashboard kopieren',
      connect_koofr_h: 'Koofr (WebDAV)',
      connect_koofr_body:
        'Erstelle im Koofr-Dashboard ein eigenes App-Passwort und verbinde dann mit der WebDAV-URL https://app.koofr.net/dav/Koofr, deiner Konto-E-Mail als Benutzername und diesem App-Passwort. Der Screenshot unten zeigt, wo du das App-Passwort erstellst.',
      connect_koofr_img_alt:
        'Koofr-Dashboard mit der Stelle zum Erstellen eines App-Passworts',
      connect_s3_h: 'S3 (Mega S4 & ähnliche)',
      connect_s3_body:
        'Erstelle bei deinem Anbieter einen Bucket und ein Zugangsschlüssel-Paar. Für Mega S4 den S4-Endpunkt und seine Region verwenden — z. B. https://s3.eu-amsterdam.megas4.com und eu-amsterdam — und beim Verbinden Bucket, Access Key ID und Secret Access Key eingeben.',
      connect_help_contact:
        'Hängst du fest? Deine Zugangsdaten werden mit deinem Vault-Schlüssel verschlüsselt und der Verbindungstest zeigt eine genaue Fehlermeldung. Wenn du es nicht lösen kannst, kontaktiere den Support.',
      arch_h: 'Architektur (für technische Nutzer)',
      arch_storage_li:
        'Eigener Speicher — jedes Konto verbindet sein eigenes S3-kompatibles oder WebDAV-Backend als blinden Blob-Speicher für die verschlüsselten Tresorinhalte (per zufälliger Konto-ID adressiert). websidian selbst speichert keine Tresordateien.',
      arch_scale_h: 'Skalierung mit Docker Swarm',
      arch_scale_p:
        'websidian ist auf App-Ebene zustandslos — der verschlüsselte Tresor liegt im eigenen Speicher jedes Nutzers und der gesamte gemeinsame Zustand in PostgreSQL — und skaliert daher horizontal mit dem Docker-Swarm-Modus. Der App-Dienst läuft als mehrere Replikas über Swarm-Knoten (lastverteilt über das Swarm-Routing-Mesh / DNS-Round-Robin); für mehr Last erhöhst du einfach die Replika-Anzahl oder fügst Knoten hinzu. Cloudflare-Tunnel-Replikas stehen vor dem Cluster, und eine einzelne PostgreSQL-Instanz (auf einem Manager-Knoten) hält Konten und die verschlüsselten Speicher-Zugangsdaten.',

      /* Self-Hosting */
      selfhost_h: 'Self-Hosting',
      selfhost_intro:
        'Drei Wege, eine eigene Instanz zu betreiben. Alle nutzen das veröffentlichte Image <code>ghcr.io/fabo011/websidian:latest</code>.',
      selfhost_opts_h: 'Wähle dein Setup',
      selfhost_opt_full:
        '<strong>Alles, inklusive Nextcloud</strong> — websidian, ein Cloudflare-Tunnel, PostgreSQL und ein Nextcloud-Server (WebDAV-Speicher) laufen alle auf deiner Maschine und teilen sich einen Postgres-Server. Nutze <a href="https://github.com/Fabo011/websidian/blob/main/docker-compose-complete-example.yml" target="_blank" rel="noopener noreferrer"><code>docker-compose-complete-example.yml</code></a>.',
      selfhost_opt_ext:
        '<strong>websidian + Tunnel + PostgreSQL, externer Speicher</strong> — hoste App, Tunnel und Datenbank selbst und verbinde einen externen S3-/WebDAV-Anbieter für die Dateien (<code>USER_STORAGE_ENABLED=true</code>). Starte mit derselben <a href="https://github.com/Fabo011/websidian/blob/main/docker-compose-complete-example.yml" target="_blank" rel="noopener noreferrer"><code>docker-compose-complete-example.yml</code></a> und entferne den Nextcloud-Dienst.',
      selfhost_opt_min:
        '<strong>websidian + Tunnel, ohne PostgreSQL</strong> — das schlankeste Setup: ohne Postgres greift websidian auf eine minimale SQLite-Datenbank und lokalen Speicher zurück. Nutze <a href="https://github.com/Fabo011/websidian/blob/main/docker-compose-min.yaml" target="_blank" rel="noopener noreferrer"><code>docker-compose-min.yaml</code></a>.',
      selfhost_cf_note:
        'Cloudflare Tunnel ist nur ein Beispiel — jeder Reverse-Proxy oder Zero-Trust-Tunnel, der TLS terminiert, funktioniert genauso (Caddy, nginx, Traefik, …).',
      selfhost_https_warn:
        '<strong>HTTPS ist erforderlich</strong> für jeden Zugriff außer <code>http://localhost</code>. Es geht nicht nur um Sicherheit: Die Ende-zu-Ende-Verschlüsselung nutzt die Browser-<strong>WebCrypto-API</strong> (<code>crypto.subtle</code>), die Browser nur in einem <em>sicheren Kontext</em> bereitstellen — also HTTPS (oder localhost). Über einfaches HTTP auf einer echten Domain oder IP ist die Krypto-API nicht verfügbar und die App funktioniert nicht — das betrifft <strong>insbesondere Smartphones</strong>. Stelle einen Reverse-Proxy oder Tunnel mit gültigem TLS-Zertifikat davor (Caddy, nginx, Traefik, Cloudflare Tunnel, …) und liefere die App über <code>https://</code> aus, mit <code>APP_URL</code> und <code>CORS_ORIGINS</code> auf deine <code>https://</code>-Domain gesetzt.',
      selfhost_env_note:
        'Du brauchst zum Self-Hosten <strong>keine</strong> Docker-Secrets — eine einfache <code>.env</code>-Datei genügt. Die App liest jedes Geheimnis aus <code>&lt;NAME&gt;_FILE</code>, falls gesetzt, sonst aus der normalen Umgebungsvariable. Docker-Secrets werden nur im produktiven Swarm-Betrieb verwendet.',
      selfhost_min_h: 'Minimal (SQLite, lokaler Speicher)',
      selfhost_min_p:
        'Alles in einem Container — keine Datenbank, kein externer Speicher zu verbinden. Ideal für einen einzelnen Nutzer oder eine kleine private Gruppe. Die Daten liegen in einem lokalen Volume.',
      selfhost_min_create:
        '<strong>1.</strong> Erstelle eine Datei namens <code>docker-compose.yaml</code>, füge dies ein und speichere:',
      selfhost_min_start: '<strong>2.</strong> Starte es aus demselben Ordner:',
      selfhost_min_alt: 'Lieber ein einziger Befehl? Gleiches Setup, ohne Compose-Datei:',
      selfhost_min_after:
        '<strong>3.</strong> Öffne <code>http://localhost:3065</code> und registriere das erste Konto. <strong>Ändere <code>JWT_SECRET</code> und <code>ENCRYPTION_KEY</code></strong>, bevor du die App öffentlich zugänglich machst — die Standardwerte sind öffentlich und unsicher. Setze <code>ALLOW_REGISTRATION=false</code> nach der Registrierung, um weitere Anmeldungen zu unterbinden.',
      code_copy: 'Kopieren',
      code_copied: 'Kopiert!',
      selfhost_complete_h: 'Komplett (PostgreSQL + Tunnel)',
      selfhost_complete_p:
        'Für ein öffentliches Deployment: PostgreSQL als Datenbank und ein Cloudflare- (oder beliebiger) Tunnel davor. Nutze <code>docker-compose-complete-example.yml</code> als Ausgangspunkt, trage deine eigenen Werte in eine <code>.env</code>-Datei daneben ein und führe dann aus:',
      selfhost_complete_vars:
        'Setze mindestens <code>JWT_SECRET</code>, <code>ENCRYPTION_KEY</code>, <code>DB_PASSWORD</code>, <code>APP_URL</code> und <code>CORS_ORIGINS</code>. Mit <code>USER_STORAGE_ENABLED=true</code> verbindet jedes Konto seinen eigenen S3-/WebDAV-Speicher; lasse es auf <code>false</code>, um Tresore lokal zu speichern.',

      /* Tarife & Abrechnung */
      plan: 'Tarif',
      current_plan: 'Aktueller Tarif',
      plan_free: 'Kostenlos — {free}',
      plan_plus_name: '{gb} GB',
      plan_valid_until: 'Gültig bis',
      upgrade_plus_gb: '{gb} GB erhalten',
      upgrade_plus_priced: '{gb} GB erhalten — {price}',
      plan_donation_note:
        'Eine freiwillige Spende zur Deckung von Speicher- und Serverkosten — websidian ist gemeinnützig.',
      donate: 'Spenden',
      commercial_use_note:
        'Kommerzielle Nutzung erfordert einen kostenpflichtigen Tarif. Für kommerzielle Lizenzierung melde dich:',
      manage_billing: 'Abo verwalten',
      billing_unavailable: 'Kostenpflichtige Upgrades sind derzeit nicht verfügbar.',
      billing_error: 'Die Spende konnte nicht gestartet werden. Bitte versuche es erneut.',
      checkout_success: 'Danke — dein Tarif ist jetzt aktiv.',
      checkout_canceled: 'Bezahlung abgebrochen. Es wurden keine Änderungen vorgenommen.',
      plan_privileged_hint: 'Du hast kostenlosen Zugang zur höchsten Stufe — keine Zahlung erforderlich.',
      plan_warn_expiring:
        'Dein Tarif wird nicht verlängert und endet in {days} Tag(en). Spende erneut, um ihn zu behalten, oder reduziere deinen Tresor auf {free} — andernfalls wird dein Konto gelöscht.',
      plan_blacklisted:
        'Dein Tresor überschreitet das kostenlose {free}-Limit ohne aktiven Tarif. Upgrade oder reduziere deinen Tresor auf {free}, sonst wird dein Konto gelöscht.',
      choose_plan: 'Wähle deinen Tarif',
      choose_plan_hint:
        'Starte kostenlos mit {free} oder hol dir mehr Speicher. Du kannst dies jederzeit im Dashboard ändern.',
      plan_free_card: 'Kostenlos',
      plan_free_desc: '{free} Speicher. Keine Zahlung erforderlich.',
      plan_plus_card: 'Mehr Speicher',
      plan_plus_desc:
        'Mehr verschlüsselter Speicher. Eine freiwillige Spende zur Deckung von Speicher- und Serverkosten (jährliche Abrechnung).',
      continue_free: 'Kostenlos mit {free} fortfahren',
      upgrade_pay: 'Upgraden & bezahlen',

      ok: 'OK',
      cancel: 'Abbrechen',

      saved: 'Gespeichert',
      reloaded_latest: 'Neueste Version neu geladen',
      save_cancelled: 'Speichern abgebrochen',
      network_error: 'Netzwerkfehler. Bitte versuche es erneut.',
      rate_limited_title: 'Zu viele Anfragen',
      rate_limited: 'Zu viele Anfragen. Bitte mach langsamer und versuche es gleich erneut.',
      rate_limited_retry: 'Zu viele Anfragen. Bitte warte {seconds}s und versuche es erneut.',
      wrong_password: 'Falsches Passwort. Das Konto wurde nicht gelöscht.',
      could_not_delete: 'Konto konnte nicht gelöscht werden.',
      need_extension: 'Bitte gib eine Dateiendung an (z. B. .excalidraw).',
      could_not_create: 'Datei konnte nicht erstellt werden',
      could_not_move: 'Element konnte nicht verschoben werden',
      moved_to: 'Verschoben nach {target}',
      vault_root: 'Tresor-Wurzel',
      uploaded_n: '{n} Datei(en) hochgeladen',
      imported_n: '{n} Datei(en) importiert',
      preparing_download: 'Tresor-Download wird vorbereitet…',
      export_failed: 'Dein Tresor konnte nicht exportiert werden. Bitte versuche es erneut.',
      download_failed: 'Download fehlgeschlagen. Bitte versuche es erneut.',
      opening_file: 'Wird geöffnet…',
      uploading: 'Wird hochgeladen…',
      importing: 'Wird importiert…',
      import_title: 'Ordner importieren',
      import_choose_hint: 'Importiere einen ganzen Tresor zum Start oder füge weitere Ordner zu einem bestehenden Tresor hinzu. Die Ordnerstruktur bleibt erhalten.',
      import_folder: 'Ordner',
      import_folder_desc: 'Wähle einen ganzen Ordner. Er wird in fortsetzbaren Teilen hochgeladen, die Struktur bleibt erhalten — dein Browser fragt zur Bestätigung nach.',
      import_resume_note: 'Große Uploads werden automatisch fortgesetzt, wenn die Verbindung abbricht oder die Seite neu lädt.',
      import_limit_note: 'Grenzen: bis zu {maxImportTotal} pro Import insgesamt, {maxUploadSize} pro Datei und {maxImportFiles} Dateien.',
      import_total_too_large: 'Die ausgewählten Dateien haben zusammen {total}, aber ein Import ist auf {maxImportTotal} begrenzt. Bitte wähle weniger aus.',
      too_many_files: 'Du hast {count} Dateien ausgewählt, aber ein Import ist auf {maxImportFiles} Dateien begrenzt. Bitte importiere weniger Dateien.',
      file_too_large: '„{name}“ ist zu groß für den Upload. Jede Datei ist auf {maxUploadSize} begrenzt.',
      up_title: 'Ordner wird hochgeladen',
      up_pause_all: 'Alle pausieren',
      up_resume_all: 'Alle fortsetzen',
      up_retry_all: 'Fehlgeschlagene wiederholen',
      up_cancel_all: 'Alle abbrechen',
      up_pause: 'Pausieren',
      up_resume: 'Fortsetzen',
      up_cancel: 'Abbrechen',
      up_retry: 'Wiederholen',
      up_eta: 'Verbleibend',
      up_files_count: '{done} / {total} Dateien',
      up_status_queued: 'In Warteschlange',
      up_status_uploading: 'Wird hochgeladen',
      up_status_paused: 'Pausiert',
      up_status_complete: 'Fertig',
      up_status_error: 'Fehlgeschlagen',
      up_status_retrying: 'Wird wiederholt',
      up_status_resuming: 'Wird fortgesetzt',
      up_done_all: 'Alle {n} Datei(en) hochgeladen.',
      up_done_partial: '{ok} hochgeladen, {failed} fehlgeschlagen. Wiederhole die fehlgeschlagenen Dateien unten.',
      up_skipped_note: '{n} Systemdatei(en) übersprungen (z. B. .DS_Store)',
      progress_files: '{done} / {total} Dateien',
      export_progress: 'Tresor wird exportiert…',
      export_packaging: 'Archiv wird gepackt…',
      delete_progress: 'Wird gelöscht…',
      deleting: 'Wird gelöscht…',
      title_trash: 'Papierkorb öffnen, um Elemente wiederherzustellen oder endgültig zu löschen',
      tool_trash: 'Papierkorb',
      trash_title: 'Papierkorb',
      trash_hint:
        'Gelöschte Elemente werden hier aufbewahrt, damit du sie wiederherstellen kannst. Das Leeren des Papierkorbs löscht alles darin endgültig.',
      trash_restore: 'Wiederherstellen',
      trash_empty: 'Papierkorb leeren',
      trash_empty_state: 'Der Papierkorb ist leer.',
      trash_load_failed: 'Der Papierkorb konnte nicht geladen werden.',
      trash_restored: '„{name}“ wiederhergestellt.',
      trash_restore_failed_title: 'Wiederherstellung fehlgeschlagen',
      trash_restore_failed_msg:
        'Das Element konnte nicht wiederhergestellt werden. Bitte versuche es erneut.',
      trash_empty_confirm:
        'Alles im Papierkorb endgültig löschen? Dies kann nicht rückgängig gemacht werden.',
      trash_emptying: 'Papierkorb wird geleert…',
      trash_emptied: 'Papierkorb geleert.',
      trash_empty_failed_title: 'Papierkorb konnte nicht geleert werden',
      trash_empty_failed_msg:
        'Beim Leeren des Papierkorbs ist etwas schiefgelaufen. Bitte versuche es erneut.',
      delete_failed_title: 'Löschen fehlgeschlagen',
      delete_failed_msg: 'Das Element konnte nicht gelöscht werden. Bitte versuche es erneut.',
      upload_failed_title: 'Hochladen fehlgeschlagen',
      upload_failed_msg: 'Beim Hochladen ist etwas schiefgelaufen. Bitte versuche es erneut.',
      request_timeout: 'Das Hochladen hat zu lange gedauert und wurde abgebrochen. Prüfe deine Verbindung und versuche es mit weniger oder kleineren Dateien.',
      network_error: 'Netzwerkfehler — das Hochladen konnte nicht abgeschlossen werden. Bitte versuche es erneut.',
      import_failed_title: 'Import fehlgeschlagen',
      import_failed_msg: 'Beim Importieren ist etwas schiefgelaufen. Bitte versuche es erneut.',
      open_failed_title: 'Datei konnte nicht geöffnet werden',
      open_failed_msg: 'Beim Öffnen dieser Datei ist etwas schiefgelaufen. Bitte versuche es erneut.',
      no_matches: 'Keine Treffer',

      /* tabs */
      tabs_aria: 'Geöffnete Dateien',
      close_tab: 'Tab schließen',
      tab_unsaved: 'Nicht gespeicherte Änderungen',
      tabs_limit: 'Tab-Limit erreicht ({max}). Schließe einen Tab, um einen weiteren zu öffnen.',
      tabs_count_tip:
        'Offene Tabs. Es können bis zu {max} Dateien gleichzeitig geöffnet sein — dieses Limit schützt deine Speicherverbindung (z. B. WebDAV) vor Überlastung durch zu viele offene Dateien. Schließe einen Tab, um einen weiteren zu öffnen.',
      tabs_count_tip_adjust:
        'Offene Tabs (max. {max}). Klicken, um das Limit in den Dateispeicher-Einstellungen zu ändern.',
      tabs_setting_title: 'Offene Tabs',
      tabs_setting_hint:
        'Die maximale Anzahl an Dateien, die du gleichzeitig geöffnet halten kannst. Ein höheres Limit öffnet mehr gleichzeitige Verbindungen zu deinem Speicher. Du kannst bis zu 25 einstellen.',
      tabs_setting_default: 'Standard: {n}. Maximum: {max}.',
      tabs_setting_saved: 'Limit für offene Tabs aktualisiert.',
      autosave_setting_title: 'Automatisch speichern',
      autosave_setting_label: 'Änderungen beim Bearbeiten automatisch speichern',
      autosave_setting_hint:
        'Wenn aktiviert, werden Änderungen an Notizen, Zeichnungen und Boards ein paar Sekunden nach dem Tippen in deinem Speicher gesichert — nichts bleibt nur in diesem Browser, sodass alle Geräte synchron bleiben. Wenn deaktiviert, nutze Speichern (oder Strg/Cmd+S). Schreibvorgänge werden gedrosselt, um deine Speicherverbindung zu schonen.',
      autosave_saved: 'Einstellung für automatisches Speichern aktualisiert.',
      sync_enc_title: 'Dateiverschlüsselung',
      sync_enc_label: 'Meine Dateien verschlüsseln',
      sync_enc_hint:
        'Aktiviert (empfohlen): Dateien werden in deinem Browser verschlüsselt, dein Speicheranbieter hält also nur unlesbare Daten. Deaktiviert: Dateien werden unverändert gespeichert, du kannst sie also direkt aus deinem Speicher mit anderen Apps öffnen. Das Umschalten gilt für deinen <strong>gesamten Tresor</strong> — auch jede bereits gespeicherte Datei wird umgewandelt, was bei einem großen Tresor eine Weile dauern kann. Deine Chats bleiben in beiden Fällen verschlüsselt, und du kannst jederzeit zurückwechseln.',
      sync_enc_off_notice:
        'Verschlüsselung ist aus. Deine Dateien werden unverschlüsselt gespeichert und jeder mit Zugriff auf deinen Speicher kann sie lesen.',
      sync_enc_off_title: 'Dateiverschlüsselung ausschalten?',
      sync_enc_off_confirm:
        'Das entschlüsselt deinen gesamten Tresor: Jede bereits in deinem Speicher liegende Datei wird unverschlüsselt neu geschrieben, ebenso alles, was du ab jetzt speicherst. Jeder, der deinen Speicher lesen kann, kann sie dann lesen. Deine Chats bleiben verschlüsselt. Bei einem großen Tresor dauert das eine Weile, und du kannst die Verschlüsselung jederzeit wieder einschalten.',
      sync_enc_off_ok: 'Tresor entschlüsseln',
      sync_enc_on_title: 'Dateiverschlüsselung einschalten?',
      sync_enc_on_confirm:
        'Das verschlüsselt deinen gesamten Tresor: Jede bereits in deinem Speicher liegende Datei wird verschlüsselt neu geschrieben, ebenso alles, was du ab jetzt speicherst. Dein Speicheranbieter kann davon dann nichts mehr lesen. Bei einem großen Tresor dauert das eine Weile — jede Datei wird heruntergeladen, im Browser verschlüsselt und zurückgeschrieben.',
      sync_enc_on_ok: 'Tresor verschlüsseln',
      sync_enc_resume_note:
        'Eine Umwandlung wurde nicht abgeschlossen, einige Dateien liegen also noch in der anderen Form vor. Hier sind sie problemlos lesbar — starte sie erneut, um den Rest abzuschließen.',
      sync_enc_resume_btn: 'Umwandlung abschließen',
      sync_enc_converting_on: 'Tresor wird verschlüsselt…',
      sync_enc_converting_off: 'Tresor wird entschlüsselt…',
      sync_enc_convert_listing: 'Deine Dateien werden gesichtet…',
      sync_enc_convert_done: 'Tresor umgewandelt. {n} Datei(en) neu geschrieben.',
      sync_enc_convert_cancelled:
        'Umwandlung gestoppt. {n} Datei(en) wurden umgewandelt; der Rest ist unverändert und weiterhin lesbar. Nutze „Umwandlung abschließen“, um sie zu vollenden.',
      sync_enc_convert_partial:
        '{n} Datei(en) umgewandelt, {failed} konnten nicht umgewandelt werden. Diese sind unverändert und weiterhin lesbar — nutze „Umwandlung abschließen“, um es erneut zu versuchen.',
      sync_enc_convert_failed_title: 'Umwandlung unvollständig',
      sync_enc_convert_failed: 'Dein Tresor konnte nicht umgewandelt werden.',
      autosave_conflict:
        'Automatisches Speichern pausiert: Diese Datei wurde auf einem anderen Gerät geändert. Speichere manuell, um das zu lösen.',
      last_saved_saving: 'Speichere…',
      last_saved_unsaved: 'Nicht gespeicherte Änderungen',
      last_saved_prefix: 'Gespeichert {when}',
      saved_just_now: 'gerade eben',
      saved_secs_ago: 'vor {count}s',
      saved_mins_ago: 'vor {count} Min.',
      saved_hours_ago: 'vor {count} Std.',
      saved_days_ago: 'vor {count} T.',
      tab_unsaved_title: 'Ohne Speichern schließen?',
      tab_unsaved_msg: '„{name}“ hat nicht gespeicherte Änderungen. Trotzdem schließen?',
      discard: 'Verwerfen',

      prompt_new_note_title: 'Neue Notiz',
      prompt_new_note_ph: 'Name der Notiz',
      prompt_new_file_title: 'Neue Zeichnung',
      prompt_new_file_msg: 'Benenne deine Zeichnung — ohne Endung wird .excalidraw verwendet.',
      prompt_new_file_ph: 'Name der Zeichnung',
      prompt_new_folder_title: 'Neuer Ordner',
      prompt_new_folder_ph: 'Ordnername',
      prompt_rename_ph: 'Neuer Name',
      confirm_delete_msg:
        '„{name}“ löschen? Dies kann nicht rückgängig gemacht werden.',
      conflict_file_title: 'Datei wurde anderswo geändert',
      conflict_file_msg:
        'Diese Datei wurde seit dem Öffnen anderswo geändert. Mit deiner Version überschreiben oder die neueste laden?',
      overwrite: 'Überschreiben',
      reload_latest: 'Neueste laden',
      conflict_drawing_title: 'Zeichnung wurde anderswo geändert',
      conflict_drawing_msg:
        'Diese Zeichnung wurde seit dem Öffnen anderswo geändert. Mit deiner Version überschreiben?',
      tool_kanban: 'Kanban-Board',
      title_new_kanban: 'Neues Kanban-Board mit anpassbaren Spalten erstellen',
      ctx_new_kanban: 'Neues Kanban-Board',
      prompt_new_kanban_title: 'Neues Kanban-Board',
      prompt_new_kanban_msg:
        'Benenne dein Board — ohne Endung wird .kanban verwendet.',
      prompt_new_kanban_ph: 'Board-Name',
      conflict_kanban_title: 'Board wurde anderswo geändert',
      conflict_kanban_msg:
        'Dieses Board wurde seit dem Öffnen anderswo geändert. Mit deiner Version überschreiben?',
      kanban_confirm_title: 'Löschen',
      kanban_default_col1: 'Zu erledigen',
      kanban_default_col2: 'In Arbeit',
      kanban_default_col3: 'Erledigt',
      kanban_add_column: 'Spalte hinzufügen',
      kanban_add_card: 'Karte hinzufügen',
      kanban_column_title_ph: 'Spaltentitel',
      kanban_card_title_ph: 'Kartentitel',
      kanban_card_desc_ph: 'Beschreibung (optional)',
      kanban_delete_column: 'Spalte löschen',
      kanban_delete_card: 'Karte löschen',
      kanban_save_card: 'Speichern',
      kanban_cancel: 'Abbrechen',
      kanban_confirm_delete_column: 'Diese Spalte und alle ihre Karten löschen?',
      kanban_empty: 'Noch keine Karten',
      kanban_link_note: 'Verknüpfte Notiz',
      kanban_link_none: '(keine)',
      kanban_url: 'Link (URL)',
      kanban_url_ph: 'https://…',
      kanban_due: 'Fälligkeitsdatum',
      kanban_open_note: 'Verknüpfte Notiz öffnen',
      kanban_open_url: 'Link öffnen',
      kanban_new_note: 'Neue Notiz erstellen & verknüpfen',
      kanban_drag_column: 'Zum Umsortieren ziehen',
      prompt_new_kanban_note_title: 'Neue verknüpfte Notiz',
      prompt_new_kanban_note_msg:
        'Notiz benennen — ohne Endung wird .md verwendet und mit dieser Karte verknüpft.',
      calendar_due_card: '{card} — {board}',
      del_acc_msg:
        'Dadurch werden dein Konto und ALLE deine Notizen und Dateien dauerhaft gelöscht. Gib zur Bestätigung dein Passwort ein.',
      del_acc_ph: 'Dein Passwort',
      del_acc_ok: 'Endgültig löschen',

      signin: 'Anmelden',
      username: 'Benutzername',
      password: 'Passwort',
      continue: 'Weiter',
      twofa_title: 'Zwei-Faktor-Code',
      twofa_help:
        'Gib den 6-stelligen Code aus deiner Authenticator-App ein.',
      code: 'Code',
      verify_signin: 'Bestätigen & anmelden',
      no_account: 'Kein Konto?',
      create_one: 'Jetzt erstellen',
      create_account: 'Konto erstellen',
      reg_username_hint:
        '3–32 Zeichen: Buchstaben, Zahlen, Bindestriche, Unterstriche.',
      reg_password_hint: 'Mindestens 8 Zeichen.',
      setup_2fa: 'Zwei-Faktor-Authentifizierung einrichten',
      setup_2fa_help:
        'Scanne den QR-Code mit deiner Authenticator-App oder gib den Schlüssel manuell ein.',
      secret: 'Schlüssel',
      copy: 'Kopieren',
      reg_pwmanager_before: 'Tipp: Nutze einen Passwort-Manager wie',
      reg_pwmanager_after:
        'um dein Passwort, deinen Wiederherstellungsschlüssel und deinen TOTP-Schlüssel zu speichern. Dein Tresor ist Ende-zu-Ende verschlüsselt: Wenn du dein Passwort verlierst, kann nur der Wiederherstellungsschlüssel den Zugang wiederherstellen — bewahre sie daher sicher auf.',
      reg_browser_support:
        'Am besten getestet mit Chromium-Browsern (Chrome, Brave) und Firefox. Dein Browser muss die Web Crypto API unterstützen.',
      verification_code: 'Bestätigungscode',
      confirm_finish: 'Bestätigen & abschließen',
      have_account: 'Hast du bereits ein Konto?',

      nav_plans: 'Tarife',
      nav_signin: 'Anmelden',
      nav_create: 'Konto erstellen',
      nav_docs: 'Doku',
      home: 'Startseite',
      back_home: 'Zurück zur Startseite',
      back_to_vault: 'Zurück zum Tresor',
      why_title: 'Warum websidian – und was es nicht ist',
      why_not:
        'websidian ist ein unabhängiges Open-Source-Projekt. Es ist nicht das originale Obsidian (obsidian.md), steht in keiner Verbindung dazu und ist kein Konkurrenzprodukt. Der Name beschreibt nur die Idee: ein Obsidian-artiger Markdown-Tresor, den du in jedem Browser öffnest.',
      why_reason:
        'Das originale Obsidian speichert Notizen lokal auf jedem Gerät und benötigt einen Sync-Dienst, um sie abzugleichen. In vielen Unternehmen darfst du auf Firmen-Laptops keine privaten Sync-Clients oder zusätzliche Apps installieren – damit ist dieser Aufbau unmöglich. Ein Browser ist jedoch fast immer verfügbar, sodass dein Tresor erreichbar bleibt. Nichts zu installieren, kein lokaler Speicher auf Handy oder PC und keine verschlüsselten Backups, um die du dich kümmern musst. Alles wird Ende-zu-Ende in deinem Browser verschlüsselt, sodass der Server nur unlesbaren Chiffretext speichert.',
      why_brain:
        'Es ist bewusst einfach gehalten – genau das, was du im Alltag und im Privatleben brauchst. Das menschliche Gehirn ist dazu da, Ideen zu haben, nicht sie zu speichern. Das ist dein zweites Gehirn.',
      why_learn_more: 'Zur Dokumentation →',
      pricing_title: 'Einfacher, Ende-zu-Ende-verschlüsselter Speicher',
      pricing_lead:
        'Starte kostenlos mit {free}. Brauchst du mehr Platz? Mach eine freiwillige Spende – jeder Tarif ist Ende-zu-Ende verschlüsselt und nur für dich lesbar.',
      pricing_free_name: 'Kostenlos',
      pricing_free_amount: '{free}',
      pricing_free_desc: 'Ende-zu-Ende-verschlüsselter Speicher. Keine Zahlung nötig.',
      pricing_plus_desc:
        'Ende-zu-Ende-verschlüsselter Speicher. Eine freiwillige Spende zur Deckung von Speicher- und Serverkosten.',
      pricing_donation_note:
        'websidian ist ein gemeinnütziges Open-Source-Projekt. Der Beitrag ist eine freiwillige Spende zur Deckung von Speicher- und Serverkosten – kein kommerzieller Kauf.',
      pricing_per_year: ' / Jahr',
      pricing_more: 'Mehr Speicher nötig?',
      pricing_contact_us: 'Kontaktiere uns.',
      cat_hero_line:
        'Hunde schnüffeln. Katzen schweigen. Deine Notizen sind Ende-zu-Ende-verschlüsselt und bewacht von einer Katze.',
      hero_title: 'Dein Wissens-Tresor – im Browser.',
      hero_lead:
        'websidian ist ein quelloffener, datenschutzorientierter Wissens-Tresor, den du aus jedem Browser erreichst. Notizen schreiben, verschachtelte Ordner organisieren, mit Excalidraw skizzieren und PDFs lesen – alles online, ohne Installation. Alles wird Ende-zu-Ende in deinem Browser verschlüsselt, sodass nur du deinen Tresor lesen kannst – nicht einmal der Server. Der Katzen-Agent, eine private KI, die komplett auf deinem eigenen Computer laufen kann, beantwortet Fragen zu deinen Notizen und erstellt, bearbeitet, benennt oder löscht sie für dich.',
      hero_open: 'Tresor öffnen',
      hero_create_free: 'Kostenloses Konto erstellen',
      hero_selfhost: 'Self-Hosting',
      diff_title: 'Worin es sich von Obsidian unterscheidet',
      diff_lead:
        'Das originale Obsidian ist eine Desktop-App, die deine Notizen auf jedem Gerät offline speichert und einen separaten Sync-Dienst benötigt, um sie abzugleichen. websidian dreht das um: Dein Tresor liegt online, Ende-zu-Ende verschlüsselt, und du meldest dich einfach an.',
      card_nosync_h: 'Kein Sync nötig',
      card_nosync_p:
        'Es gibt keinen Sync einzurichten oder zu bezahlen. Deine Notizen sind immer an einem Ort – melde dich von Laptop, PC oder Handy an und mach genau dort weiter, wo du aufgehört hast.',
      card_browser_h: 'Im Browser zuhause',
      card_browser_p:
        'Für die Cloud und den Browser gebaut statt für eine Offline-Desktop-Installation. Öffne einen Tab auf einem beliebigen Gerät und dein gesamter Tresor ist da.',
      card_secure_h: 'Kontobasiert & sicher',
      card_secure_p:
        'Der Zugang ist durch dein Konto mit erforderlicher Zwei-Faktor-Authentifizierung (2FA) geschützt. Datenschutz steht an erster Stelle – kein Tracking, keine Analyse.',
      card_enc_h: 'Zero-Knowledge-Verschlüsselung',
      card_enc_p:
        'Deine Notizen, Zeichnungen und Dateien werden in deinem Browser mit AES-256-GCM verschlüsselt. Der Server erhält ausschließlich Chiffretext, sodass niemand – auch wir nicht – deinen Tresor lesen kann. Deine Speicher-Zugangsdaten und KI-Schlüssel werden genauso verschlüsselt.',
      card_oss_h: 'Open Source',
      card_oss_p:
        'Der gesamte Quellcode ist öffentlich. Nutze die gehostete Version oder betreibe es selbst über das veröffentlichte Container-Image.',
      features_title: 'Funktionen',
      features_lead:
        'Alle alltäglichen Bausteine des originalen Offline-Obsidian – online verfügbar.',
      feat_notes: 'Markdown-Notizen mit Live-Vorschau',
      feat_folders: 'Verschachtelte Ordner zur Organisation deines Tresors',
      feat_links: 'Wiki-artige Verknüpfungen zwischen Notizen',
      feat_weblinks: 'Weblink-Manager — vertrauenswürdige Links speichern & erneut öffnen',
      feat_contacts: 'Kontakte — vCard-Adressbücher, Import & Export fürs Handy',
      feat_kanban: 'Kanban-Boards — visuell planen, Karten verlinken deine Notizen',
      feat_chat:
        'Ende-zu-Ende-verschlüsselter Chat — Dateien & ganze Ordner senden, die direkt in deinem Tresor gespeichert werden',
      feat_excalidraw: 'Excalidraw-Zeichenintegration',
      feat_pdf: 'Eingebauter PDF-Viewer',
      feat_epub: 'EPUB-E-Book-Reader',
      feat_attach: 'Anhänge & Datei-Uploads',
      feat_search: 'Volltextsuche, die in deinem Browser läuft',
      feat_export: 'Exportiere deinen gesamten Tresor als entschlüsseltes Zip',
      feat_2fa: 'Zwei-Faktor-Authentifizierung (2FA)',
      feat_enc: 'Zero-Knowledge-Ende-zu-Ende-Verschlüsselung',
      feat_recovery: 'Wiederherstellungsschlüssel, um den Zugang bei vergessenem Passwort wiederzuerlangen',
      feat_themes: 'Helle & dunkle Designs',
      e2e_title: 'Zero-Knowledge by Design',
      e2e_lead:
        'Dein Tresor wird vollständig in deinem Browser ver- und entschlüsselt. Dein Passwort verlässt nie dein Gerät, und der Server speichert ausschließlich Chiffretext, den er nicht lesen kann.',
      e2e_point_keys_h: 'Nur du hältst die Schlüssel',
      e2e_point_keys_p:
        'Dein Verschlüsselungsschlüssel wird in deinem Browser aus deinem Passwort abgeleitet und nie an den Server gesendet. Wir können deine Notizen, Zeichnungen oder Dateien physisch nicht lesen.',
      e2e_point_recovery_h: 'Bewahre deinen Wiederherstellungsschlüssel sicher auf',
      e2e_point_recovery_p:
        'Bei der Registrierung erhältst du einen einmaligen Wiederherstellungsschlüssel. Er ist der einzige Weg zurück, falls du dein Passwort vergisst. Bewahre ihn an einem sicheren Ort auf.',
      e2e_point_lost_h: 'Passwort verloren, Daten verloren',
      e2e_point_lost_p:
        'Da niemand außer dir deinen Tresor entschlüsseln kann, können wir dein Passwort nicht für dich zurücksetzen. Wenn du sowohl dein Passwort als auch deinen Wiederherstellungsschlüssel verlierst, sind die Daten unwiederbringlich verloren.',
      cta_title: 'Bereit loszulegen?',
      capacity_left_before: 'Noch',
      capacity_left_after:
        'Registrierungsplätze frei — die Kapazität ist begrenzt, während wir skalieren.',

      footer_love_pre: 'Entwickelt mit',
      footer_love_post: 'von',
      footer_source: 'Quellcode (Github)',
      footer_github: 'GitHub',
      footer_deploy: 'Bereitstellung',
      footer_imprint: 'Impressum',
      footer_privacy: 'Datenschutz',
      footer_agb: 'AGB',
      footer_dev: 'Für Developer',
      footer_codetriage: 'Hilf mit, Issues auf CodeTriage',
      footer_deltachat: 'DeltaChat-Kanal',
      footer_disclaimer:
        'websidian ist ein unabhängiges, eigenständiges Open-Source-Projekt. Es besteht keine Verbindung, Zugehörigkeit oder Partnerschaft mit Obsidian (obsidian.md). „Obsidian" ist eine Marke des jeweiligen Inhabers und wird hier nur zum Vergleich genannt.',

      /* Entwicklerbereich (Konto-Dashboard + Doku) */
      dev_title: 'Developer-Bereich',
      dev_hint:
        'websidian ist Open Source. Hilf mit, Issues zu bearbeiten, oder tritt dem DeltaChat Channel bei.',
      dev_codetriage: 'Hilf mit, Issues auf CodeTriage zu bearbeiten',
      dev_deltachat: 'DeltaChat-Kanal',
      dev_h: 'Developer-Bereich',
      dev_p: 'websidian ist Open Source und community-getrieben. Hilf mit, Issues zu bearbeiten, oder tritt dem DeltaChat Channel bei.',
      dev_deltachat_pre: 'Chatte mit Users und Developer in unserem',
      dev_env_note:
        'Beide Links sind über die Umgebungsvariablen <code>CODETRIAGE_BADGE</code> und <code>DELTACHAT_CHANNEL</code> konfigurierbar; ohne Wert wird auf das Badge und den Kanal des Upstream-Projekts zurückgegriffen.',

      /* Impressum-Seite */
      imp_title: 'Impressum',
      imp_intro:
        'Angaben gemäß § 5 ECG und § 24 Mediengesetz (Österreich)',

      imp_s1_h: 'Diensteanbieter / Medieninhaber / Verantwortlich für den Inhalt',
      imp_s1_p1: 'Fabian Waismayer<br />Wien<br />Österreich',
      imp_s1_p2:
        'E-Mail: <a href="mailto:websidian@proton.me">websidian@proton.me</a>',

      imp_s2_h: 'Projekt',
      imp_s2_name: 'Websidian – Open Source Online Service',
      imp_s2_p1:
        'Der öffentlich bereitgestellte Online-Dienst wird vom oben genannten Diensteanbieter betrieben und verantwortet. Die zugrundeliegende Software ist Open Source und wird zusätzlich von der Community mitentwickelt.',

      imp_s3_h: 'Haftung',
      imp_s3_p1:
        'Trotz sorgfältiger Erstellung der Inhalte wird keine Gewähr für Richtigkeit, Vollständigkeit, Aktualität oder Verfügbarkeit übernommen.',
      imp_s3_p2:
        'Für Inhalte externer Links sind ausschließlich deren Betreiber verantwortlich.',

      /* Datenschutz-Seite */
      pp_title: 'Datenschutzerklärung',

      pp_s1_h: '1. Allgemeines',
      pp_s1_p1:
        'Websidian ist ein Open-Source Online-Dienst mit dem Ziel, möglichst wenige personenbezogene Daten zu verarbeiten.',

      pp_s2_h: '2. Benutzerkonto',
      pp_s2_p1: 'Für die Nutzung des Dienstes ist ein Benutzerkonto erforderlich.',
      pp_s2_p2: 'Dabei werden ausschließlich folgende Daten gespeichert:',
      pp_s2_li1: 'frei wählbarer Benutzername',
      pp_s2_li2: 'Passwort-Hash (kein Klartext-Passwort)',
      pp_s2_li3: 'verpflichtende Zwei-Faktor-Authentifizierungsdaten',
      pp_s2_li4:
        'verschlüsselte Verbindungsdaten für den von dir verbundenen Speicher (Host, Schlüssel) — verschlüsselt gespeichert, nie im Klartext',
      pp_s2_p3:
        'Eine Registrierung mit E-Mail-Adresse oder echtem Namen ist nicht erforderlich.',

      pp_s3_h: '3. Inhalte und Verschlüsselung',
      pp_s3_p1:
        'Alle Nutzerdaten werden standardmäßig Ende-zu-Ende verschlüsselt (E2E).',
      pp_s3_p2:
        'Der Betreiber hat keinen Zugriff auf unverschlüsselte Inhalte der Nutzer.',
      pp_s3_p3:
        'Die Entschlüsselung erfolgt ausschließlich auf den Geräten der Nutzer.',
      pp_s3_p4:
        'Deine Dateien werden bei dem Speicheranbieter gespeichert, den du selbst verbindest (z. B. dein eigener S3-Bucket oder WebDAV-/Nextcloud-Server) — nicht von websidian. websidian hält keine Kopie deiner Dateien; es speichert nur die Verbindungsdaten für diesen Speicher, verschlüsselt.',

      pp_s4_h: '4. Technische Daten',
      pp_s4_p1:
        'Der Dienst verarbeitet nur jene technischen Daten, die für den Betrieb zwingend erforderlich sind.',
      pp_s4_p2:
        'Eine dauerhafte Speicherung von IP-Adressen oder vergleichbaren Zugriffsdaten erfolgt nicht.',

      pp_s5_h: '5. Spenden',
      pp_s5_p1:
        'websidian ist ein gemeinnütziges Projekt. Freiwillige Spenden sind optional und werden vollständig über einen externen Anbieter (z. B. PayPal) abgewickelt.',
      pp_s5_p2:
        'websidian verarbeitet und speichert keine Zahlungs- oder Kreditkartendaten.',
      pp_s5_p3: 'Es gelten die Datenschutzbestimmungen des Spendenanbieters.',

      pp_s6_h: '6. Datensicherheit',
      pp_s6_p1:
        'Der Dienst verwendet technische und organisatorische Sicherheitsmaßnahmen, insbesondere:',
      pp_s6_li1: 'Ende-zu-Ende-Verschlüsselung aller Inhalte',
      pp_s6_li2: 'verschlüsselte Speicherung in der Datenbank',
      pp_s6_li3: 'verpflichtende Zwei-Faktor-Authentifizierung',
      pp_s6_li4: 'moderne Authentifizierungsverfahren',

      pp_s7_h: '7. Datenlöschung',
      pp_s7_p1:
        'Nutzer können ihr Konto und alle zugehörigen Daten jederzeit löschen, sofern keine technischen oder rechtlichen Einschränkungen bestehen.',

      pp_s8_h: '8. Rechte der Nutzer',
      pp_s8_p1:
        'Nutzer haben nach geltendem Datenschutzrecht insbesondere das Recht auf:',
      pp_s8_li1: 'Auskunft',
      pp_s8_li2: 'Berichtigung',
      pp_s8_li3: 'Löschung',
      pp_s8_li4: 'Einschränkung der Verarbeitung',
      pp_s8_li5: 'Beschwerde bei einer Datenschutzbehörde',

      pp_s9_h: '9. Kontakt',
      pp_s9_p1:
        'Kontaktanfragen können über die im Impressum angegebene Kontaktadresse gestellt werden.',

      /* AGB-Seite */
      agb_title: 'Nutzungsbedingungen',

      agb_s1_h: '1. Allgemeines',
      agb_s1_p1:
        'Dieses Online-Service wird als privates privacy-first non-profit Open-Source-Projekt betrieben. Die Nutzung erfolgt auf freiwilliger Basis.',
      agb_s1_p2:
        'Der Betreiber bemüht sich um eine hohe Verfügbarkeit des Dienstes und strebt eine Verfügbarkeit von 99,9 % an. Eine bestimmte Verfügbarkeit oder eine dauerhafte Bereitstellung des Dienstes kann jedoch nicht garantiert werden.',

      agb_s2_h: '2. Benutzerkonto',
      agb_s2_p1:
        'Für bestimmte Funktionen kann die Erstellung eines Benutzerkontos erforderlich sein.',
      agb_s2_p2:
        'Nutzer sind für die Sicherheit ihrer Zugangsdaten selbst verantwortlich.',
      agb_s2_p3:
        'Der Betreiber bemüht sich, angemessene technische und organisatorische Sicherheitsmaßnahmen umzusetzen, einschließlich moderner Verschlüsselungsverfahren, Datenbanksicherheit und Zwei-Faktor-Authentifizierung.',

      agb_s3_h: '3. Speicherplatz',
      agb_s3_p1: 'Jeder Nutzer erhält ein kostenloses Speicherkontingent.',
      agb_s3_p2:
        'Zusätzlicher Speicherplatz kann durch Unterstützungszahlungen freigeschaltet werden. Die jeweils verfügbaren Speicherpläne und Kontingente werden auf der Website veröffentlicht.',
      agb_s3_p3:
        'Es besteht kein Anspruch auf zukünftige kostenlose Speichererweiterungen oder unveränderte Speicherkontingente.',

      agb_s4_h: '4. Verfügbarkeit',
      agb_s4_p1: 'Der Betreiber bemüht sich um einen zuverlässigen Betrieb des Services.',
      agb_s4_p2:
        'Wartungsarbeiten, technische Störungen, Sicherheitsmaßnahmen oder Änderungen am Dienst können zu vorübergehenden Einschränkungen führen.',
      agb_s4_p3:
        'Geplante Wartungsarbeiten oder längere Ausfälle werden nach Möglichkeit im Dashboard oder über andere geeignete Kommunikationskanäle angekündigt.',

      agb_s5_h: '5. Nutzungsregeln',
      agb_s5_p1:
        'Nutzer dürfen keine rechtswidrigen Inhalte speichern, verbreiten oder über das Service zugänglich machen.',
      agb_s5_p2: 'Insbesondere untersagt sind Inhalte, die:',
      agb_s5_li1: 'gegen geltendes Recht verstoßen,',
      agb_s5_li2: 'Schadsoftware oder schädlichen Code enthalten,',
      agb_s5_li3: 'Rechte Dritter verletzen,',
      agb_s5_li4: 'missbräuchlich oder betrügerisch verwendet werden.',
      agb_s5_p3:
        'Der Betreiber kann Inhalte entfernen oder Konten einschränken bzw. sperren, wenn ein begründeter Verdacht auf einen Verstoß gegen diese Nutzungsbedingungen besteht.',

      agb_s6_h: '6. Datensicherung',
      agb_s6_p1: 'Nutzer bleiben für Sicherungskopien ihrer Daten selbst verantwortlich.',
      agb_s6_p2:
        'Der Betreiber stellt gegebenenfalls Funktionen zum Export oder Download von Daten bereit. Die Verfügbarkeit solcher Funktionen begründet jedoch keine Garantie gegen Datenverlust.',
      agb_s6_p3:
        'Trotz angemessener technischer Maßnahmen kann ein Verlust von Daten nicht vollständig ausgeschlossen werden.',

      agb_s7_h: '7. Haftung',
      agb_s7_p1: 'Der Dienst wird nach bestem Wissen und Gewissen bereitgestellt.',
      agb_s7_p2:
        'Soweit gesetzlich zulässig, haftet der Betreiber nicht für Datenverlust, Betriebsunterbrechungen, entgangenen Gewinn oder sonstige indirekte Schäden.',
      agb_s7_p3:
        'Eine Haftung für vorsätzlich oder grob fahrlässig verursachte Schäden bleibt unberührt.',

      agb_s8_h: '8. Änderungen des Dienstes',
      agb_s8_p1:
        'Der Betreiber kann Funktionen ändern, erweitern, einschränken oder einstellen.',
      agb_s8_p2:
        'Über wesentliche Änderungen werden Nutzer nach Möglichkeit informiert.',

      agb_s9_h: '9. Beendigung',
      agb_s9_p1: 'Nutzer können ihr Konto jederzeit löschen.',
      agb_s9_p2:
        'Der Betreiber kann den Dienst teilweise oder vollständig einstellen. Sofern möglich, wird dies rechtzeitig über das Dashboard, das Projekt-Repository oder andere geeignete Kommunikationskanäle bekanntgegeben.',

      agb_s10_h: '10. Kontakt',
      agb_s10_p1:
        'Fragen zum Service können über die auf der Website angegebenen Kontaktmöglichkeiten gestellt werden.',
    },
  };

  function detect() {
    try {
      const saved = localStorage.getItem('wo-lang');
      if (saved && dict[saved]) return saved;
    } catch (e) {
      /* ignore */
    }
    const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return dict[nav] ? nav : 'en';
  }

  let lang = detect();

  // Free-tier allowance in bytes. Provided by the server (head partial sets
  // window.__WO_FREE_BYTES__ from STORAGE_QUOTA_GB); falls back to 1 GB.
  let freeBytes =
    Number(
      (typeof window !== 'undefined' && window.__WO_FREE_BYTES__) || 0,
    ) || 1073741824;

  function fmtBytes(bytes) {
    if (!bytes || bytes <= 0) return '';
    if (bytes < 1024) return bytes + ' B';
    const units = ['KB', 'MB', 'GB', 'TB'];
    let value = bytes / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i++;
    }
    return value.toFixed(value >= 10 ? 0 : 1) + ' ' + units[i];
  }

  // Import caps, provided by the server (head partial). Used to show the real
  // limits in the Import dialog. Fall back to the server defaults.
  const maxUploadMb =
    Number((typeof window !== 'undefined' && window.__WO_MAX_UPLOAD_MB__) || 0) ||
    2048;
  const maxImportFiles =
    Number(
      (typeof window !== 'undefined' && window.__WO_MAX_IMPORT_FILES__) || 0,
    ) || 20000;
  const maxImportTotalMb =
    Number(
      (typeof window !== 'undefined' && window.__WO_MAX_IMPORT_TOTAL_MB__) || 0,
    ) || 2048;

  // Paid ("plus") plan size in GB (STORAGE_PLUS_GB). Used by managed-storage
  // copy as {planGb}. Falls back to 3 GB.
  const planGb =
    Number((typeof window !== 'undefined' && window.__WO_PLAN_GB__) || 0) || 3;

  // Render a MB value as a friendly size (e.g. 2048 -> "2 GB", 512 -> "512 MB").
  function fmtMb(mb) {
    if (mb >= 1024) {
      const gb = mb / 1024;
      return (Number.isInteger(gb) ? gb : gb.toFixed(1)) + ' GB';
    }
    return mb + ' MB';
  }

  // Variables injected into every string so static [data-i18n] markup can show
  // dynamic values. {free} = free-tier allowance; {maxUploadSize} = per-file
  // upload cap; {maxImportFiles} = files allowed per import.
  function baseVars() {
    const vars = {
      maxUploadSize: fmtMb(maxUploadMb),
      maxImportFiles: maxImportFiles.toLocaleString(),
      maxImportTotal: fmtMb(maxImportTotalMb),
      planGb: planGb,
    };
    const f = fmtBytes(freeBytes);
    if (f) vars.free = f;
    return vars;
  }

  function t(key, vars) {
    let s =
      (dict[lang] && dict[lang][key] != null ? dict[lang][key] : null) ||
      (dict.en[key] != null ? dict.en[key] : key);
    const merged = Object.assign(baseVars(), vars || {});
    for (const k in merged) {
      s = s.split('{' + k + '}').join(String(merged[k]));
    }
    return s;
  }

  function apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    scope.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.getAttribute('data-i18n-attr')
        .split(';')
        .forEach((pair) => {
          const idx = pair.indexOf(':');
          if (idx < 0) return;
          const attr = pair.slice(0, idx).trim();
          const key = pair.slice(idx + 1).trim();
          if (attr && key) el.setAttribute(attr, t(key));
        });
    });
  }

  window.I18N = {
    get lang() {
      return lang;
    },
    list: Object.keys(dict),
    t: t,
    apply: apply,
    /**
     * Merge a feature's strings into the dictionary (e.g. i18n-ai.js), so
     * large features keep their translations in their own file instead of
     * growing this one. Unknown languages are ignored.
     */
    extend(entries) {
      for (const l in entries) {
        if (dict[l]) Object.assign(dict[l], entries[l]);
      }
    },
    name(l) {
      return (dict[l] && dict[l].lang_name) || l;
    },
    setFreeBytes(n) {
      const v = Number(n);
      if (Number.isFinite(v) && v > 0 && v !== freeBytes) {
        freeBytes = v;
        apply();
      }
    },
    set(l) {
      if (!dict[l] || l === lang) return;
      lang = l;
      try {
        localStorage.setItem('wo-lang', l);
      } catch (e) {
        /* ignore */
      }
      document.documentElement.lang = l;
      apply();
      document.dispatchEvent(new CustomEvent('wo-langchange', { detail: l }));
    },
  };

  // Auto-wire any <select data-lang-switch> so language switchers work on every
  // page without per-page glue code.
  function wireSwitchers() {
    document.querySelectorAll('select[data-lang-switch]').forEach(function (sel) {
      if (sel.__woWired) return;
      sel.__woWired = true;
      sel.value = lang;
      sel.addEventListener('change', function () {
        window.I18N.set(sel.value);
      });
    });
  }
  document.addEventListener('wo-langchange', function () {
    document.querySelectorAll('select[data-lang-switch]').forEach(function (sel) {
      sel.value = lang;
    });
  });

  document.documentElement.lang = lang;
  document.addEventListener('DOMContentLoaded', function () {
    apply();
    wireSwitchers();
  });
})();
