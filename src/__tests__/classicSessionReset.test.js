import React from 'react';
import { Alert, Button, TextInput } from 'react-native';
import Renderer, { act } from 'react-test-renderer';
import Builder from '../screens/EasySentenceBuilderScreen';
import Emotion from '../screens/EmotionScreen';
import { resetBoardSession } from '../services/localData';
import { logOut } from '../services/accountActions';
import { searchPictograms } from '../services/arasaacService';
import { speak } from '../services/speechService';

jest.mock('../../firebaseConfig', () => ({ auth: {}, db: null }));
jest.mock('firebase/auth', () => ({ signOut: jest.fn(async () => {}) }));
jest.mock('firebase/database', () => ({}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../components/DisplayMode', () => 'PartnerDisplay');
jest.mock('../contexts/SettingsContext', () => ({
  useSettings: () => ({ settings: { theme: 'light', boardLayout: 'classic' } }),
}));
jest.mock('../services/arasaacService', () => ({ searchPictograms: jest.fn() }));
jest.mock('../services/speechService', () => ({ speak: jest.fn(), buildSpeechOptions: () => ({}) }));
jest.mock('../services/suggestionEngine', () => ({
  suggestNext: words => words.length ? [{ word: 'fixture-completion' }] : [],
}));
jest.mock('../utils/syncStatus', () => ({ updateLastActivity: jest.fn() }));

let tree;
const label = text => tree.root.find(n => n.props?.accessibilityLabel === text && typeof n.props.onPress === 'function');
const button = title => tree.root.findAllByType(Button).find(n => n.props.title === title);
const type = value => tree.root.findByType(TextInput).props.onChangeText(value);
const rendered = () => JSON.stringify(tree.toJSON());

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await act(async () => { tree = Renderer.create(<><Builder /><Emotion /></>); });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

test.each([['logout', logOut], ['personal data reset', resetBoardSession]])(
  '%s clears mounted drafts, search, suggestions, emotion and partner display', async (_, reset) => {
    await act(async () => type('water'));
    await act(async () => label('Add water').props.onPress());
    await act(async () => type('fixture-query'));
    await act(async () => label('I feel Sad').props.onPress());
    await act(async () => label('Show on screen for conversation partner').props.onPress());
    expect(rendered()).toContain('Remove water from sentence');
    expect(rendered()).toContain('fixture-completion');
    expect(tree.root.findByType('PartnerDisplay').props).toMatchObject({ visible: true, text: 'I feel sad' });

    await act(async () => { await reset(); });
    expect(tree.root.findByType(TextInput).props.value).toBe('');
    expect(rendered()).not.toMatch(/Remove water from sentence|fixture-query|fixture-completion/);
    expect(tree.root.findByType('PartnerDisplay').props).toMatchObject({ visible: false, text: '' });
    await act(async () => button('Speak').props.onPress());
    expect(speak).not.toHaveBeenCalled();
  });

test('a delayed result and an old confirmation cannot restore a private search after reset', async () => {
  let finish;
  searchPictograms.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await act(async () => type('fixture-query'));
  act(() => button('Find pictures online').props.onPress());
  const confirm = Alert.alert.mock.calls.at(-1)[2][1].onPress;
  await act(async () => confirm());
  expect(searchPictograms).toHaveBeenCalledTimes(1);
  act(() => resetBoardSession());
  await act(async () => {
    finish([{ id: 7, keywords: [{ keyword: 'fixture-result' }] }]);
    confirm();
  });
  expect(searchPictograms).toHaveBeenCalledTimes(1);
  expect(rendered()).not.toMatch(/fixture-query|fixture-result/);
});
