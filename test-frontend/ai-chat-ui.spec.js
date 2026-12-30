'use strict';

// DOM-level check of the cat agent button: it must only exist on screen when
// the operator offers AI Mode, the user enabled it and a tested model is set.
global.t = (key) => key;
global.api = jest.fn();
global.flash = jest.fn();
global.collectVaultPaths = () => [];
window.__WO_AI_ENABLED__ = true;
window.I18N = { apply: () => {}, lang: 'en', t: (k) => k };
window.WOAiUtil = require('../public/js/wo-ai-util');
window.WOAiChatFile = require('../public/js/wo-ai-chatfile');
window.WOMarkdown = { render: (s) => '<p>' + s + '</p>' };
window.WOAiVault = { encrypted: () => true, openInEditor: jest.fn() };
window.requestAnimationFrame = (fn) => setTimeout(fn, 0);

require('../public/js/ai-store.js');
require('../public/js/ai-agent.js');
require('../public/js/ai-chat-ui.js');

const S = window.WOAiStore;
const fab = () => document.getElementById('ai-fab');
const panel = () => document.getElementById('ai-panel');
const ready = {
  providers: [{ id: 'a', type: 'openai', baseUrl: 'http://x/v1', model: 'm', tested: true }],
  activeProviderId: 'a',
};

function setState(patch) {
  Object.assign(S.state, { loaded: true }, patch);
  // Notify listeners through the public API (saveConfig emits).
  global.api.mockResolvedValue({});
  return S.saveConfig(S.state.config);
}

describe('cat agent button', () => {
  beforeAll(() => {
    window.WOCrypto = { encryptTextToB64: async () => 'QQ==' };
    global.ensureVaultKey = async () => 'key';
  });

  it('is rendered hidden by default', () => {
    expect(fab()).not.toBeNull();
    expect(fab().hidden).toBe(true);
    expect(panel().hidden).toBe(true);
  });

  it('appears only with AI Mode on and a tested model', async () => {
    await setState({ userEnabled: false, config: window.WOAiUtil.normalizeConfig(ready) });
    expect(fab().hidden).toBe(true);
    await setState({ userEnabled: true });
    expect(fab().hidden).toBe(false);
  });

  it('opens and closes the panel; hides everything when AI Mode is switched off', async () => {
    fab().click();
    expect(panel().hidden).toBe(false);
    expect(document.body.classList.contains('ai-panel-open')).toBe(true);
    await setState({ userEnabled: false });
    expect(fab().hidden).toBe(true);
    expect(panel().hidden).toBe(true);
  });

  it('never sends the encrypted blob in plaintext', async () => {
    await setState({ userEnabled: true });
    const body = global.api.mock.calls.find((c) => c[1] === '/api/ai/settings')[2];
    expect(body).toEqual({ config: 'QQ==' });
  });
});
