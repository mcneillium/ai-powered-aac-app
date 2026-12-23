/* eslint-env node, jest */
// Firebase security rules: behaviour tests against the LOCAL emulators only.
//
// Run with `npm run test:rules` (needs JDK 21+). It starts the Realtime
// Database and Storage emulators for the project "demo-voice-rules". A
// "demo-" project id is local-only by design: the emulators never contact a
// real Firebase project and no credentials are used. The guard below refuses
// to run otherwise.
//
// Cases = docs/release/deployment-checklist.md §1a (database) and §1b
// (storage), plus the shapes the app actually writes, so a rules change that
// would reject the app's own data fails here before any deploy.

const { readFileSync } = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { ref, set, update, push, get } = require('firebase/database');
const { ref: storageRef, uploadBytes } = require('firebase/storage');

const PROJECT_ID = 'demo-voice-rules';
const ROOT = path.resolve(__dirname, '..');
const UID = 'alice';

function emulatorHost(variable, value) {
  if (!value) {
    throw new Error(`${variable} is not set. Run these tests with "npm run test:rules", which starts the local emulators.`);
  }
  const [host, port] = value.split(':');
  if (!/^(127\.0\.0\.1|localhost|::1)$/.test(host)) {
    throw new Error(`${variable}=${value} is not a local emulator; refusing to run.`);
  }
  return { host, port: Number(port) };
}

let env;
let alice;
let guest;
let signedOut;

beforeAll(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('Rules tests must use a demo- project.');
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    database: {
      rules: readFileSync(path.join(ROOT, 'database.rules.json'), 'utf8'),
      ...emulatorHost('FIREBASE_DATABASE_EMULATOR_HOST', process.env.FIREBASE_DATABASE_EMULATOR_HOST),
    },
    storage: {
      rules: readFileSync(path.join(ROOT, 'storage.rules'), 'utf8'),
      ...emulatorHost('FIREBASE_STORAGE_EMULATOR_HOST', process.env.FIREBASE_STORAGE_EMULATOR_HOST),
    },
  });
  alice = env.authenticatedContext(UID, { firebase: { sign_in_provider: 'password' } });
  guest = env.authenticatedContext('guest1', { firebase: { sign_in_provider: 'anonymous' } });
  signedOut = env.unauthenticatedContext();
});

afterAll(async () => {
  if (env) await env.cleanup();
});

beforeEach(async () => {
  await env.clearDatabase();
});

const db = (ctx) => ctx.database();
const storage = (ctx) => ctx.storage(`${PROJECT_ID}.appspot.com`);
const bytes = (mb) => new Uint8Array(mb * 1024 * 1024);

const goodLog = {
  action: 'playground_test',
  timestamp: 1754300000000,
  level: 'INFO',
  sessionId: 'session_playground',
  carerId: UID,
  targetUserId: UID,
  deviceInfo: { platform: 'android', appVersion: '1.2.0' },
};

describe('database rules: checklist §1a', () => {
  test('userLogs: a whitelisted entry is allowed', async () => {
    await assertSucceeds(set(ref(db(alice), `userLogs/${UID}/testId`), goodLog));
  });

  test('userLogs: an unlisted field is denied', async () => {
    await assertFails(set(ref(db(alice), `userLogs/${UID}/t2`), { ...goodLog, junkField: 'should-be-rejected' }));
  });

  test('userLogs: an unlisted deviceInfo field is denied', async () => {
    await assertFails(set(ref(db(alice), `userLogs/${UID}/t3`), {
      action: 'playground_test',
      timestamp: 1754300000000,
      deviceInfo: { platform: 'android', appVersion: '1.2.0', imei: '123456' },
    }));
  });

  test('feedback: an entry is allowed', async () => {
    await assertSucceeds(set(ref(db(alice), `feedback/${UID}/e1`), { feedback: 'playground test', timestamp: 1754300000000 }));
  });

  test('feedback: an unlisted field is denied', async () => {
    await assertFails(set(ref(db(alice), `feedback/${UID}/e2`), { feedback: 'x', timestamp: 1, junkField: 'x' }));
  });
});

