'use strict';

/*
 * Landing page showcase strings, merged into window.I18N by I18N.extend so
 * i18n.js does not keep growing. Every key exists in en and de.
 * Loaded right after i18n.js (partials/head.ejs).
 */
(function () {
  if (!window.I18N || !window.I18N.extend) return;
  window.I18N.extend({
    en: {
      hero_kicker: 'Your private second brain',
      footer_love_and: 'and the',
      footer_contributors: 'contributors',
      show_kicker: 'See it in action',
      show_h: 'Everything you know, in one encrypted vault',
      show_lead:
        'Notes, links, tasks, drawings, books and contacts, linked together and always with you. Open it in any browser on your laptop, PC or phone, and let the Cat Agent answer questions and create, edit or delete notes for you.',
      show_alt_main: 'websidian with the file tree, an open note and the Cat Agent answering from the vault',
      show_alt_phone: 'The Cat Agent chat on a phone',
      show_alt_kanban: 'A Kanban board in websidian',
      show_alt_cal: 'The websidian calendar showing files changed per day',
      show_cap_main: 'Your notes, folders and the Cat Agent, which reads and changes your notes, side by side. On the phone the chat fills the screen.',
      show_cap_kanban_h: 'Plan',
      show_cap_kanban: 'Kanban boards whose cards link to your notes.',
      show_cap_cal_h: 'Look back',
      show_cap_cal: 'The calendar shows what you created or changed each day.',
    },
    de: {
      hero_kicker: 'Dein privates zweites Gehirn',
      footer_love_and: 'und den',
      footer_contributors: 'Mitwirkenden',
      show_kicker: 'So sieht es aus',
      show_h: 'Alles, was du weißt, in einem verschlüsselten Vault',
      show_lead:
        'Notizen, Links, Aufgaben, Zeichnungen, Bücher und Kontakte, miteinander verknüpft und immer dabei. Öffne es in jedem Browser auf Laptop, PC oder Handy und lass den Katzen-Agenten Fragen beantworten und Notizen für dich erstellen, bearbeiten oder löschen.',
      show_alt_main: 'websidian mit Dateibaum, einer geöffneten Notiz und dem Katzen-Agenten, der aus dem Vault antwortet',
      show_alt_phone: 'Der Chat des Katzen-Agenten auf einem Handy',
      show_alt_kanban: 'Ein Kanban-Board in websidian',
      show_alt_cal: 'Der websidian-Kalender mit den pro Tag geänderten Dateien',
      show_cap_main: 'Deine Notizen, Ordner und der Katzen-Agent, der deine Notizen liest und ändert, nebeneinander. Auf dem Handy füllt der Chat den Bildschirm.',
      show_cap_kanban_h: 'Planen',
      show_cap_kanban: 'Kanban-Boards, deren Karten auf deine Notizen verweisen.',
      show_cap_cal_h: 'Zurückblicken',
      show_cap_cal: 'Der Kalender zeigt, was du an jedem Tag erstellt oder geändert hast.',
    },
  });
})();
