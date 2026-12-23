const { prepare, selectConfig } = require('../../scripts/prepare-accounts.cjs');
const approved = {
  EAS_BUILD_PROFILE: 'production-accounts', EAS_BUILD: 'true', VOICE_ACCOUNT_BUILD: '1',
  EAS_BUILD_PLATFORM: 'android', EAS_BUILD_PROJECT_ID: '40248271-421a-4a83-bd92-16c7d4767eef',
};

test('guest, web and ordinary EAS profiles do not fetch registrations', async () => {
  expect(require('../../accountRegistration.json')).toEqual({});
  const request = jest.fn(), write = jest.fn();
  for (const profile of [undefined, 'preview', 'production', 'development']) {
    await prepare({ EAS_BUILD_PROFILE: profile }, request, write);
  }
  expect(request).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

test.each(['EAS_BUILD_PROFILE', 'EAS_BUILD', 'EAS_BUILD_PROJECT_ID', 'EAS_BUILD_PLATFORM', 'VOICE_ACCOUNT_BUILD'])(
  'account build requires verified %s', async field => {
    const request = jest.fn();
    await expect(prepare({ ...approved, [field]: 'incorrect' }, request, jest.fn())).rejects.toThrow('Wrong build context');
    expect(request).not.toHaveBeenCalled();
  });

test('builder refuses a changed or incomplete public registration', async () => {
  const write = jest.fn();
  const wrong = { projectId: 'commai-b98fe', apiKey: 'demo', appId: 'demo', databaseURL: 'demo',
    authDomain: 'demo', messagingSenderId: 'demo', storageBucket: 'demo' };
  expect(() => selectConfig(wrong)).toThrow('registration changed');
  await expect(prepare(approved, async () => ({ ok: true, json: async () => ({}) }), write)).rejects.toThrow('Incomplete');
  await expect(prepare(approved, async () => ({ ok: false }), write)).rejects.toThrow('unavailable');
  expect(write).not.toHaveBeenCalled();
});
