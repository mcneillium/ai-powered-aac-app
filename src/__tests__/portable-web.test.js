import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import PortableBoardScreen from '../screens/PortableBoardScreen.web';
import { applyPortableImport, previewImport } from '../services/portable-board-files';
import { PORTABLE_FORMAT, MAX_FILE_BYTES } from '../services/portable-board-format';

jest.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ settings: {} }) }));
jest.mock('../design/usePaper', () => ({ usePaper: () => ({ c: {}, scale: 1 }) }));
jest.mock('../services/portable-board-files', () => ({
  subscribePortableReset: () => () => {},
  previewImport: jest.fn(),
  applyPortableImport: jest.fn(),
}));

const word = { word: 'Synthetic Cup', category: 'noun', tileId: '12345' };
const file = personalWords => ({ size: 100, text: async () => JSON.stringify({
  format: PORTABLE_FORMAT, version: 1, personalWords,
}) });

let view;
const choose = selected => act(async () => {
  await view.root.findByType('input').props.onChange({ target: { files: [selected] } });
});
const status = () => view.root.findByProps({ role: 'status' }).children.join('');
const button = label => view.root.findAllByType('button').find(node => node.children.join('').startsWith(label));

beforeEach(() => {
  jest.clearAllMocks();
  previewImport.mockResolvedValue({ add: [word], skipped: [{ word: 'Other', reason: 'Duplicate' }] });
  applyPortableImport.mockResolvedValue({ added: ['Synthetic Cup'], skipped: [] });
  act(() => { view = TestRenderer.create(<PortableBoardScreen />); });
});
afterEach(() => act(() => view.unmount()));

test('web import previews and cancels, then appends only confirmed additions', async () => {
  const input = file([word, { ...word, word: 'Other' }]);
  await choose(input);
  expect(applyPortableImport).not.toHaveBeenCalled();
  act(() => button('Cancel').props.onClick());
  expect(button('Confirm')).toBeUndefined();
  await choose(input);
  await act(async () => { await button('Confirm').props.onClick(); });
  expect(applyPortableImport).toHaveBeenCalledTimes(1);
  expect(applyPortableImport.mock.calls[0][0].personalWords).toEqual([word]);
  expect(status()).toContain('Added 1 word. Skipped 1.');
});

test('web rejects a photo file as a whole, discards stale preview and bounds reads', async () => {
  await choose(file([word]));
  await choose(file([word, { ...word, photo: { mime: 'image/png', base64: 'iVBORw0KGgo=' } }]));
  expect(status()).toContain('No words were added');
  expect(button('Confirm')).toBeUndefined();
  const oversized = { size: MAX_FILE_BYTES + 1, text: jest.fn() };
  await choose(oversized);
  expect(oversized.text).not.toHaveBeenCalled();
  expect(applyPortableImport).not.toHaveBeenCalled();
});
