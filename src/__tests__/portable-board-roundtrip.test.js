import AsyncStorage from '@react-native-async-storage/async-storage';
import { addCustomVocabItem, updateCustomVocabItem, getCustomVocab, loadCustomVocab, removeCustomVocabItem } from '../services/customVocabStore';
import { getTilePhoto, loadTilePhotos, saveTilePhoto } from '../services/tilePhotoStore';
import { applyPortableImport, createPortableBoard, previewImport } from '../services/portable-board-files';
import { parsePortableBoard, PORTABLE_FORMAT } from '../services/portable-board-format';

const mockFiles = new Map();
jest.mock('../../firebaseConfig', () => ({ auth: null, db: null }));
jest.mock('firebase/database', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-print', () => ({}));
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  documentDirectory: 'file:///docs/',
  EncodingType: { Base64: 'base64' },
  makeDirectoryAsync: async () => {},
  writeAsStringAsync: async (uri, data) => mockFiles.set(uri, data),
  getInfoAsync: async uri => ({ exists: mockFiles.has(uri), size: mockFiles.get(uri)?.length, isDirectory: false }),
  copyAsync: async ({ from, to }) => mockFiles.set(to, mockFiles.get(from)),
  readAsStringAsync: async uri => mockFiles.get(uri),
  deleteAsync: async uri => mockFiles.delete(uri),
}));

const freshDevice = async () => {
  mockFiles.clear();
  await AsyncStorage.clear();
  await loadCustomVocab({ reload: true });
  await loadTilePhotos();
};
beforeEach(freshDevice);

test('personal IDs, order, case, categories and photo bytes survive a fresh-device transfer and reload', async () => {
  const first = await addCustomVocabItem('Aunt Rae');
  const second = await addCustomVocabItem('My Bus', 'important');
  await updateCustomVocabItem(second.id, { word: 'Bus 42A' });
  expect(await addCustomVocabItem('AUNT RAE')).toBeNull();
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  mockFiles.set('file:///source.png', png);
  await saveTilePhoto(first.id, 'file:///source.png');
  const { board, omittedPhotos } = await createPortableBoard({ includePhotos: true, columns: 4 });
  expect(omittedPhotos).toEqual([]);
  const parsed = parsePortableBoard(JSON.stringify(board));
  expect(parsed.columns).toBe(4);
  await freshDevice();
  const result = await applyPortableImport(parsed);
  expect(result).toEqual({ added: ['Aunt Rae', 'Bus 42A'], skipped: [], failedPhotos: [] });
  await loadCustomVocab({ reload: true });
  await loadTilePhotos();
  expect(getCustomVocab().map(({ id, word, category }) => [id, word, category])).toEqual([
    [first.id, 'Aunt Rae', 'noun'], [second.id, 'Bus 42A', 'important'],
  ]);
  expect(mockFiles.get(getTilePhoto(first.id))).toEqual(png);
  expect(getTilePhoto(second.id)).toBeNull();
  expect((await applyPortableImport(parsed)).added).toEqual([]);
});

test('existing, deleted and repeated IDs are previewed and never overwritten', async () => {
  const kept = await addCustomVocabItem('My Label');
  const removed = await addCustomVocabItem('Removed Label');
  await removeCustomVocabItem(removed.id);
  const board = { format: PORTABLE_FORMAT, version: 1, personalWords:
    [kept.id, removed.id, '99', '99'].map((tileId, i) => ({ tileId, word: 'Test Label ' + i, category: 'noun' })) };
  expect((await previewImport(board)).skipped).toHaveLength(3);
  expect((await applyPortableImport(board)).added).toEqual(['Test Label 2']);
  expect(getCustomVocab().map(item => item.id)).toEqual([kept.id, '99']);
});

test('invalid identifiers fail before any mutation, invalid layouts never reach settings', async () => {
  const board = { format: PORTABLE_FORMAT, version: 1, columns: 999,
    personalWords: [{ word: 'Test Label', category: 'noun' }] };
  expect(parsePortableBoard(JSON.stringify(board)).columns).toBeUndefined();
  for (const tileId of ['../x', 'constructor', '__proto__', 3, '', null, '1/2']) {
    await expect(applyPortableImport({ ...board, personalWords: [
      ...board.personalWords, { word: 'Invalid', category: 'noun', tileId },
    ] })).rejects.toThrow('identifier');
  }
  expect(getCustomVocab()).toEqual([]);
});
