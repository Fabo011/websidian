'use strict';

/*
 * Strings for end-to-end sealed storage credentials (storage sessions) and
 * the "What websidian can and cannot read" docs section. Merged into
 * window.I18N by I18N.extend so i18n.js does not keep growing. Every key
 * exists in en and de. Loaded right after i18n.js (partials/head.ejs).
 */
(function () {
  if (!window.I18N || !window.I18N.extend) return;
  window.I18N.extend({
    en: {
      docs_flow_h: 'How your storage credentials stay private',
      docs_flow_p:
        'The sequence below shows how storage credentials are sealed with your vault key, opened for one sign-in only, and removed again at logout.',
      docs_flow_alt:
        'Sequence diagram: the browser seals the storage credentials with the vault key, the server opens them only for the current sign-in',
      docs_flow_cap:
        'Click to enlarge. PlantUML source: docs/architecture/diagrams/storage-credentials-flow.puml',
      docs_dv_h: 'Data versions',
      docs_dv_p:
        'Every account stores a <code>dataVersion</code>. The app ships with <code>database_version.txt</code> (currently <code>2</code>). When you sign in and your version is lower, the pending clean-up steps run once and your version is raised. Accounts already at the current version run no migration code. Version 2 removes the old server-readable copy of your storage credentials (encrypted with <code>ENCRYPTION_KEY</code>) after your browser has sealed them with your vault key.',
      storage_locked_title: 'Your storage is locked',
      storage_locked_msg:
        'For your security, websidian only keeps your storage credentials while you are signed in, and this sign-in can no longer open them. Please sign in again to continue.',
      storage_locked_action: 'Sign in again',
      session_ended:
        'Your session has ended. Please sign in again. Your storage credentials are only used while you are signed in.',
      docs_toc_read: 'What websidian can and cannot read',
      docs_read_h: 'What websidian can and cannot read',
      docs_read_p1:
        'websidian manages your vault, but your secrets stay with you. Everything in the left column is encrypted in your browser with your vault key, which never leaves your device. The server stores it, but cannot read it.',
      docs_read_th_cannot: 'websidian cannot read',
      docs_read_th_can: 'websidian stores, but needs to check',
      docs_read_cannot:
        '<ul><li>Your notes and files (unless you turn file encryption off)</li><li>Your storage credentials (S3 keys, WebDAV passwords)</li><li>Your AI settings and API keys</li><li>Your chat messages</li><li>Your password and vault key</li></ul>',
      docs_read_can:
        '<ul><li>Your username</li><li>A hash of your password, to check your sign-in</li><li>Your 2FA secret, to check your codes (encrypted at rest)</li><li>File and folder names, so the file tree works</li><li>Billing ids for a paid plan (encrypted at rest)</li></ul>',
      docs_read_p2:
        '<strong>How your storage is reached.</strong> When you sign in, your browser decrypts your storage credentials and hands them to the server for this sign-in only. The server keeps them encrypted with a one-time key that only your browser cookie holds, and forgets them when you log out or the session ends. A stolen database or backup contains nothing that opens your storage.',
      docs_read_p3:
        '<strong>When your session ends</strong> you are asked to sign in again. That is expected: without your sign-in, websidian has no way to open your storage.',
      docs_read_p4:
        '<strong>Managed storage</strong> (storage provided by websidian) is the one exception: there the server uses the operator\'s own storage account, your files are still end-to-end encrypted.',
      docs_trash_sealed:
        'With your own storage (S3 or WebDAV) the clean-up runs <strong>when you sign in</strong>, because websidian can only open your storage while you are signed in.',
    },
    de: {
      docs_flow_h: 'So bleiben deine Speicher-Zugangsdaten privat',
      docs_flow_p:
        'Das Ablaufdiagramm zeigt, wie Speicher-Zugangsdaten mit deinem Vault-Schlüssel versiegelt, nur für eine Anmeldung geöffnet und beim Abmelden wieder entfernt werden.',
      docs_flow_alt:
        'Ablaufdiagramm: Der Browser versiegelt die Speicher-Zugangsdaten mit dem Vault-Schlüssel, der Server öffnet sie nur für die aktuelle Anmeldung',
      docs_flow_cap:
        'Zum Vergrößern klicken. PlantUML-Quelle: docs/architecture/diagrams/storage-credentials-flow.puml',
      docs_dv_h: 'Datenversionen',
      docs_dv_p:
        'Jedes Konto speichert eine <code>dataVersion</code>. Die App wird mit <code>database_version.txt</code> ausgeliefert (aktuell <code>2</code>). Ist deine Version bei der Anmeldung niedriger, laufen die ausstehenden Bereinigungsschritte einmal und deine Version wird erhöht. Konten mit aktueller Version führen keinen Migrationscode aus. Version 2 entfernt die alte, für den Server lesbare Kopie deiner Speicher-Zugangsdaten (verschlüsselt mit <code>ENCRYPTION_KEY</code>), nachdem dein Browser sie mit deinem Vault-Schlüssel versiegelt hat.',
      storage_locked_title: 'Dein Speicher ist gesperrt',
      storage_locked_msg:
        'Zu deiner Sicherheit hält websidian deine Speicher-Zugangsdaten nur, solange du angemeldet bist, und diese Anmeldung kann sie nicht mehr öffnen. Bitte melde dich erneut an, um weiterzumachen.',
      storage_locked_action: 'Erneut anmelden',
      session_ended:
        'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an. Deine Speicher-Zugangsdaten werden nur genutzt, solange du angemeldet bist.',
      docs_toc_read: 'Was websidian lesen kann und was nicht',
      docs_read_h: 'Was websidian lesen kann und was nicht',
      docs_read_p1:
        'websidian verwaltet deinen Vault, aber deine Geheimnisse bleiben bei dir. Alles in der linken Spalte wird in deinem Browser mit deinem Vault-Schlüssel verschlüsselt, der dein Gerät nie verlässt. Der Server speichert es, kann es aber nicht lesen.',
      docs_read_th_cannot: 'websidian kann nicht lesen',
      docs_read_th_can: 'websidian speichert und muss prüfen',
      docs_read_cannot:
        '<ul><li>Deine Notizen und Dateien (außer du schaltest die Dateiverschlüsselung aus)</li><li>Deine Speicher-Zugangsdaten (S3-Schlüssel, WebDAV-Passwörter)</li><li>Deine KI-Einstellungen und API-Schlüssel</li><li>Deine Chat-Nachrichten</li><li>Dein Passwort und deinen Vault-Schlüssel</li></ul>',
      docs_read_can:
        '<ul><li>Deinen Benutzernamen</li><li>Einen Hash deines Passworts, um die Anmeldung zu prüfen</li><li>Dein 2FA-Geheimnis, um deine Codes zu prüfen (verschlüsselt gespeichert)</li><li>Datei- und Ordnernamen, damit der Dateibaum funktioniert</li><li>Abrechnungs-IDs für einen bezahlten Tarif (verschlüsselt gespeichert)</li></ul>',
      docs_read_p2:
        '<strong>So wird dein Speicher erreicht.</strong> Bei der Anmeldung entschlüsselt dein Browser deine Speicher-Zugangsdaten und gibt sie dem Server nur für diese Anmeldung. Der Server hält sie verschlüsselt mit einem Einmal-Schlüssel, den nur dein Browser-Cookie kennt, und vergisst sie beim Abmelden oder wenn die Sitzung endet. Eine gestohlene Datenbank oder Sicherung enthält nichts, womit sich dein Speicher öffnen lässt.',
      docs_read_p3:
        '<strong>Wenn deine Sitzung endet</strong>, wirst du gebeten, dich erneut anzumelden. Das ist gewollt: Ohne deine Anmeldung kann websidian deinen Speicher nicht öffnen.',
      docs_read_p4:
        '<strong>Verwalteter Speicher</strong> (von websidian bereitgestellt) ist die einzige Ausnahme: Dort nutzt der Server das Speicherkonto des Betreibers, deine Dateien bleiben trotzdem Ende-zu-Ende-verschlüsselt.',
      docs_trash_sealed:
        'Mit eigenem Speicher (S3 oder WebDAV) läuft die Bereinigung <strong>bei deiner Anmeldung</strong>, weil websidian deinen Speicher nur öffnen kann, während du angemeldet bist.',
    },
  });
})();
