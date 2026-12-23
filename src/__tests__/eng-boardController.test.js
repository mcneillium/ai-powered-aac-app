// Board behaviour that is easy to break: Undo after Clear, and the board
// showing data the user has just deleted. Content is artificial.
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../../firebaseConfig', () => ({ db: null, auth: null, isFirebaseAvailable: () => false }));
jest.mock('firebase/database', () => ({ ref: jest.fn(), set: jest.fn(), get: jest.fn(), onValue: jest.fn() }));

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => mockFocused,
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../components/QuickRepairOverlay', () => ({ setQuickPhrasesButtonHidden: () => {} }));
jest.mock('../services/vertexAISuggestions', () => ({ getAACPhraseSuggestions: jest.fn(async () => []) }));
jest.mock('../services/speechService', () => ({
  speak: jest.fn(async () => {}),
  stop: jest.fn(async () => {}),
  buildSpeechOptions: () => ({}),
  subscribeSpeechStatus: () => () => {},
}));
jest.mock('../contexts/SettingsContext', () => {
  const settings = { theme: 'light', gridSize: 3, speakWordsOnTap: false, predictionEnabled: false, boardLayout: 'studio' };
  const updateSettings = () => {};
  return { useSettings: () => ({ settings, updateSettings }) };
});

const { useBoardController } = require('../screens/useBoardController');
const { deleteLocalPersonalData } = require('../services/localData');
const history = require('../services/sentenceHistoryStore');
const favourites = require('../services/favouritesStore');

async function mount() {
  let ctl;
  const Probe = () => { ctl = useBoardController(); return null; };
  let r;
  await act(async () => { r = TestRenderer.create(<Probe />); });
  return { get: () => ctl, update: async () => { await act(async () => { r.update(<Probe />); }); }, r };
}

beforeEach(async () => {
  mockFocused = true;
  await AsyncStorage.clear();
  await history.loadSentenceHistory({ reload: true });
  await favourites.loadFavourites({ reload: true });
});

test('a second Clear on an empty message keeps Undo (accidental double tap)', async () => {
  const b = await mount();
  await act(async () => { b.get().addWords(['zorb', 'likes', 'tea']); });
  await act(async () => { b.get().clearSentence(); });
  expect(b.get().undoWords).toEqual(['zorb', 'likes', 'tea']);
  await act(async () => { b.get().clearSentence(); }); // double tap
  await act(async () => { b.get().undo(); });
  expect(b.get().sentenceWords).toEqual(['zorb', 'likes', 'tea']);
  act(() => b.r.unmount());
});

test('Clear stops speech, even when the message is already empty', async () => {
  const speech = require('../services/speechService');
  const b = await mount();
  speech.stop.mockClear();
  await act(async () => { b.get().clearSentence(); });
  expect(speech.stop).toHaveBeenCalledTimes(1);
  await act(async () => { b.get().addWords(['plim']); });
  await act(async () => { b.get().clearSentence(); });
  expect(speech.stop).toHaveBeenCalledTimes(2);
  act(() => b.r.unmount());
});

test('Undo after Clear restores the message, and a new word ends Undo', async () => {
  const b = await mount();
  await act(async () => { b.get().addWords(['blip', 'go']); });
  await act(async () => { b.get().clearSentence(); });
  await act(async () => { b.get().undo(); });
  expect(b.get().sentenceWords).toEqual(['blip', 'go']);
  await act(async () => { b.get().clearSentence(); });
  await act(async () => { b.get().addWords(['new']); });
  expect(b.get().undoWords).toBeNull();
  act(() => b.r.unmount());
});

test('after "Delete my data" the board no longer lists deleted messages or favourites', async () => {
  const b = await mount();
  await act(async () => { b.get().addWords(['quix', 'blue']); });
  await act(async () => { await b.get().speakSentence(); });
  await act(async () => { await b.get().handleToggleFavourite(); });
  expect(b.get().history.map((h) => h.text)).toEqual(['quix blue']);
  expect(b.get().favourites.map((f) => f.phrase)).toEqual(['quix blue']);

  // The user leaves the board (tabs stay mounted), deletes, and comes back.
  mockFocused = false;
  await b.update();
  await act(async () => { await deleteLocalPersonalData(); });
  mockFocused = true;
  await b.update();

  expect(b.get().history).toEqual([]);
  expect(b.get().favourites).toEqual([]);
  act(() => b.r.unmount());
});

test('switch Speak then Stop cancels without replay before the next render', async () => {
  const speech = require('../services/speechService');
  const scan = require('../services/switchScanService');
  const b = await mount();
  await act(async () => { b.get().addWords(['please', 'wait']); });
  speech.speak.mockClear();
  speech.stop.mockClear();
  await act(async () => { b.get().toggleScan(); });
  for (let i = 0; i < scan.getScanState().itemCount && !b.get().isScanFocused('action', 'speak'); i++) {
    await act(async () => { scan.advanceScan(); });
  }
  expect(b.get().isScanFocused('action', 'speak')).toBe(true);
  await act(async () => { scan.selectCurrent(); scan.selectCurrent(); });
  expect(speech.speak).toHaveBeenCalledTimes(1);
  expect(speech.stop).toHaveBeenCalledTimes(1);
  expect(b.get().speaking).toBe(false);
  act(() => b.r.unmount());
});

