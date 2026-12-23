const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
process.env.GCLOUD_PROJECT = 'demo-voice';
delete process.env.HF_TOKEN;
delete process.env.FIREBASE_CONFIG;
const handlers = require('../index');
const { getAuth } = require('firebase-admin/auth');
const { GoogleAuth } = require('google-auth-library');
let serial = 0;
let calls;

beforeEach(t => {
  delete process.env.VOICE_VERTEX_MODEL;
  serial++;
  calls = 0;
  t.mock.method(getAuth(), 'verifyIdToken', async token => {
    if (token !== 'fixture') throw Error('invalid');
    return { uid: 'synthetic-' + serial };
  });
  t.mock.method(GoogleAuth.prototype, 'getClient', async () => {
    calls++;
    return { getAccessToken: async () => ({ token: 'fixture' }) };
  });
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    throw Error('private-sample');
  });
});
afterEach(() => { delete process.env.VOICE_VERTEX_MODEL; });

async function invoke(name, method = 'POST', authorization = 'Bearer fixture', body = {}) {
  const res = {
    set() {},
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; },
    send() {},
  };
  await handlers[name]({ method, headers: { authorization }, body }, res);
  return res;
}

const images = ['imageCaptionProxy', 'imageToAACPhrases', 'ocrToAACPhrases'];
for (const name of [...images, 'aacPhraseSuggestions']) {
  test(name + ' authenticates before processing', async () => {
    assert.equal((await invoke(name, 'OPTIONS', '')).code, 204);
    assert.equal((await invoke(name, 'GET')).code, 405);
    assert.equal((await invoke(name, 'POST', '')).code, 401);
    assert.equal((await invoke(name, 'POST', 'Bearer invalid')).code, 401);
    assert.equal(calls, 0);
  });
}

for (const name of images) {
  test(name + ' rejects missing and oversized images', async () => {
    assert.equal((await invoke(name)).code, 400);
    assert.equal((await invoke(name, 'POST', undefined, { image: 'a'.repeat(7000001) })).code, 400);
    assert.equal(calls, 0);
  });
}

test('unconfigured or invalid regional model prevents outgoing content', async () => {
  for (const name of ['imageToAACPhrases', 'ocrToAACPhrases', 'aacPhraseSuggestions']) {
    delete process.env.VOICE_VERTEX_MODEL;
    for (const value of ['', '../invalid']) {
      if (value) process.env.VOICE_VERTEX_MODEL = value;
      const res = await invoke(name, 'POST', undefined, { image: '/9j/' });
      assert.equal(res.code, 503);
      assert.deepEqual(res.data.suggestions || res.data.phrases, []);
    }
  }
  assert.equal(calls, 0);
});

test('upstream errors stay out of logs and response', async t => {
  process.env.VOICE_VERTEX_MODEL = 'fixture-model';
  const errors = t.mock.method(console, 'error', () => {});
  const res = await invoke('aacPhraseSuggestions');
  assert.equal(res.code, 500);
  assert.equal(calls, 2);
  assert.equal(errors.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify([errors.mock.calls[0].arguments, res.data]), /private-sample/);
});

test('regional suggestions use bounded requests and filter returned text', async t => {
  process.env.VOICE_VERTEX_MODEL = 'fixture-model';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^https:\/\/europe-west1-aiplatform\.googleapis\.com\/.*\/fixture-model:generateContent$/);
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    const text = JSON.stringify(['Hello', 5, 'x'.repeat(41), '', 'Yes']);
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  });
  const res = await invoke('aacPhraseSuggestions');
  assert.equal(res.code, 200);
  assert.deepEqual(res.data.suggestions, ['Hello', 'Yes']);
});

test('per-user request cap applies before forwarding', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await invoke('imageCaptionProxy')).code, 400);
  assert.equal((await invoke('imageCaptionProxy')).code, 429);
  assert.equal(calls, 0);
});

test('revoked identity is refused before any provider request', async t => {
  process.env.VOICE_VERTEX_MODEL = 'fixture-model';
  const verify = t.mock.method(getAuth(), 'verifyIdToken', async (_token, checkRevoked) => {
    if (checkRevoked) throw Object.assign(Error('revoked'), { code: 'auth/id-token-revoked' });
    return { uid: 'stale-session' };
  });
  const res = await invoke('aacPhraseSuggestions');
  assert.equal(res.code, 401);
  assert.deepEqual(verify.mock.calls[0].arguments, ['fixture', true]);
  assert.equal(calls, 0);
});
