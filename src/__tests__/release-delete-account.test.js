import { Alert } from 'react-native';
import { deleteUser, signOut } from 'firebase/auth';
import { remove } from 'firebase/database';
import { auth, db } from '../../firebaseConfig';
import { deleteLocalPersonalData } from '../services/localData';
import { confirmDeleteAccount, logOut } from '../services/accountActions';
import { resumeAccountDataSync, isAccountDeletionPaused, trackAccountDataOperation, tryAccountAction, deletionFinished } from '../services/accountDeletionBarrier';

jest.mock('../../firebaseConfig', () => ({ auth: { currentUser: { uid: 'synthetic-delete-user' } }, db: {} }));
jest.mock('firebase/auth', () => ({ deleteUser: jest.fn(), signOut: jest.fn() }));
jest.mock('firebase/database', () => ({ ref: jest.fn((_db, path) => path), remove: jest.fn() }));
jest.mock('../services/localData', () => ({ deleteLocalPersonalData: jest.fn() }));

let alert;
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const startDelete = () => {
  confirmDeleteAccount();
  return alert.mock.calls[0][2].find(button => button.style === 'destructive').onPress();
};
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

beforeEach(() => {
  auth.currentUser = { uid: 'synthetic-delete-user' };
  resumeAccountDataSync();
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  remove.mockResolvedValue(undefined);
  deleteUser.mockResolvedValue(undefined);
  deleteLocalPersonalData.mockResolvedValue(undefined);
});
afterEach(() => alert.mockRestore());

test('removes feedback and every synced root, then local data, then Auth', async () => {
  const order = [];
  remove.mockImplementation(async path => { order.push(path); });
  deleteLocalPersonalData.mockImplementation(async () => { order.push('local'); });
  deleteUser.mockImplementation(async () => { order.push('auth'); });
  await startDelete();
  expect(order).toEqual([
    'users/synthetic-delete-user', 'userSettings/synthetic-delete-user',
    'userLogs/synthetic-delete-user', 'userSync/synthetic-delete-user',
    'customVocab/synthetic-delete-user', 'vocabRequests/synthetic-delete-user',
    'feedback/synthetic-delete-user', 'local', 'auth',
  ]);
  expect(deleteLocalPersonalData).toHaveBeenCalledWith({ includeSettings: true, assertCurrent: expect.any(Function) });
  expect(alert).toHaveBeenLastCalledWith('Account Deleted', expect.any(String));
});

test('a failed remove waits for the other removes, preserves Auth, and supports retry', async () => {
  const slow = deferred();
  remove.mockImplementation(path => path.startsWith('feedback/') ? Promise.reject(new Error('synthetic failure')) : path.startsWith('users/') ? slow.promise : Promise.resolve());
  const deletion = startDelete();
  await flush();
  expect(remove).toHaveBeenCalledTimes(7);
  expect(alert).toHaveBeenCalledTimes(1);
  expect(deleteUser).not.toHaveBeenCalled();
  slow.resolve();
  await deletion;
  expect(deleteLocalPersonalData).not.toHaveBeenCalled();
  expect(deleteUser).not.toHaveBeenCalled();
  expect(isAccountDeletionPaused()).toBe(true);
  expect(alert).toHaveBeenLastCalledWith('Deletion Incomplete', expect.stringContaining('Some data may already'));
  remove.mockResolvedValue(undefined);
  alert.mockClear();
  await startDelete();
  expect(deleteUser).toHaveBeenCalledTimes(1);
});

test('a local deletion failure preserves Auth and does not claim success', async () => {
  deleteLocalPersonalData.mockRejectedValue(new Error('synthetic storage failure'));
  await startDelete();
  expect(deleteUser).not.toHaveBeenCalled();
  expect(alert).toHaveBeenLastCalledWith('Deletion Incomplete', expect.any(String));
});

test('missing cloud database preserves local data and Auth', async () => {
  const configured = db;
  const config = require('../../firebaseConfig');
  config.db = null;
  try {
    await startDelete();
    expect(remove).not.toHaveBeenCalled();
    expect(deleteLocalPersonalData).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  } finally { config.db = configured; }
});

