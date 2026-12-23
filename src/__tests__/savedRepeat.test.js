import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import SavedSheet from '../components/studio/SavedSheet';
import * as scan from '../services/switchScanService';

jest.mock('../design/usePaper', () => ({ usePaper: () => ({ c: { focus: '#009' } }) }));
jest.mock('../design/components', () => ({
  Sheet: ({ children }) => children,
  Segmented: () => null,
  EmptyState: () => null,
  ActionButton: () => null,
}));
jest.mock('../components/studio/VisualMessage', () => ({ VisualListRow: () => null }));

afterEach(() => scan.cleanup());

test('Saved offers Repeat to the switch without speaking on open or changing the draft', () => {
  scan.setScanItems([{ id: 'board' }]);
  scan.setScanMode('step');
  scan.startScan();
  const repeat = jest.fn();
  const close = jest.fn();
  const props = { visible: true, favourites: [], history: [], onRepeat: repeat, onClose: close };
  let renderer;
  act(() => { renderer = TestRenderer.create(<SavedSheet {...props} lastSpoken="blue tea" />); });
  expect(repeat).not.toHaveBeenCalled();
  expect(renderer.root.findByProps({ label: 'Repeat last message' }).props.focused).toBe(true);
  act(() => { scan.selectCurrent(); });
  expect(repeat).toHaveBeenCalledTimes(1);
  act(() => renderer.update(<SavedSheet {...props} lastSpoken="blue tea" speaking />));
  expect(renderer.root.findByProps({ label: 'Stop speaking' }).props.focused).toBe(true);
  act(() => renderer.update(<SavedSheet {...props} />));
  expect(renderer.root.findAllByProps({ label: 'Repeat last message' })).toHaveLength(0);
  act(() => { scan.advanceScan(); scan.selectCurrent(); });
  expect(close).toHaveBeenCalledTimes(1);
  expect(repeat).toHaveBeenCalledTimes(1);
  act(() => renderer.unmount());
});
