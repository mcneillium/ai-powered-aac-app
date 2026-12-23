// src/services/localData.js
// One list of everything personal Voice keeps on this device, so "delete my
// data" and account deletion remove all of it — including stores added in
// Voice 2 (learned prediction data, tile photos).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { personalKey, DEFAULT_PROFILE_ID } from './prediction/index.js';
import { resetLearning } from './suggestionEngine';
import { loadFavourites } from './favouritesStore';
import { loadSentenceHistory } from './sentenceHistoryStore';
import { loadCustomVocab } from './customVocabStore';
import { loadPronunciations } from './pronunciationStore';
import { loadTilePhotos, removeAllTilePhotos } from './tilePhotoStore';
import { loadAIProfile, resetAIProfile } from './aiProfileStore';
import { CORRUPT_SUFFIX } from '../utils/safeStorage';
import { DRAFT_KEY } from './sentenceDraft';
import { SCENES_KEY, clearCommunicationScenes } from './communication-scenes';
import { clearPrivateExports } from './privateExportCache';
import { CONVERSATION_KEY, clearConversationWorkspace } from './conversation-workspace';
import { cancelAndDrainPortableImport } from './portable-board-files';

// Navigation keeps the board mounted across tabs. Clearing storage alone
// leaves the last utterance, draft and Undo reachable until the next launch.
const boardResetListeners = new Set();
export function subscribeBoardReset(listener) {
  boardResetListeners.add(listener);
  return () => boardResetListeners.delete(listener);
}

export function resetBoardSession() {
  for (const listener of boardResetListeners) listener();
}

/** Messages, words and what was learned from them. */
export const PERSONAL_KEYS = [
  '@aac_sentence_history',
  '@aac_favourites',
  '@aac_custom_vocab',
  '@aac_custom_vocab_deleted',
  '@aac_vocab_requests',
  '@aac_pronunciations',
  '@aac_ai_profile',
  '@aac_feedback_queue',
  'userInteractionLog',
  'wordPredictionModel',
  'wordFrequencyModel',
  'savedEmotion',
  DRAFT_KEY,
  SCENES_KEY,
  CONVERSATION_KEY,
  personalKey(DEFAULT_PROFILE_ID),
];

/** Learned data kept by earlier versions (no longer written). */
export const LEGACY_LEARNED_KEYS = ['wordPredictionModel', 'wordFrequencyModel'];

/** Settings and housekeeping keys (removed only with the account). */
export const SETTINGS_KEYS = ['@aac_settings', 'currentSessionId', 'lastActivity', 'logLevel'];

/**
 * Delete personal data on this device: messages, favourites, custom words
 * and their photos, pronunciations and everything learned. Settings stay
 * unless includeSettings is true. Stores are reloaded so open screens see
 * the empty state.
 */
/**
 * "Delete what Voice has learned": the prediction engine's personal layer
 * and the older usage profile (word counts, pairs, phrases) that Insights
 * reads. Words, favourites and history are not touched.
 */
export async function deleteLearnedData() {
  await resetBothStores();
  // Learned data from earlier versions of the app.
  const keys = [...LEGACY_LEARNED_KEYS, '@aac_ai_profile', personalKey(DEFAULT_PROFILE_ID)];
  await AsyncStorage.multiRemove([...LEGACY_LEARNED_KEYS, ...keys.map(k => k + CORRUPT_SUFFIX)]);
}

async function resetBothStores() {
  // Wait for both operations even on failure so retry cannot race either.
  const results = await Promise.allSettled([resetLearning(), resetAIProfile()]);
  if (results.some(r => r.status === 'rejected')) throw new Error('Could not reset all learning.');
}

export async function deleteLocalPersonalData({ includeSettings = false } = {}) {
  await cancelAndDrainPortableImport();
  await clearConversationWorkspace();
  await clearCommunicationScenes();
  await clearPrivateExports();
  // Every tile photo, not only those of words still in the list: a word
  // removed elsewhere can leave its photo behind.
  // Account deletion must preserve authentication if files cannot be removed.
  await removeAllTilePhotos({ strict: true });
  // Clear the usage profile in memory first, so a background flush cannot
  // write the old profile back after the keys are removed.
  await resetBothStores();
  const keys = includeSettings ? [...PERSONAL_KEYS, ...SETTINGS_KEYS] : PERSONAL_KEYS;
  // Also the backups safeStorage keeps of unreadable data: they hold the
  // same personal content.
  // Propagate storage failures: callers must not claim deletion succeeded.
  await AsyncStorage.multiRemove([...keys, ...keys.map((k) => `${k}${CORRUPT_SUFFIX}`)]);
  await Promise.all([
    loadFavourites({ reload: true }), loadSentenceHistory({ reload: true }),
    loadCustomVocab({ reload: true }), loadPronunciations({ reload: true }),
    loadTilePhotos(), loadAIProfile(),
  ]);
  resetBoardSession();
}
