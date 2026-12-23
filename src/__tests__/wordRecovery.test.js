import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import RecoverWordsScreen from '../screens/RecoverWordsScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { set, get } from 'firebase/database';
import { auth, db } from '../../firebaseConfig';
import { previewAccountWords, confirmAccountWords, withoutRecovery } from '../services/wordRecovery';
import { beginAccountDeletion, resumeAccountDataSync } from '../services/accountDeletionBarrier';
import { addCustomVocabItem, getCustomVocab, loadCustomVocab } from '../services/customVocabStore';

jest.mock('../../firebaseConfig', () => ({ auth: {}, db: { app: { options: {} } } }));
jest.mock('firebase/database', () => ({ ref: (_db, path) => path, get: jest.fn(), set: jest.fn() }));
jest.mock('../services/tilePhotoStore', () => ({ getTilePhoto: () => null }));

const owner = { uid: 'self', isAnonymous: false };
const preview = () => previewAccountWords(owner);
const snapshot = data => ({ val: () => data });
const row = (id, word = 'Synthetic ' + id) => ({ id, word, category: 'noun' });
const key = '@aac_custom_vocab';

beforeEach(async () => {
  resumeAccountDataSync();
  auth.currentUser = owner;
  db.app.options.projectId = 'synthetic-project';
  await AsyncStorage.clear();
  await loadCustomVocab({ reload: true });
  get.mockReset().mockResolvedValue(snapshot({ items: [row('21')] }));
  set.mockClear();
});

afterEach(() => { expect(set).not.toHaveBeenCalled(); });

test.each([null, { uid: 'anonymous', isAnonymous: true }, { uid: 'bad/path', isAnonymous: false }])(
  'rejects invalid identity without reading cloud data', async user => {
    auth.currentUser = user;
    await expect(previewAccountWords(user)).rejects.toThrow();
    expect(get).not.toHaveBeenCalled();
  });

test('no read on load, no read under a different identity or demo project', async () => {
  await loadCustomVocab({ reload: true });
  await expect(previewAccountWords({ uid: 'other', isAnonymous: false })).rejects.toThrow();
  db.app.options.projectId = 'demo-voice-rules';
  await expect(preview()).rejects.toThrow();
  expect(get).not.toHaveBeenCalled();
});

test('preserves local order, removed IDs, reserved photos and existing labels. Only selected text is copied once', async () => {
  await AsyncStorage.setItem(key, JSON.stringify([row('1'), row('2')]));
  await AsyncStorage.setItem('@aac_custom_vocab_deleted', JSON.stringify({ 3: 20 }));
  await AsyncStorage.setItem('@voice_tile_photos_v1', JSON.stringify({ 4: 'old.jpg' }));
  get.mockResolvedValue(snapshot({ items: [
    row('1','old text'), row('3'), row('4'), row('5','synthetic 2'), row('6'),
    { ...row('7'), source: 'file:///x', imageUri: 'https://example.invalid', photo: { uri: 'file:///x' } }, row('8'),
  ], deletedIds: { 6: 10 } }));
  const plan = await preview();
  expect(get).toHaveBeenCalledWith('customVocab/self');
  expect(getCustomVocab()).toEqual([row('1'),row('2')]);
  expect(plan.words).toEqual([{ tileId: '7', word: 'Synthetic 7', category: 'noun' }, { tileId: '8', word: 'Synthetic 8', category: 'noun' }]);
  expect(await confirmAccountWords(plan, ['7'])).toBe(1);
  await expect(confirmAccountWords(plan, ['7'])).rejects.toThrow();
  await loadCustomVocab({ reload: true });
  expect(getCustomVocab()).toEqual([row('1'),row('2'),{ ...row('7'), source: 'recovered', createdAt: expect.any(Number), updatedAt: expect.any(Number) }]);
  expect(get.mock.calls).toEqual([['customVocab/self'],['customVocab/self']]);
});

test('rejects a modified selection and stale server deletion', async () => {
  await expect(confirmAccountWords(await preview(), ['99'])).rejects.toThrow();
  const plan = await preview();
  get.mockResolvedValue(snapshot({deletedIds:{21:100}}));
  await expect(confirmAccountWords(plan, ['21'])).rejects.toThrow();
  expect(getCustomVocab()).toEqual([]);
});

test.each([[{ items: 'wrong' }], [{ deletedIds: 'unknown' }], [Array.from({length:251}, (_,i) => row(String(i)))]])(
  'rejects bad data without importing', async rows => {
    get.mockResolvedValue(snapshot(rows));
    await expect(preview()).rejects.toThrow();
    expect(await AsyncStorage.getItem(key)).toBeNull();
  });

test('old list format works and a local edit between preview and confirmation wins', async () => {
  get.mockResolvedValue(snapshot([row('21')]));
  const plan = await preview();
  await addCustomVocabItem('replacement', 'noun', 'manual', '21');
  await expect(confirmAccountWords(plan,['21'])).rejects.toThrow();
  expect(getCustomVocab()[0].word).toBe('replacement');
});

test('cannot import after a user switch, account deletion, or local reset', async () => {
  const plan = await preview();
  auth.currentUser = { uid: 'other', isAnonymous: false };
  await expect(confirmAccountWords(plan, ['21'])).rejects.toThrow();
  auth.currentUser = owner;
  const next = await preview();
  await withoutRecovery(async () => {});
  await expect(confirmAccountWords(next, ['21'])).rejects.toThrow();
  const last = await preview();
  await beginAccountDeletion();
  resumeAccountDataSync();
  await expect(confirmAccountWords(last, ['21'])).rejects.toThrow();
  expect(await AsyncStorage.getItem(key)).toBeNull();
});

