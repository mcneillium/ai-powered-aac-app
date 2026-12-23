import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import PortableBoardScreen from '../screens/PortableBoardScreen';

const mockUpdate = jest.fn();
const mockSettings = { gridSize: 3 };
jest.mock('../contexts/SettingsContext', () => ({
  useSettings: () => ({ settings: mockSettings, updateSettings: mockUpdate }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../design/usePaper', () => ({ usePaper: () => ({ c: {} }) }));
jest.mock('../design/components', () => ({
  Card: 'Card', ActionButton: 'ActionButton', SwitchRow: 'SwitchRow',
}));
jest.mock('../services/portable-board-files', () => ({
  subscribePortableReset: () => () => {},
  importWhileSignedIn: () => false,
  pickPortableBoard: async () => ({ columns: 4 }),
  previewImport: async () => ({ add: [{ word: 'Test' }], skipped: [] }),
  applyPortableImport: async () => ({ added: ['Test'], skipped: [], failedPhotos: [] }),
}));

test('columns stay unchanged by default, then require explicit confirmation and support undo', async () => {
  let view;
  mockUpdate.mockImplementation(async updates => Object.assign(mockSettings, updates));
  await act(async () => { view = TestRenderer.create(<PortableBoardScreen />); });
  const action = label => view.root.find(node => node.props.label?.startsWith(label)).props;
  const press = label => act(async () => { await action(label).onPress(); });
  await press('Choose Voice');
  expect(action('Change from').value).toBe(false);
  await press('Confirm');
  expect(mockUpdate).not.toHaveBeenCalled();
  await press('Choose Voice');
  act(() => action('Change from').onValueChange(true));
  expect(mockUpdate).not.toHaveBeenCalled();
  await press('Confirm');
  expect(mockUpdate).toHaveBeenCalledWith({ gridSize: 4 });
  await press('Undo layout');
  expect(mockUpdate).toHaveBeenLastCalledWith({ gridSize: 3 });
  act(() => view.unmount());
});
