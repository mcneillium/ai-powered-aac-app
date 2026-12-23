import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { auth } from '../../firebaseConfig';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import LoginScreen from '../screens/LoginScreen';
import SignupScreen from '../screens/SignupScreen';

const mockModal = { canGoBack: () => true, goBack: jest.fn() };
const mockNavigation = { navigate: jest.fn(), isFocused: jest.fn(), getParent: () => mockModal, goBack: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation, useIsFocused: () => mockNavigation.isFocused(),
}));
jest.mock('../../firebaseConfig', () => ({ auth: { currentUser: null }, db: {}, isFirebaseAvailable: () => true }));
jest.mock('firebase/auth', () => ({ signInWithEmailAndPassword: jest.fn(), createUserWithEmailAndPassword: jest.fn() }));
jest.mock('firebase/database', () => ({ ref: jest.fn(), set: jest.fn() }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: require('../../firebaseConfig').auth.currentUser }) }));
jest.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ settings: {} }) }));
jest.mock('../components/CloudUnavailableNotice', () => () => null);
jest.mock('../utils/enhancedLogger', () => ({ logEvent: jest.fn() }));

let tree;
const account = { uid: 'example', isAnonymous: false };
beforeEach(() => {
  jest.clearAllMocks();
  auth.currentUser = null;
  mockNavigation.isFocused.mockReturnValue(true);
});
afterEach(() => { if (tree) act(() => tree.unmount()); });
function form(Screen) {
  act(() => { tree = TestRenderer.create(<Screen />); });
  const find = label => tree.root.findByProps({ accessibilityLabel: label }).props;
  act(() => {
    find('Email input').onChangeText('fixture@example.invalid');
    find('Password input').onChangeText('synthetic');
  });
  return find;
}

test('switching to registration clears the underlying Login fields', () => {
  const find = form(LoginScreen);
  act(() => find('Navigate to sign up').onPress());
  expect(mockNavigation.navigate).toHaveBeenCalledWith('Signup');
  expect(find('Email input').value).toBe('');
  expect(find('Password input').value).toBe('');
});

for (const [Screen, submit] of [[LoginScreen, signInWithEmailAndPassword], [SignupScreen, createUserWithEmailAndPassword]]) {
  test(Screen.name + ' dismisses the parent only once after successful guest authentication', async () => {
    auth.currentUser = { isAnonymous: true };
    const find = form(Screen);
    submit.mockImplementationOnce(async () => {
      auth.currentUser = account;
      return { user: account };
    });
    await act(async () => find('Password input').onSubmitEditing());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(mockModal.goBack).toHaveBeenCalledTimes(1);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(tree.toJSON()).toBeNull();
  });

  test(Screen.name + ' rejects stale submit before the auth observer updates', async () => {
    const find = form(Screen);
    auth.currentUser = account;
    await act(async () => find('Password input').onSubmitEditing());
    expect(submit).not.toHaveBeenCalled();
    expect(mockModal.goBack).toHaveBeenCalledTimes(1);
  });
}

test('a hidden Login form never pops the route below the modal', () => {
  mockNavigation.isFocused.mockReturnValue(false);
  auth.currentUser = account;
  act(() => { tree = TestRenderer.create(<LoginScreen />); });
  expect(tree.toJSON()).toBeNull();
  expect(mockModal.goBack).not.toHaveBeenCalled();
});
