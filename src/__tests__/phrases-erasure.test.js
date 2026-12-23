import React from 'react';
import { Image } from 'react-native';
import Renderer, { act } from 'react-test-renderer';
import PhrasesScreen from '../screens/PhrasesScreen';

let mockReset;
let mockCleared = false;
jest.mock('../services/localData', () => ({
  subscribeBoardReset: listener => { mockReset = listener; return () => { mockReset = null; }; },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ settings: { activeContext: 'home' } }) }));
jest.mock('../design/usePaper', () => ({ usePaper: () => ({ c: {}, r: {}, scale: 1, mode: 'adult' }) }));
jest.mock('../services/speechService', () => ({}));
jest.mock('../services/customVocabStore', () => ({
  getCustomButtons: () => mockCleared ? [] : [{ id: 'personal', label: 'story', imageUri: 'file:///story.jpg' }],
}));
jest.mock('../services/symbolStore', () => ({ symbolSourceFor: button => button?.imageUri ? { uri: button.imageUri } : null }));
jest.mock('../services/favouritesStore', () => ({
  loadFavourites: async () => [],
  isFavourite: text => !mockCleared && text === 'Read me a story',
}));

test('a mounted Phrases tab drops personal photos and saved markers after erasure', async () => {
  let root;
  await act(async () => { root = Renderer.create(<PhrasesScreen />); });
  const photos = () => root.root.findAllByType(Image).map(image => image.props.source.uri);
  const labels = () => root.root.findAll(node => !!node.props.accessibilityLabel).map(button => button.props.accessibilityLabel);
  try {
    expect(photos()).toContain('file:///story.jpg');
    expect(labels()).toContain('Remove from favourites: Read me a story');
    mockCleared = true;
    act(() => mockReset());
    expect(photos()).not.toContain('file:///story.jpg');
    expect(labels()).toContain('Save as favourite: Read me a story');
  } finally {
    act(() => root.unmount());
  }
  expect(mockReset).toBeNull();
});
