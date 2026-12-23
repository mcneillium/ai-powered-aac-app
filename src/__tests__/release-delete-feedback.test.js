import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TextInput, Text } from 'react-native';
import { push } from 'firebase/database';
import { auth } from '../../firebaseConfig';
import FeedbackScreen from '../screens/FeedbackScreen';
import { beginAccountDeletion, resumeAccountDataSync } from '../services/accountDeletionBarrier';

jest.mock('../../firebaseConfig', () => ({ auth: { currentUser: { uid: 'synthetic-feedback-user', isAnonymous: false } }, db: {} }));
jest.mock('firebase/database', () => ({ ref: jest.fn((_db, path) => path), push: jest.fn(async () => {}) }));
jest.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ settings: { theme: 'light', boardLayout: 'studio' }, loading: false }) }));
let mockOnline = true;
jest.mock('../contexts/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: require('../../firebaseConfig').auth.currentUser }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

let root;
const first = auth.currentUser;
beforeEach(async () => { auth.currentUser = first; mockOnline = true; resumeAccountDataSync(); await AsyncStorage.clear(); jest.clearAllMocks(); });
afterEach(async () => { if (root) await act(async () => root.unmount()); root = null; });

const input = () => root.root.findAllByType(TextInput).find(node => node.props.accessibilityLabel === 'Your feedback');
const submit = () => root.root.findAll(node => node.props.accessibilityLabel === 'Submit feedback' && typeof node.props.onPress === 'function')[0].props.onPress;
async function renderDraft() {
  await act(async () => { root = Renderer.create(<FeedbackScreen />); });
  await act(async () => input().props.onChangeText('synthetic feedback'));
}

test('unowned drafts cannot follow an account switch, stale presses cannot send', async () => {
  await AsyncStorage.setItem('@aac_feedback_queue', JSON.stringify([{ feedback: 'synthetic feedback', timestamp: 1 }]));
  await renderDraft();
  const stale = submit();
  auth.currentUser = { uid: 'second', isAnonymous: false };
  await act(async () => root.update(<FeedbackScreen />));
  expect(input().props.value).toBe('');
  await act(async () => { await stale(); });
  expect(push).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('@aac_feedback_queue')).toContain('synthetic feedback');
});

test.each([null, { uid: 'guest', isAnonymous: true }])('no guest form or automatic send', async user => {
  auth.currentUser = user;
  await act(async () => { root = Renderer.create(<FeedbackScreen />); });
  expect(input()).toBeUndefined();
  expect(push).not.toHaveBeenCalled();
});

test('reconnect requires a new press and sends only to the active account', async () => {
  mockOnline = false;
  await renderDraft();
  const banner = root.root.findAllByType(Text).map(node => node.props.children).flat().join(' ');
  expect(banner).toContain('Offline. Reconnect and tap Submit to send.');
  expect(banner).not.toContain('saved and sent later');
  await act(async () => { await submit()(); });
  mockOnline = true;
  await act(async () => root.update(<FeedbackScreen />));
  expect(push).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('@aac_feedback_queue')).toBeNull();
  await act(async () => { await submit()(); });
  expect(push).toHaveBeenCalledWith('feedback/synthetic-feedback-user', expect.objectContaining({feedback:'synthetic feedback'}));
  expect(input().props.value).toBe('');
});

test('a failed send stays in the form with no automatic retry', async () => {
  await renderDraft();
  push.mockRejectedValueOnce(new Error('synthetic failure'));
  await act(async () => { await submit()(); });
  expect(input().props.value).toBe('synthetic feedback');
  expect(await AsyncStorage.getItem('@aac_feedback_queue')).toBeNull();
});

test('deletion drains an in-flight send and repeated presses send once', async () => {
  await renderDraft();
  let finish;
  push.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const press = submit();
  await act(async () => { press(); press(); });
  expect(push).toHaveBeenCalledTimes(1);
  let drained = false;
  const deleting = beginAccountDeletion().then(() => { drained = true; });
  await Promise.resolve();
  expect(drained).toBe(false);
  await act(async () => { finish(); await deleting; });
  await AsyncStorage.removeItem('@aac_feedback_queue');
  await act(async () => { await Promise.resolve(); });
  expect(await AsyncStorage.getItem('@aac_feedback_queue')).toBeNull();
});

test('submitting feedback during deletion does not send or save it', async () => {
  await act(async () => { root = Renderer.create(<FeedbackScreen />); });
  const input = root.root.findAllByType(TextInput).find(node => node.props.accessibilityLabel === 'Your feedback');
  await act(async () => input.props.onChangeText('synthetic feedback'));
  await beginAccountDeletion();
  const submit = root.root.findAll(node => node.props.accessibilityLabel === 'Submit feedback' && typeof node.props.onPress === 'function')[0];
  await act(async () => { await submit.props.onPress(); });
  expect(push).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('@aac_feedback_queue')).toBeNull();
});


test('a send failure during deletion cannot fall back to a new local feedback entry', async () => {
  await act(async () => { root = Renderer.create(<FeedbackScreen />); });
  const input = root.root.findAllByType(TextInput).find(node => node.props.accessibilityLabel === 'Your feedback');
  await act(async () => input.props.onChangeText('synthetic feedback'));
  let fail;
  push.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject; }));
  const submit = root.root.findAll(node => node.props.accessibilityLabel === 'Submit feedback' && typeof node.props.onPress === 'function')[0];
  await act(async () => {
    const submitting = submit.props.onPress();
    const deleting = beginAccountDeletion();
    fail(new Error('synthetic network failure'));
    await Promise.all([submitting, deleting]);
  });
  expect(await AsyncStorage.getItem('@aac_feedback_queue')).toBeNull();
});
