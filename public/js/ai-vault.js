'use strict';

/*
 * Vault access for the AI agent. A thin facade over app.js's own helpers
 * (`api`, `encryptContent`, `decryptContent`, `buildSearchIndex`, tab sync …),
 * which are classic-script globals, so every read and write goes through the
 * exact same encrypt/decrypt and save path as a human edit: an encrypted vault
 * stays encrypted, a plaintext vault stays plaintext.
 *
 * Load AFTER app.js. Exposes window.WOAiVault.
 */
(function () {
  const U = window.WOAiUtil;

  const MAX_READ_CHARS = 60000;

  function findNode(nodes, path) {
    if (!path) return { type: 'dir', path: '', children: nodes };
    const segs = path.split('/');
    let level = nodes;
    let node = null;
    for (let i = 0; i < segs.length; i++) {
      node = (level || []).find((n) => n.name === segs[i]);
      if (!node) return null;
      level = node.children;
    }
    return node;
  }

  async function tree() {
    return (await api('GET', '/api/tree')) || [];
  }

  async function listFiles() {
    return (await api('GET', '/api/files')) || [];
  }

  async function exists(path) {
    return Boolean(findNode(await tree(), path));
  }

  async function listFolder(path) {
    const node = findNode(await tree(), path);
    if (!node || node.type !== 'dir') throw new Error(t('ai_err_not_found'));
    return (node.children || [])
      .filter((c) => !c.name.startsWith('.'))
      .map((c) => ({ name: c.name, path: c.path, type: c.type }));
  }

  /** Read a text note: {path, text, version, truncated}. */
  async function readNote(path) {
    const data = await api('GET', '/api/file?path=' + encodeURIComponent(path));
    const text = await decryptContent(data.content);
    const truncated = text.length > MAX_READ_CHARS;
    return {
      path,
      text: truncated ? text.slice(0, MAX_READ_CHARS) : text,
      fullText: text,
      version: data.version,
      truncated,
    };
  }

  async function ensureParent(path) {
    const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    if (!parent) return;
    await api('POST', '/api/folder', { path: parent }).catch(() => {});
  }

  /** Write a note through the normal (encrypting) save path. */
  async function writeNote(path, text, baseVersion) {
    await ensureParent(path);
    const res = await api('PUT', '/api/file', {
      path,
      content: await encryptContent(text),
      baseVersion: baseVersion || undefined,
    });
    await afterWrite(path, text, res && res.version);
    return res;
  }

  async function createFolder(path) {
    await api('POST', '/api/folder', { path });
    await afterChange();
  }

  async function rename(from, to) {
    await ensureParent(to);
    await api('POST', '/api/rename', { from, to }, false, MUTATION_TIMEOUT_MS);
    try {
      renameTabPaths(from, to);
    } catch (e) {
      /* tab sync is best effort */
    }
    await afterChange();
  }

  /** Soft delete: the server moves it into the restorable trash. */
  async function remove(path) {
    await api(
      'DELETE',
      '/api/entry?path=' + encodeURIComponent(path),
      undefined,
      false,
      MUTATION_TIMEOUT_MS,
    );
    try {
      await closeTabsUnder(path);
    } catch (e) {
      /* ignore */
    }
    await afterChange();
  }

  /** BM25 over the decrypted, client-side content index. */
  async function search(query, limit) {
    await buildSearchIndex();
    // Saved AI chats would only echo old answers back: keep them out.
    const docs = searchIndex.docs.filter(
      (d) => U.validateAiPath(d.path).ok && !d.path.startsWith('AI/Chats/'),
    );
    return U.bm25Rank(docs, query, { limit });
  }

  /** Refresh the tree and the search index after the agent changed the vault. */
  async function afterChange() {
    try {
      invalidateSearchIndex();
      await loadTree();
    } catch (e) {
      /* the UI refresh must never fail the tool call */
    }
  }

  // Keep an open, unedited tab in step with what the agent just wrote, so the
  // user's next save does not run into a needless conflict.
  async function afterWrite(path, text, version) {
    try {
      const tab = TABS.list.find((x) => x.path === path && x.kind === 'editor');
      if (tab && !tab.dirty) {
        if (tab.id === TABS.activeId) {
          await reloadActiveEditor();
        } else {
          tab.content = text;
          if (version) tab.version = version;
        }
      }
    } catch (e) {
      /* ignore */
    }
    await afterChange();
  }

  function encrypted() {
    try {
      return syncEncryptionOn();
    } catch (e) {
      return true;
    }
  }

  async function openInEditor(path) {
    try {
      await openFile(path);
    } catch (e) {
      /* ignore */
    }
  }

  window.WOAiVault = {
    tree,
    listFiles,
    exists,
    listFolder,
    readNote,
    writeNote,
    createFolder,
    rename,
    remove,
    search,
    encrypted,
    openInEditor,
  };
})();
