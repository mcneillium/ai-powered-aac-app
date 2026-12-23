import { get, runTransaction } from 'firebase/database';
import { createBoardSupport } from '../services/boardSupport';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('firebase/database', () => ({ ref: (_, path) => path, get: jest.fn(), runTransaction: jest.fn() }));
const inviteId = '0123456789abcdef';
const pair = { inviteId, confirmedId: inviteId, proposal: { inviteId, word: 'garden' } };
const db = { app: { options: { projectId: 'demo-voice-rules' } } };
let auth;
let owner;
beforeEach(() => {
  jest.clearAllMocks();
  auth = { currentUser: { uid: 'alice' } };
  owner = createBoardSupport(db, auth);
  get.mockResolvedValue({ val: () => pair });
  runTransaction.mockImplementation(async (_, change) => ({ committed: change(pair) === null }));
});

test('reject real projects, guest, self and multi-path input', () => {
  expect(() => createBoardSupport({}, auth)).toThrow();
  expect(() => createBoardSupport(db, { currentUser: { uid: 'a', isAnonymous: true } })).toThrow();
  expect(() => owner.read('alice')).toThrow();
  expect(() => owner.read('bob/other')).toThrow();
});

test('account switch during preview and stale invitations never apply a word', async () => {
  const save = jest.fn();
  await expect(owner.accept('bob', 'fedcba9876543210', save)).rejects.toThrow();
  const pending = owner.accept('bob', inviteId, save);
  auth.currentUser = { uid: 'other' };
  await expect(pending).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
});

test('append alongside concurrent personal edit, retry after interrupted acknowledgement, reload offline', async () => {
  const key = 'demo/alice';
  const local = { id: 'home', word: 'home' };
  await AsyncStorage.setItem(key, JSON.stringify([local]));
  const load = async () => JSON.parse(await AsyncStorage.getItem(key));
  const save = async (word, id) => {
    const latest = await load();
    const prior = latest.find(item => item.id === id);
    if (prior) return prior.word === word;
    await AsyncStorage.setItem(key, JSON.stringify([...latest, { id, word }]));
    return true;
  };
  await owner.read('bob');
  local.word = 'flat';
  await AsyncStorage.setItem(key, JSON.stringify([local]));
  runTransaction.mockRejectedValueOnce(new Error('offline'));
  await expect(owner.accept('bob', inviteId, save)).rejects.toThrow('offline');
  await expect(owner.accept('bob', inviteId, save)).resolves.toEqual({ saved: true, closed: true });
  expect(await load()).toEqual([local, { id: 'support_' + inviteId, word: 'garden' }]);
});

test('save conflict leaves proposal pending and changed invitation survives late acknowledgement', async () => {
  await expect(owner.accept('bob', inviteId, async () => false)).rejects.toThrow();
  expect(runTransaction).not.toHaveBeenCalled();
  runTransaction.mockImplementationOnce(async (_, change) => ({ committed: change({ ...pair, inviteId: 'new' }) === null }));
  await expect(owner.accept('bob', inviteId, async () => true)).resolves.toEqual({ saved: true, closed: false });
});
