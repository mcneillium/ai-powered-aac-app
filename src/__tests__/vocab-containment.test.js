import AsyncStorage from '@react-native-async-storage/async-storage';
import { get, set } from 'firebase/database';
import { auth } from '../../firebaseConfig';
import {
  addCustomVocabItem, updateCustomVocabItem, removeCustomVocabItem,
  getCustomVocab, loadCustomVocab, refreshFromFirebase,
} from '../services/customVocabStore';

jest.mock('../../firebaseConfig', () => ({
  auth: { currentUser: null }, db: { app: { options: { projectId: 'synthetic-app' } } },
}));
jest.mock('firebase/database', () => ({ ref: jest.fn(), get: jest.fn(), set: jest.fn() }));
jest.mock('../services/tilePhotoStore', () => ({ getTilePhoto: () => null }));

const key = '@aac_custom_vocab';
beforeEach(async () => {
  auth.currentUser = null;
  await AsyncStorage.clear();
  await loadCustomVocab({ reload: true });
  jest.clearAllMocks();
});

test('guest imports and edits stay on-device across account switches', async () => {
  const first = await addCustomVocabItem('synthetic', 'noun', 'portable-import');
  auth.currentUser = { uid: 'a' };
  await updateCustomVocabItem(first.id, { word: 'another' });
  auth.currentUser = { uid: 'b' };
  await refreshFromFirebase();
  await addCustomVocabItem('second');
  expect(get).not.toHaveBeenCalled();
  expect(set).not.toHaveBeenCalled();
  expect((await loadCustomVocab({ reload: true })).map(row => row.word)).toEqual(['another', 'second']);
});

test('failed storage leaves no ghost additions or destructive edits, then retry works', async () => {
  const first = await addCustomVocabItem('kept');
  const fail = async () => { throw new Error('low storage'); };
  AsyncStorage.setItem.mockImplementationOnce(fail);
  await expect(addCustomVocabItem('new')).rejects.toThrow('storage');
  AsyncStorage.setItem.mockImplementationOnce(fail);
  await expect(updateCustomVocabItem(first.id, { word: 'changed' })).rejects.toThrow('storage');
  AsyncStorage.multiSet.mockImplementationOnce(fail);
  await expect(removeCustomVocabItem(first.id)).rejects.toThrow('storage');
  expect(getCustomVocab().map(item => item.word)).toEqual(['kept']);
  expect(JSON.parse(await AsyncStorage.getItem(key))).toEqual(getCustomVocab());
  await removeCustomVocabItem(first.id);
  expect(await loadCustomVocab({ reload: true })).toEqual([]);
});

test('an unreadable board is never overwritten by edits', async () => {
  await AsyncStorage.setItem(key, '{');
  await loadCustomVocab({ reload: true });
  await expect(addCustomVocabItem('new')).rejects.toThrow('read');
  expect(await AsyncStorage.getItem(key)).toBe('{');
});

test('rapid additions persist in order with distinct IDs even at the same time', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(12345);
  try {
    await Promise.all(['one', 'two'].map(word => addCustomVocabItem(word)));
    const words = await loadCustomVocab({ reload: true });
    expect(words.map(item => item.word)).toEqual(['one', 'two']);
    expect(new Set(words.map(item => item.id)).size).toBe(2);
  } finally { clock.mockRestore(); }
});