test('a local wipe clears a mounted board, including Undo, Repeat and the saved draft', async () => {
  const speech = require('../services/speechService');
  const { DRAFT_KEY } = require('../services/sentenceDraft');
  const b = await mount();
  await act(async () => { b.get().addWords(['zorb', 'blue']); });
  await act(async () => { await b.get().speakSentence(); });
  await act(async () => { b.get().removeLastWord(); b.get().navigateToPage('food'); });
  expect(b.get().lastSpoken).toBe('zorb blue');
  expect(b.get().undoWords).toEqual(['zorb', 'blue']);
  expect(await AsyncStorage.getItem(DRAFT_KEY)).toBeTruthy();
  mockFocused = false;
  await b.update();
  speech.stop.mockClear();
  await act(async () => { await deleteLocalPersonalData(); });
  expect(speech.stop).toHaveBeenCalled();
  mockFocused = true;
  await b.update();
  await act(async () => { b.get().undo(); });
  expect(b.get().sentenceWords).toEqual([]);
  expect(b.get().lastSpoken).toBe('');
  expect(b.get().speaking).toBe(false);
  expect(b.get().currentPageId).toBe('home');
  expect(await AsyncStorage.getItem(DRAFT_KEY)).toBeNull();
  act(() => b.r.unmount());
});

test.each(['say','repeatFromHistory','speakFavourite'])('%s exposes Stop instead of replaying the draft', async action => {
  const speech = require('../services/speechService');
  const b = await mount();
  await act(async () => { b.get().addWords(['draft']); });
  speech.speak.mockClear();
  speech.stop.mockClear();
  await act(async () => { b.get()[action]('blue tea'); });
  expect(b.get().speaking).toBe(true);
  await act(async () => { b.get().speakOrStop(); });
  expect(speech.stop).toHaveBeenCalledTimes(1);
  expect(speech.speak).toHaveBeenCalledTimes(1);
  act(() => b.r.unmount());
});

test('Repeat preserves the draft, Undo and history, a rapid second activation stops', async () => {
  const speech = require('../services/speechService');
  const b = await mount();
  await act(async () => { b.get().addWords(['blue', 'tea']); });
  await act(async () => { await b.get().speakSentence(); });
  await act(async () => { b.get().speakOrStop(); });
  await act(async () => { b.get().replaceSentence(['next']); });
  const undo = b.get().undoWords;
  const entries = b.get().history;
  speech.speak.mockClear();
  speech.stop.mockClear();
  await act(async () => { b.get().repeatLast(); b.get().repeatLast(); });
  expect(speech.speak).toHaveBeenCalledTimes(1);
  expect(speech.speak.mock.calls[0][0]).toBe('blue tea');
  expect(speech.stop).toHaveBeenCalledTimes(1);
  expect(b.get().sentenceWords).toEqual(['next']);
  expect(b.get().undoWords).toEqual(undo);
  expect(b.get().history).toEqual(entries);
  act(() => b.r.unmount());
});

test('step scanning stays in a sheet during context changes and honours Stop on close', async () => {
  const scan = require('../services/switchScanService');
  const { useOverlayScan } = require('../hooks/useOverlayScan');
  const { settings } = require('../contexts/SettingsContext').useSettings();
  const close = jest.fn();
  let board, focus, renderer;
  function Overlay({ active }) {
    focus = useOverlayScan(active, [
      { id: 'context', onSelect: () => {} },
      { id: 'phrase-' + settings.activeContext, onSelect: () => {} },
      { id: 'close', onSelect: close },
    ]);
    return null;
  }
  function Root({ active }) {
    board = useBoardController();
    return <Overlay active={active} />;
  }
  try {
    settings.scanMode = 'step';
    settings.activeContext = 'home';
    await act(async () => { renderer = TestRenderer.create(<Root active={false} />); });
    await act(async () => board.toggleScan());
    await act(async () => renderer.update(<Root active />));
    expect(focus).toBe('context');
    settings.activeContext = 'school';
    await act(async () => renderer.update(<Root active />));
    expect(scan.getScanState().itemCount).toBe(3);
    await act(async () => scan.advanceScan());
    expect(focus).toBe('phrase-school');
    await act(async () => { scan.advanceScan(); scan.selectCurrent(); });
    expect(close).toHaveBeenCalledTimes(1);
    await act(async () => renderer.update(<Root active={false} />));
    expect(scan.getScanState().isRunning).toBe(true);
    expect(scan.saveScanContext().items).toBe(board.scanItemList.current);
    await act(async () => renderer.update(<Root active />));
    await act(async () => { board.toggleScan(); renderer.update(<Root active={false} />); });
    expect(board.scanActive).toBe(false);
    expect(scan.getScanState().isRunning).toBe(false);
    await act(async () => board.toggleScan());
    mockFocused = false;
    await act(async () => renderer.update(<Root active={false} />));
    expect(scan.getScanState().isRunning).toBe(false);
    expect(board.scanActive).toBe(false);
  } finally {
    delete settings.scanMode;
    delete settings.activeContext;
    act(() => renderer.unmount());
  }
});

test('legacy online opt-in cannot forward a draft and local suggestions still work', async () => {
  const { settings } = require('../contexts/SettingsContext').useSettings();
  const { getAACPhraseSuggestions } = require('../services/vertexAISuggestions');
  settings.predictionEnabled = true;
  settings.cloudSuggestionsEnabled = true;
  const board = await mount();
  try {
    await act(async () => { board.get().addWords(['I', 'want']); });
    expect(board.get().suggestions.length).toBeGreaterThan(0);
    expect(getAACPhraseSuggestions).not.toHaveBeenCalled();
  } finally {
    act(() => board.r.unmount());
    settings.predictionEnabled = false;
    delete settings.cloudSuggestionsEnabled;
  }
});
