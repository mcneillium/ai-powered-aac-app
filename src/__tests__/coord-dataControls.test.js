// Coordinator fixes from the agent-team run (findings by voice-prediction
// and voice-engineer that crossed their file ownership).
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../../firebaseConfig', () => ({ db: null, auth: null, isFirebaseAvailable: () => false }));
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('firebase/database', () => ({ ref: jest.fn(), onValue: jest.fn(), update: jest.fn(), set: jest.fn(), get: jest.fn() }));

const { SettingsProvider, useSettings } = require('../contexts/SettingsContext');
const localData = require('../services/localData');
const aiProfile = require('../services/aiProfileStore');

beforeEach(async () => { await AsyncStorage.clear(); });

async function mount() {
  let ctx;
  const Probe = () => { ctx = useSettings(); return null; };
  await act(async () => { TestRenderer.create(<SettingsProvider><Probe /></SettingsProvider>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return () => ctx;
}

test('unreadable saved settings are an existing user: no new-install board, learning choice not re-decided', async () => {
  // An earlier version with learning data, and a settings file that cannot be parsed.
  await AsyncStorage.setItem('@aac_settings', '{not json');
  await aiProfile.loadAIProfile();
  await aiProfile.recordSentenceSpoken(['i', 'want', 'juice']);
  await aiProfile.recordSentenceSpoken(['i', 'want', 'juice']);
  await aiProfile.flushAIProfile();
  const ctx = await mount();
  expect(ctx().settings.boardLayout).toBe('classic');
  expect(ctx().settings.personalLearning).toBe(false);
});

test('"Delete what Voice has learned" also clears the older usage profile', async () => {
  await aiProfile.loadAIProfile();
  await aiProfile.recordWordSelection('zebedee', ['see'], false);
  await aiProfile.flushAIProfile();
  expect(aiProfile.getTopWords(5)).toContain('zebedee');
  await localData.deleteLearnedData();
  await aiProfile.loadAIProfile();
  expect(aiProfile.getTopWords(5)).not.toContain('zebedee');
});

test('"Delete my words and messages" also removes unreadable-data backups', async () => {
  await AsyncStorage.setItem('@aac_sentence_history__corrupt', 'old private text');
  await AsyncStorage.setItem('@aac_favourites__corrupt', 'old private text');
  await localData.deleteLocalPersonalData();
  expect(await AsyncStorage.getItem('@aac_sentence_history__corrupt')).toBeNull();
  expect(await AsyncStorage.getItem('@aac_favourites__corrupt')).toBeNull();
});

test('"Delete what Voice has learned" also removes learned data kept by earlier versions', async () => {
  await AsyncStorage.setItem('wordPredictionModel', '{"old":1}');
  await AsyncStorage.setItem('wordFrequencyModel', '{"old":1}');
  await localData.deleteLearnedData();
  expect(await AsyncStorage.getItem('wordPredictionModel')).toBeNull();
  expect(await AsyncStorage.getItem('wordFrequencyModel')).toBeNull();
});

test('when "Delete my words and messages" removes the keys, the old usage profile is no longer in memory (so a background flush cannot write it back)', async () => {
  await aiProfile.loadAIProfile();
  await aiProfile.recordWordSelection('zebedee', ['see'], false);
  let inMemoryAtRemoval = null;
  const original = AsyncStorage.multiRemove.getMockImplementation();
  const spy = jest.spyOn(AsyncStorage, 'multiRemove');
  spy.mockImplementation(async (keys) => {
    if (inMemoryAtRemoval === null && keys.includes('@aac_ai_profile')) inMemoryAtRemoval = aiProfile.getTopWords(5);
  });
  await localData.deleteLocalPersonalData();
  spy.mockImplementation(original);
  expect(inMemoryAtRemoval).not.toBeNull();
  expect(inMemoryAtRemoval).not.toContain('zebedee');
});

test('carried-over learning is flagged so the UI can explain it, and the flag stays on this device', () => {
  const { migrateLearning, LOCAL_ONLY_KEYS } = require('../contexts/SettingsContext');
  expect(migrateLearning(null, true)).toEqual({ personalLearning: true, learningCarriedOver: true });
  expect(LOCAL_ONLY_KEYS).toContain('learningCarriedOver');
});

test('explicit learning deletion rejects failed prediction removal, then removes every backup on retry', async () => {
  const keys = ['wordPredictionModel__corrupt', 'wordFrequencyModel__corrupt',
    '@aac_ai_profile__corrupt', '@voice_prediction_personal_v1:default__corrupt'];
  for (const key of keys) await AsyncStorage.setItem(key, 'synthetic');
  AsyncStorage.multiRemove.mockRejectedValueOnce(new Error('unavailable'));
  await expect(localData.deleteLearnedData()).rejects.toThrow();
  await localData.deleteLearnedData();
  for (const key of keys) expect(await AsyncStorage.getItem(key)).toBeNull();
});

test('a legacy write failure is reported rather than mistaken for a complete reset', async () => {
  await aiProfile.recordWordSelection('synthetic');
  await aiProfile.flushAIProfile();
  AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk'));
  await expect(localData.deleteLearnedData()).rejects.toThrow();
  await localData.deleteLearnedData();
  await aiProfile.loadAIProfile();
  expect(aiProfile.hasLearnedData()).toBe(false);
});

test('reset drains an older background save and ignores a stale profile read', async () => {
  await aiProfile.recordWordSelection('synthetic');
  const set = AsyncStorage.setItem.getMockImplementation();
  let finish;
  AsyncStorage.setItem.mockImplementationOnce((k, v) => new Promise(resolve => {
    finish = async () => { await set(k, v); resolve(); };
  }));
  const writing = aiProfile.flushAIProfile();
  await Promise.resolve();
  let complete;
  AsyncStorage.getItem.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  const reading = aiProfile.loadAIProfile();
  const reset = localData.deleteLearnedData();
  await finish();
  await Promise.all([writing, reset]);
  complete(JSON.stringify({ version: 1, totalWordSelections: 20, bigrams: {} }));
  await reading;
  expect(aiProfile.hasLearnedData()).toBe(false);
  await aiProfile.loadAIProfile();
  expect(aiProfile.hasLearnedData()).toBe(false);
});
