'use strict';

// Live model status: a model on a sleeping laptop must show as unreachable.
const provider = { id: 'lm', type: 'openai', baseUrl: 'http://127.0.0.1:1234/v1', model: 'qwen', tested: true };
let storeListener = null;
window.WOAiStore = {
  provider: () => provider,
  fabVisible: () => true,
  onChange: (fn) => (storeListener = fn),
};
const listModels = jest.fn();
class AiError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
window.WOAiProviders = { listModels, AiError };
require('../public/js/ai-status.js');
const ST = window.WOAiStatus;

describe('AI connection status', () => {
  it('reports online when /models answers and the model is loaded', async () => {
    listModels.mockResolvedValueOnce(['qwen', 'other']);
    const st = await ST.check(provider, { force: true });
    expect(st.status).toBe('online');
    expect(st.error).toBeNull();
  });

  it('warns when the server answers but the model is not loaded', async () => {
    listModels.mockResolvedValueOnce(['other']);
    const st = await ST.check(provider, { force: true });
    expect(st.status).toBe('online');
    expect(st.error).toBe('ai_conn_model_missing');
  });

  it('reports offline when the machine is unreachable (sleep, LM Studio closed)', async () => {
    listModels.mockRejectedValueOnce(new AiError('ai_err_cors'));
    const seen = [];
    const off = ST.onChange(() => seen.push(ST.get('lm').status));
    const st = await ST.check(provider, { force: true });
    off();
    expect(st.status).toBe('offline');
    expect(seen).toContain('offline');
  });

  it('treats a probe timeout as offline', async () => {
    const e = new Error('timeout');
    e.name = 'TimeoutError';
    listModels.mockRejectedValueOnce(e);
    expect((await ST.check(provider, { force: true })).status).toBe('offline');
  });

  it('takes the outcome of real chat requests into account', () => {
    ST.report('lm', true);
    expect(ST.get('lm').status).toBe('online');
    ST.report('lm', false, 'ai_err_network');
    expect(ST.get('lm').status).toBe('offline');
    // Errors that prove the server answered do not flip it to offline.
    ST.report('lm', true);
    ST.report('lm', false, 'ai_err_auth');
    expect(ST.get('lm').status).toBe('online');
  });

  it('does not probe twice at once and throttles unforced checks', async () => {
    listModels.mockClear();
    let release;
    listModels.mockReturnValueOnce(new Promise((r) => (release = r)));
    const a = ST.check(provider, { force: true });
    const b = ST.check(provider, { force: true });
    release(['qwen']);
    await Promise.all([a, b]);
    await ST.check(provider);
    expect(listModels).toHaveBeenCalledTimes(1);
  });

  it('goes offline immediately when the device loses its network', () => {
    ST.report('lm', true);
    window.dispatchEvent(new Event('offline'));
    expect(ST.get('lm').status).toBe('offline');
    expect(typeof storeListener).toBe('function');
  });
});