describe('database rules: what the app writes', () => {
  test('logEvent push with serverTimestamp is allowed', async () => {
    await assertSucceeds(push(ref(db(alice), `userLogs/${UID}`), { ...goodLog, serverTimestamp: { '.sv': 'timestamp' } }));
  });

  test('the logs_synced summary is allowed', async () => {
    await assertSucceeds(push(ref(db(alice), `userLogs/${UID}`), {
      action: 'logs_synced', count: 3, timestamp: 1, carerId: UID, serverTimestamp: { '.sv': 'timestamp' },
    }));
  });

  test('a settings patch with Voice 2 keys is allowed', async () => {
    await assertSucceeds(update(ref(db(alice), `userSettings/${UID}`), {
      uiMode: 'child',
      boardLayout: 'studio',
      personalLearning: true,
      modeProfiles: { child: { theme: 'light', symbolStyle: 'symbols' } },
      gridSize: 4,
      textScale: 1.25,
    }));
  });

  test('a custom word (own tile) is allowed', async () => {
    await assertSucceeds(set(ref(db(alice), `customVocab/${UID}`), {
      items: [{ id: '1', word: 'grandma', category: 'noun', source: 'manual', createdAt: 1, updatedAt: 1 }],
      deletedIds: { 9: 1 },
    }));
  });

  test('userSync lastActivity is allowed', async () => {
    await assertSucceeds(set(ref(db(alice), `userSync/${UID}`), { lastActivity: new Date(0).toISOString() }));
  });

  test("another user's logs are denied", async () => {
    await assertFails(set(ref(db(alice), 'userLogs/bob/x'), goodLog));
  });

  test('a signed-out write is denied', async () => {
    await assertFails(set(ref(db(signedOut), `userLogs/${UID}/x`), goodLog));
  });

  test('an unknown top-level path is denied', async () => {
    await assertFails(set(ref(db(alice), `sessions/${UID}/x`), { a: 1 }));
  });

  test('feedback cannot be read back', async () => {
    await assertFails(get(ref(db(alice), `feedback/${UID}`)));
  });
});

describe('storage rules: checklist §1b', () => {
  test('own 1 MB JPEG is allowed', async () => {
    await assertSucceeds(uploadBytes(storageRef(storage(alice), `users/${UID}/x.jpg`), bytes(1), { contentType: 'image/jpeg' }));
  });

  test('10 MB is denied (5 MB cap)', async () => {
    await assertFails(uploadBytes(storageRef(storage(alice), `users/${UID}/big.jpg`), bytes(10), { contentType: 'image/jpeg' }));
  });

  test('a PDF is denied (images only)', async () => {
    await assertFails(uploadBytes(storageRef(storage(alice), `users/${UID}/x.pdf`), bytes(1), { contentType: 'application/pdf' }));
  });

  test("someone else's folder is denied", async () => {
    await assertFails(uploadBytes(storageRef(storage(alice), 'users/someone-else/x.jpg'), bytes(1), { contentType: 'image/jpeg' }));
  });

  test('an anonymous (guest) upload is denied', async () => {
    await assertFails(uploadBytes(storageRef(storage(guest), 'users/guest1/x.jpg'), bytes(1), { contentType: 'image/jpeg' }));
  });
});

describe('operational event contract', () => {
  test('exact dashboard shape is accepted, transcripts and nested timestamp payloads are denied', async () => {
    const log = ref(db(alice), 'userLogs/alice/dashboard');
    const entry = { action: 'Viewed logs', timestamp: 123, level: 'INFO', targetUserId: UID, carerId: UID, source: 'dashboard' };
    await assertSucceeds(set(log, entry));
    for (const extra of [{ transcript: 'private' }, { syncTimestamp: { message: 'private' } }, { serverTimestamp: 'private' }]) {
      await assertFails(set(log, { ...entry, ...extra }));
    }
  });

  test('self-selected caregiver role grants no access, including to the experimental path', async () => {
    await set(ref(db(alice), 'users/alice/role'), 'caregiver');
    for (const key of ['users', 'userLogs', 'customVocab', 'userSettings', 'boardSupport']) {
      await assertFails(get(ref(db(alice), key)));
      await assertFails(get(ref(db(alice), key + '/bob')));
      await assertFails(set(ref(db(alice), key + '/bob'), null));
    }
    await assertFails(set(ref(db(alice), 'boardSupport/alice/bob'), { inviteId: '0123456789abcdef' }));
  });
});

