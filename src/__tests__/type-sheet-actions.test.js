import React from 'react';
import { act, create } from 'react-test-renderer';
import { TextInput } from 'react-native';
import TypeSheet from '../components/studio/TypeSheet';

jest.mock('../design/components', () => ({
  Sheet: ({ children }) => children,
  ActionButton: 'ActionButton',
  SuggestionChip: 'SuggestionChip',
}));
jest.mock('../design/usePaper', () => ({ usePaper: () => ({ c: {}, r: {}, scale: 1 }) }));
jest.mock('../services/suggestionEngine', () => ({ suggestNext: () => [] }));
jest.mock('../hooks/useOverlayScan', () => ({ useOverlayScan: () => null }));

test.each(['Add', 'Speak', 'Done'])('typed words are spoken only on explicit Speak, using %s', action => {
  const onAdd = jest.fn();
  const onAddAndSpeak = jest.fn();
  const onClose = jest.fn();
  let sheet;
  act(() => {
    sheet = create(<TypeSheet visible messageWords={['please']} {...{ onAdd, onAddAndSpeak, onClose }} />);
  });
  const field = sheet.root.findByType(TextInput);
  const buttons = sheet.root.findAllByType('ActionButton');
  expect(buttons.map(button => button.props.label)).toEqual(['Add', 'Speak']);
  expect(buttons[1].props.a11yLabel).toMatch(/^Speak the whole message/);
  expect(buttons.every(button => button.props.disabled)).toBe(true);
  act(() => field.props.onChangeText('wait for me'));
  expect(onAddAndSpeak).not.toHaveBeenCalled();
  act(() => {
    if (action === 'Done') field.props.onSubmitEditing();
    else buttons.find(button => button.props.label === action).props.onPress();
  });
  const speak = action === 'Speak';
  expect(onAddAndSpeak).toHaveBeenCalledTimes(speak ? 1 : 0);
  expect(onAdd).toHaveBeenCalledTimes(speak ? 0 : 1);
  expect(speak ? onAddAndSpeak : onAdd).toHaveBeenCalledWith(['wait', 'for', 'me']);
  expect(onClose).toHaveBeenCalledTimes(1);
  act(() => sheet.unmount());
});
