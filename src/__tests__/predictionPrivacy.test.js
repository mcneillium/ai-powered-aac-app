import AsyncStorage from '@react-native-async-storage/async-storage';
import { createPersistentPredictor, personalKey } from '../services/prediction';

const make = () => createPersistentPredictor({ learningEnabled: true, now: () => 10000 });
beforeEach(() => AsyncStorage.clear());

test('a session-only dismissal never reaches pending saves, exports or later learning', async () => {
  const p = await make();
  p.learnFromSpokenSentence('I need tea');
  p.setLearningEnabled(false);
  p.dismissSuggestion('to', 'I want');
  expect(p.getDismissed()).toContainEqual({ prev: 'want', word: 'to' });
  await p.flush();
  expect((await make()).getDismissed()).toEqual([]);
  p.setLearningEnabled(true);
  p.learnFromSpokenSentence('I need water');
  await p.flush();
  expect(p.exportPersonal().dismissed).toEqual({});
  expect((await make()).getDismissed()).toEqual([]);
});

test('dismissing a completion also hides it as a phrase until undone', async () => {
  const p = await make();
  for (let i = 0; i < 3; i++) p.learnFromSpokenSentence('I want to go home');
  expect(p.predictPhrases('I want')).toHaveLength(1);
  p.dismissSuggestion('to go home', 'I want');
  expect(p.predictPhrases('I want')).toHaveLength(0);
  await p.undismissSuggestion('want', 'to');
  expect(p.predictPhrases('I want')).toHaveLength(1);
});

test('the word constructor yields a string label, including after reload', async () => {
  const p = await make();
  p.learnFromSpokenSentence('my constructor');
  await p.flush();
  expect((await make()).predict('my', { prefix: 'constr' })[0].label).toBe('constructor');
});

test('a reset drains an outstanding delayed write before removing data', async () => {
  const p = await make();
  p.learnFromSpokenSentence('I need tea');
  const write = AsyncStorage.setItem.getMockImplementation();
  let finish;
  const delay = new Promise(resolve => { finish = resolve; });
  AsyncStorage.setItem.mockImplementationOnce(async (...args) => { await delay; return write(...args); });
  const pending = p.flush();
  await Promise.resolve();
  const reset = p.resetPersonal();
  finish();
  await Promise.all([pending, reset]);
  expect(await AsyncStorage.getItem(personalKey())).toBeNull();
});

test('a failed backup preserves the original and keeps profile identifiers out of logs', async () => {
  const profileId = 'synthetic-profile';
  const key = personalKey(profileId);
  await AsyncStorage.setItem(key, '{broken');
  AsyncStorage.setItem.mockRejectedValueOnce(new Error('storage full'));
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    await expect(createPersistentPredictor({ profileId })).rejects.toThrow('Could not preserve');
    expect(await AsyncStorage.getItem(key)).toBe('{broken');
    expect(JSON.stringify(warn.mock.calls)).not.toContain(profileId);
  } finally {
    warn.mockRestore();
  }
});