// Run after the production cases. Rules are only expanded in this final block.
describe('isolated board support experiment', () => {
  let helper;
  const pair = 'boardSupport/alice/bob';
  const inviteId = '0123456789abcdef';
  const proposal = { inviteId, word: 'garden' };
  beforeAll(async () => {
    await env.cleanup();
    env = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      database: {
        rules: require('./demoRules'),
        ...emulatorHost('FIREBASE_DATABASE_EMULATOR_HOST', process.env.FIREBASE_DATABASE_EMULATOR_HOST),
      },
    });
    const person = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'password' } });
    alice = person(UID);
    helper = person('bob');
    guest = env.authenticatedContext('guest1', { firebase: { sign_in_provider: 'anonymous' } });
  });

  test('explicit invitation, confirmation, one bounded suggestion and revocation', async () => {
    const owner = ref(db(alice), pair);
    const other = ref(db(helper), pair);
    await assertFails(set(other, { inviteId }));
    await assertFails(set(owner, { inviteId, confirmedId: inviteId }));
    await assertSucceeds(set(owner, { inviteId }));
    await assertSucceeds(get(other));
    await assertFails(get(ref(db(helper), 'boardSupport/alice')));
    await assertFails(set(ref(db(helper), pair + '/proposal'), proposal));
    await assertFails(set(ref(db(alice), pair + '/confirmedId'), inviteId));
    await assertSucceeds(set(ref(db(helper), pair + '/confirmedId'), inviteId));
    for (const path of ['userLogs', 'userSettings', 'customVocab', 'users']) {
      await assertFails(get(ref(db(helper), path + '/alice')));
      await assertFails(set(ref(db(helper), path + '/alice'), null));
    }
    const slot = ref(db(helper), pair + '/proposal');
    await assertFails(set(slot, { ...proposal, personalLearning: true }));
    await assertFails(set(slot, { ...proposal, word: 'x'.repeat(101) }));
    await assertSucceeds(set(slot, proposal));
    await assertFails(set(slot, { ...proposal, word: 'other' }));
    expect((await get(owner)).val().proposal).toEqual(proposal);
    await assertSucceeds(set(owner, null));
    await assertFails(get(other));
    await assertFails(set(slot, proposal));
    await set(owner, { inviteId: 'fedcba9876543210' });
    await assertFails(set(ref(db(helper), pair + '/confirmedId'), inviteId));
    await assertSucceeds(set(other, null));
    expect((await get(owner)).exists()).toBe(false);
  });

  test('guest and unrelated identities denied, owner deletion removes outstanding access', async () => {
    await assertFails(set(ref(db(guest), 'boardSupport/guest1/bob'), { inviteId }));
    await set(ref(db(alice), 'boardSupport/alice/guest1'), { inviteId });
    await assertFails(get(ref(db(guest), 'boardSupport/alice/guest1')));
    await assertFails(get(ref(db(helper), 'boardSupport/alice/guest1')));
    await set(ref(db(alice), pair), { inviteId });
    await assertSucceeds(set(ref(db(alice), 'boardSupport/alice'), null));
    await assertFails(get(ref(db(helper), pair)));
  });
  test('dashboard proposal reaches only the approved board and survives local reload', async () => {
    const disk = new Map();
    const local = { id: 'familiar', word: 'home', category: 'noun' };
    disk.set('@aac_custom_vocab', JSON.stringify([local]));
    const storage = {
      getItem: async key => disk.get(key) ?? null,
      setItem: async (key, value) => { disk.set(key, value); },
    };
    const config = { db: db(alice), auth: { currentUser: { uid: UID } } };
    jest.doMock('../firebaseConfig', () => config);
    jest.doMock('@react-native-async-storage/async-storage', () => storage);
    jest.doMock('../src/services/tilePhotoStore', () => ({ getTilePhoto: () => null }));
    const { reviewDemoBoard } = require('../src/services/demoBoard');
    const board = require('../src/services/customVocabStore');
    await board.loadCustomVocab();
    const support = reviewDemoBoard();
    await support.invite('bob', inviteId);
    await set(ref(db(helper), pair + '/confirmedId'), inviteId);
    await set(ref(db(helper), pair + '/proposal'), proposal);
    expect((await support.read('bob')).proposal).toEqual(proposal);
    expect(board.getCustomVocab()).toEqual([local]);
    await board.updateCustomVocabItem('familiar', { word: 'flat' });
    const save = storage.setItem;
    storage.setItem = async () => { throw new Error('disk full'); };
    await expect(support.accept('bob', inviteId)).rejects.toThrow('disk full');
    expect(board.getCustomVocab()).toHaveLength(1);
    storage.setItem = save;
    await expect(support.accept('bob', inviteId)).resolves.toEqual({ saved: true, closed: true });
    await assertFails(get(ref(db(helper), pair)));
    config.auth.currentUser = null;
    await board.loadCustomVocab({ reload: true });
    expect(board.getCustomVocab().map(item => [item.id, item.word])).toEqual([
      ['familiar', 'flat'], ['support_' + inviteId, 'garden'],
    ]);
  });
});
