'use strict';

/*
 * Chat history and prompts in the user's own vault (see wo-ai-chatfile.js for
 * the layout). Everything goes through WOAiVault, i.e. the normal encrypted
 * save path, so chats follow the vault's encryption setting and sync like any
 * other note.
 *
 * Load after ai-vault.js. Exposes window.WOAiHistory.
 */
(function () {
  const CF = window.WOAiChatFile;
  const V = () => window.WOAiVault;
  const S = () => window.WOAiStore;

  function enabled() {
    const st = S() && S().state;
    return Boolean(st && st.config && st.config.saveChats);
  }

  async function files() {
    return V().listFiles();
  }

  /** Persist `conv` (creates its file on the first save). */
  async function save(conv, model) {
    if (!enabled() || !conv || !conv.messages.length) return null;
    if (!conv.title) {
      const first = conv.messages.find((m) => m.role === 'user');
      conv.title = CF.defaultChatName(first ? first.content : '', conv.created || Date.now());
    }
    if (!conv.created) conv.created = Date.now();
    if (!conv.file) {
      const existing = new Set((await files()).map((f) => f.path));
      conv.file = CF.uniquePath(CF.chatPath(conv.title), existing);
      conv.title = CF.nameFromPath(conv.file);
    }
    const text = CF.serializeChat(
      { title: conv.title, created: conv.created, model: model || conv.model || '', messages: conv.messages },
      { you: t('ai_hist_you'), agent: t('ai_panel_title'), tool: t('ai_hist_tool') },
    );
    await V().writeNote(conv.file, text);
    return conv.file;
  }

  async function list() {
    return CF.listChats(await files());
  }

  /** Load a chat file into a fresh conversation object (or null). */
  async function load(path) {
    const note = await V().readNote(path);
    const parsed = CF.parseChat(note.fullText);
    if (!parsed) return null;
    return {
      messages: parsed.messages,
      allowAll: false,
      noTools: false,
      title: CF.nameFromPath(path),
      created: parsed.created,
      model: parsed.model,
      file: path,
    };
  }

  /** Rename a chat file; returns the new path. */
  async function rename(path, newName) {
    const name = CF.safeName(newName);
    if (!name) throw new Error(t('ai_err_path'));
    const existing = new Set((await files()).map((f) => f.path));
    existing.delete(path);
    const to = CF.uniquePath(CF.chatPath(name), existing);
    if (to !== path) await V().rename(path, to);
    return to;
  }

  async function remove(path) {
    await V().remove(path);
  }

  async function prompts() {
    return CF.listPrompts(await files());
  }

  async function readPrompt(path) {
    return (await V().readNote(path)).fullText;
  }

  /** Optional standing instructions (AI/Instructions.md), '' when absent. */
  async function instructions() {
    try {
      if (!(await V().exists(CF.INSTRUCTIONS_PATH))) return '';
      const note = await V().readNote(CF.INSTRUCTIONS_PATH);
      return CF.promptBody(note.fullText).slice(0, 4000);
    } catch (e) {
      return '';
    }
  }

  /** Seed AI/Prompts with one example so users see the format. */
  async function createExamplePrompt() {
    const path = CF.PROMPTS_DIR + '/' + CF.safeName(t('ai_prompt_example_name')) + '.md';
    if (!(await V().exists(path))) await V().writeNote(path, t('ai_prompt_example_body'));
    return path;
  }

  window.WOAiHistory = {
    enabled,
    save,
    list,
    load,
    rename,
    remove,
    prompts,
    readPrompt,
    instructions,
    createExamplePrompt,
  };
})();