test('unreadable local data and failed writes leave words untouched', async () => {
  const plan = await preview();
  AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
  await expect(confirmAccountWords(plan, ['21'])).rejects.toThrow();
  expect(getCustomVocab()).toEqual([]);
  await AsyncStorage.setItem(key, 'invalid');
  await expect(preview()).rejects.toThrow();
  expect(await AsyncStorage.getItem(key)).toBe('invalid');
});

test('switching accounts during the preview read invalidates the result', async () => {
  let done;
  get.mockReturnValueOnce(new Promise(resolve => { done = resolve; }));
  const pending = preview();
  auth.currentUser = { uid: 'second-owner', isAnonymous: false };
  done(snapshot([row('21')]));
  await expect(pending).rejects.toThrow();
  expect(getCustomVocab()).toEqual([]);
});

test('a session change during the local write rolls back the append', async () => {
  await addCustomVocabItem('kept example', 'noun', 'manual', '1');
  const before = await AsyncStorage.getItem(key);
  const plan = await preview();
  const write = AsyncStorage.setItem.getMockImplementation();
  AsyncStorage.setItem.mockImplementationOnce(async (...args) => {
    await write(...args);
    auth.currentUser = null;
  });
  await expect(confirmAccountWords(plan, ['21'])).rejects.toThrow();
  expect(await AsyncStorage.getItem(key)).toBe(before);
  expect(getCustomVocab().map(item => item.id)).toEqual(['1']);
});

test('isolated unsupported words and tombstones do not hide valid choices', async () => {
  get.mockResolvedValue(snapshot({
    items: [row('1'), null, row('../bad'), row('3', ''), row('4'), row('5'), row('6', 'Synthetic 5')],
    deletedIds: { 4: 123 },
  }));
  const plan = await preview();
  expect(plan.words.map(w => w.tileId)).toEqual(['1', '5']);
  expect(plan.skipped).toBe(5);
  expect(await confirmAccountWords(plan, ['5'])).toBe(1);
  expect(getCustomVocab().map(w => w.id)).toEqual(['5']);
});

test('an entirely unsupported list shows a count without importing anything', async () => {
  get.mockResolvedValue(snapshot([row('../bad'), row('1', '')]));
  expect(await preview()).toMatchObject({ words: [], skipped: 2 });
  expect(await AsyncStorage.getItem(key)).toBeNull();
});

async function nearlyFull() {
  const existing = Array.from({ length: 249 }, (_, i) => row(String(1000 + i)));
  await AsyncStorage.setItem(key, JSON.stringify(existing));
  get.mockResolvedValue(snapshot([row('21'), row('22')]));
  return preview();
}

test('249 saved words allow either choice, never both, and keep exports readable', async () => {
  const { PORTABLE_FORMAT, parsePortableBoard } = require('../services/portable-board-format');
  const plan = await nearlyFull();
  expect(plan.words.map(w => w.tileId)).toEqual(['21', '22']);
  expect(plan.capacity).toBe(1);
  await expect(confirmAccountWords(plan, ['21', '22'])).rejects.toThrow();
  expect(getCustomVocab()).toHaveLength(249);
  expect(await confirmAccountWords(await preview(), ['22'])).toBe(1);
  const personalWords = getCustomVocab().map(({ id, word, category }) => ({ tileId: id, word, category }));
  const board = parsePortableBoard(JSON.stringify({ format: PORTABLE_FORMAT, version: 1, personalWords }));
  expect(board.personalWords).toHaveLength(250);
  expect(board.personalWords[249].tileId).toBe('22');
  const full = await preview();
  expect(full.capacity).toBe(0);
  await expect(confirmAccountWords(full, ['21'])).rejects.toThrow();
});

test('serialized save rejects a formerly valid choice after another edit uses the last space', async () => {
  const plan = await nearlyFull();
  await addCustomVocabItem('Local addition', 'noun', 'manual', '42');
  const before = await AsyncStorage.getItem(key);
  await expect(confirmAccountWords(plan, ['21'])).rejects.toThrow('Board changed');
  expect(await AsyncStorage.getItem(key)).toBe(before);
  expect(getCustomVocab()).toHaveLength(250);
});

jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: require('../../firebaseConfig').auth.currentUser }) }));
jest.mock('../design/usePaper', () => ({ usePaper: () => ({ c: {} }) }));
jest.mock('../design/components', () => ({
  ActionButton: 'FixtureButton', Card: 'FixtureCard', Notice: 'FixtureNotice',
}));

test('last-space selection disables only other choices and reports skipped count', async () => {
  await nearlyFull();
  get.mockResolvedValue(snapshot([row('21'), row('22'), row('../bad')]));
  let tree;
  await act(async () => { tree = TestRenderer.create(<RecoverWordsScreen />); });
  try {
    await act(async () => tree.root.findByProps({ label: 'Preview earlier words' }).props.onPress());
    const options = () => ['21', '22'].map(id => tree.root.find(node =>
      node.props.accessibilityLabel === 'Synthetic ' + id && typeof node.props.onPress === 'function'));
    expect(JSON.stringify(tree.toJSON())).toContain('1 word was skipped');
    expect(options()).toHaveLength(2);
    await act(async () => options()[1].props.onPress());
    expect(options()[0].props.disabled).toBe(true);
    expect(options()[1].props.disabled).toBe(false);
    await act(async () => options()[1].props.onPress());
    expect(options()[0].props.disabled).toBe(false);
    await act(async () => options()[0].props.onPress());
    await act(async () => tree.root.findByProps({ label: 'Review selection (1)' }).props.onPress());
    await act(async () => tree.root.findByProps({ label: 'Add to this device' }).props.onPress());
    expect(getCustomVocab()[249].id).toBe('21');
  } finally {
    act(() => tree.unmount());
  }
});