test('drains earlier writes before removing data and ignores duplicate deletion taps', async () => {
  const pending = deferred();
  trackAccountDataOperation(pending.promise);
  const deleting = startDelete();
  const duplicate = alert.mock.calls[0][2].find(button => button.style === 'destructive').onPress();
  await duplicate;
  await flush();
  expect(remove).not.toHaveBeenCalled();
  pending.resolve();
  await deleting;
  expect(remove).toHaveBeenCalledTimes(7);
  expect(deleteUser).toHaveBeenCalledTimes(1);
});

test('recent-login failure keeps re-authentication instructions and a truthful partial outcome', async () => {
  deleteUser.mockRejectedValue(Object.assign(new Error('synthetic expired login'), { code: 'auth/requires-recent-login' }));
  await startDelete();
  expect(deleteUser).toHaveBeenCalledWith(auth.currentUser);
  expect(alert).toHaveBeenLastCalledWith('Re-authentication Required', expect.stringContaining('log out and log back in'));
});

test('demo owner deletion removes outstanding board support before Auth', async () => {
  db.app = { options: { projectId: 'demo-voice-rules' } };
  try {
    await startDelete();
    expect(remove).toHaveBeenCalledWith('boardSupport/synthetic-delete-user');
    expect(deleteUser).toHaveBeenCalledTimes(1);
  } finally {
    delete db.app;
  }
});

test('confirmation is bound to the account shown before the prompt', async () => {
  confirmDeleteAccount();
  auth.currentUser = { uid: 'another-user' };
  await alert.mock.calls[0][2].find(button => button.style === 'destructive').onPress();
  expect(remove).not.toHaveBeenCalled();
  expect(deleteLocalPersonalData).not.toHaveBeenCalled();
  expect(deleteUser).not.toHaveBeenCalled();
  expect(alert).toHaveBeenLastCalledWith('Account changed', expect.any(String));
});

test('an account change while draining earlier writes prevents any removal', async () => {
  const slow = deferred();
  trackAccountDataOperation(slow.promise);
  const deletion = startDelete();
  await flush();
  auth.currentUser = { uid: 'another-user' };
  slow.resolve();
  await deletion;
  expect(remove).not.toHaveBeenCalled();
  expect(deleteLocalPersonalData).not.toHaveBeenCalled();
  expect(deleteUser).not.toHaveBeenCalled();
});

test('pending remote removal blocks login and logout and an external UID change protects local data', async () => {
  const slow = deferred();
  remove.mockReturnValueOnce(slow.promise);
  const deletion = startDelete();
  await flush();
  expect(remove).toHaveBeenCalledTimes(7);
  await logOut();
  expect(signOut).not.toHaveBeenCalled();
  expect(tryAccountAction()).toBeNull();
  const finished = deletionFinished();
  auth.currentUser = { uid: 'another-user' };
  resumeAccountDataSync();
  expect(isAccountDeletionPaused()).toBe(true);
  slow.resolve();
  await deletion;
  await finished;
  expect(isAccountDeletionPaused()).toBe(false);
  expect(deleteLocalPersonalData).not.toHaveBeenCalled();
  expect(deleteUser).not.toHaveBeenCalled();
  expect(alert).toHaveBeenLastCalledWith('Account changed', expect.any(String));
  const release = tryAccountAction();
  expect(release).toEqual(expect.any(Function));
  release();
});

test('identity is rechecked during and after local clearing before deleting Auth', async () => {
  deleteLocalPersonalData.mockImplementationOnce(async ({ assertCurrent }) => {
    assertCurrent();
    auth.currentUser = { uid: 'another-user' };
    expect(assertCurrent).toThrow('Account changed');
  });
  await startDelete();
  expect(deleteLocalPersonalData).toHaveBeenCalledTimes(1);
  expect(deleteUser).not.toHaveBeenCalled();
  expect(alert).toHaveBeenLastCalledWith('Account changed', expect.any(String));
});

test('a login already in progress prevents deletion and logout', async () => {
  const release = tryAccountAction();
  try {
    confirmDeleteAccount();
    await logOut();
    expect(alert).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  } finally { release(); }
});
