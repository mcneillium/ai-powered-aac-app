// src/services/customVocabStore.js
// Local-first store for caregiver-managed custom vocabulary.
// Custom words appear alongside core vocabulary on the AAC Board.
//
// Personal labels and tombstones belong to this device. Never infer account
// ownership from the active login. The previous snapshot protocol is kept
// only for isolated emulator regression coverage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { corePages } from '../data/coreVocabulary';
import { MAX_ITEMS, portableTileId, previewPortableImport } from './portable-board-format';
import { getTilePhoto } from './tilePhotoStore';
import { ref, set as fbSet, get as fbGet } from 'firebase/database';
import { auth as cloudAuth, db as cloudDb } from '../../firebaseConfig';
import { isAccountDeletionPaused, accountDataGeneration, trackAccountDataOperation } from './accountDeletionBarrier';

const CUSTOM_VOCAB_KEY = '@aac_custom_vocab';
const DELETED_IDS_KEY = '@aac_custom_vocab_deleted';
const VOCAB_REQUESTS_KEY = '@aac_vocab_requests';

const CATEGORY_COLORS = {
  pronoun:   { color: '#FFF9C4', textColor: '#000' },
  verb:      { color: '#C8E6C9', textColor: '#000' },
  adjective: { color: '#BBDEFB', textColor: '#000' },
  noun:      { color: '#FFE0B2', textColor: '#000' },
  social:    { color: '#F8BBD0', textColor: '#000' },
  important: { color: '#FFCDD2', textColor: '#000' },
  misc:      { color: '#EEEEEE', textColor: '#000' },
};

let customItems = [];
let deletedIds = {}; // { id: timestamp } — tombstone map
let loaded = false;
let edits = Promise.resolve();

function serial(operation) {
  const result = edits.then(operation);
  edits = result.catch(() => {});
  return trackAccountDataOperation(result);
}

function edit(operation) {
  return serial(async () => {
    if (isAccountDeletionPaused()) return null;
    if (!loaded) await runLoadCustomVocab();
    if (!loaded) throw new Error('Could not read the saved vocabulary. No changes were made.');
    if (isAccountDeletionPaused()) return null;
    return operation();
  });
}

// ── Load ──


// Cloud sync is only for real accounts — anonymous (guest) sessions stay
// local so guest data is never written under throwaway uids.
function getSyncUid() {
  if (cloudDb?.app?.options?.projectId !== 'demo-voice-rules') return null;
  const u = cloudAuth?.currentUser;
  return !isAccountDeletionPaused() && cloudDb && u && !u.isAnonymous ? u.uid : null;
}

export function loadCustomVocab(options = {}) {
  return serial(() => runLoadCustomVocab(options));
}

async function runLoadCustomVocab({ reload = false } = {}) {
  if (loaded && !reload) return customItems;

  // Read both keys before replacing the last good board. Never save over an
  // unreadable or newer file with an empty fallback.
  try {
    const words = JSON.parse((await AsyncStorage.getItem(CUSTOM_VOCAB_KEY)) ?? '[]');
    const removed = JSON.parse((await AsyncStorage.getItem(DELETED_IDS_KEY)) ?? '{}');
    if (!Array.isArray(words) || !words.every(item => typeof item?.word === 'string' && item.id != null)
        || !removed || typeof removed !== 'object' || Array.isArray(removed)) {
      throw new Error('Unreadable vocabulary');
    }
    customItems = words;
    deletedIds = removed;
    loaded = true;
  } catch {
    loaded = false;
    return customItems;
  }

  // 2. Merge remote
  await trackAccountDataOperation(mergeRemote());

  return customItems;
}

export async function refreshFromFirebase() {
  await trackAccountDataOperation(mergeRemote());
  return customItems;
}

async function mergeRemote() {
  // Conflict policy: DELETE ALWAYS WINS.
  // If any device has deleted an item, it stays deleted everywhere,
  // regardless of edit timestamps on other devices. This prevents
  // caregivers from seeing words reappear after intentional removal.
  //
  // Merge order enforces this:
  //   1. Merge deletedIds from both sides (union, keep newest timestamp)
  //   2. Remove local items that appear in the merged deletedIds
  //   3. Merge remote items, skipping any in deletedIds
  //   4. Prune tombstones older than 30 days (keeps the set bounded)
  try {
    const generation = accountDataGeneration();
    const uid = getSyncUid();
    if (!uid) return;
    const db = cloudDb;
    const snap = await fbGet(ref(db, `customVocab/${uid}`));
    if (generation !== accountDataGeneration() || getSyncUid() !== uid || !snap.exists()) return;
    const remote = snap.val();

    // Step 1: Merge deletedIds (union, keep newest timestamp per ID)
    const remoteDeleted = remote.deletedIds || {};
    let deletedChanged = false;
    for (const [id, ts] of Object.entries(remoteDeleted)) {
      if (!deletedIds[id] || ts > deletedIds[id]) {
        deletedIds[id] = ts;
        deletedChanged = true;
      }
    }

    // Step 2: Remove local items that were deleted on another device
    const beforeCount = customItems.length;
    customItems = customItems.filter(i => !deletedIds[i.id]);
    if (customItems.length !== beforeCount) deletedChanged = true;

    // Step 3: Merge remote items (skip tombstoned)
    const remoteItems = Array.isArray(remote.items) ? remote.items : (Array.isArray(remote) ? remote : []);
    const localById = new Map(customItems.map(i => [i.id, i]));
    let itemsChanged = false;

    for (const remoteItem of remoteItems) {
      if (deletedIds[remoteItem.id]) continue; // delete wins

      const local = localById.get(remoteItem.id);
      if (!local) {
        customItems.push(remoteItem);
        itemsChanged = true;
      } else if ((remoteItem.updatedAt || 0) > (local.updatedAt || 0)) {
        local.word = remoteItem.word;
        local.category = remoteItem.category;
        local.updatedAt = remoteItem.updatedAt;
        itemsChanged = true;
      }
    }

    // Step 4: Prune tombstones older than 30 days
    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
    const cutoff = Date.now() - THIRTY_DAYS;
    for (const [id, ts] of Object.entries(deletedIds)) {
      if (ts < cutoff) {
        delete deletedIds[id];
        deletedChanged = true;
      }
    }

    if (itemsChanged || deletedChanged) {
      await saveLocal(customItems, { ...deletedIds });
    }
  } catch {
    // Firebase unavailable — local data is fine
  }
}

export function getCustomVocab() {
  return customItems;
}

export function getCustomButtons() {
  return customItems.map(item => {
    const cat = CATEGORY_COLORS[item.category] || CATEGORY_COLORS.misc;
    return {
      id: `custom_${item.id}`,
      label: item.word,
      category: item.category,
      color: cat.color,
      textColor: cat.textColor,
      // Device-only photo (never synced); shown by the new board's tiles.
      imageUri: getTilePhoto(item.id) || undefined,
    };
  });
}

// One-way recovery is separate from sync. Re-read local storage under the
// vocabulary edit queue before saving the entire approved selection once.
async function recoveryPlan(words, current) {
  if (!current()) throw new Error('Recovery cancelled');
  await runLoadCustomVocab({ reload: true });
  if (!loaded || !current()) throw new Error('Board unavailable');
  const photos = JSON.parse((await AsyncStorage.getItem('@voice_tile_photos_v1')) ?? '{}');
  if (!photos || typeof photos !== 'object' || Array.isArray(photos) || !current()) {
    throw new Error('Board unavailable');
  }
  const labels = Object.values(corePages).flatMap(page => page.buttons.map(button => button.label));
  const plan = previewPortableImport({ personalWords: words }, customItems, labels,
    id => reservedTileId(id) || Object.prototype.hasOwnProperty.call(photos, id));
  // Keep every eligible choice visible. A partial selection may still fit.
  return { ...plan, capacity: Math.max(0, MAX_ITEMS - customItems.length) };
}

export function prepareRecoveredWords(words, current) {
  return serial(() => recoveryPlan(words, current));
}

export function appendRecoveredWords(words, current) {
  return serial(async () => {
    const plan = await recoveryPlan(words, current);
    // The board may have filled since preview. Never silently truncate a
    // reviewed selection or leave a board that cannot be exported.
    if (!current() || plan.skipped.length || plan.add.length > plan.capacity) throw new Error('Board changed');
    const now = Date.now();
    const additions = plan.add.map(({ tileId, word, category }) => ({
      id: tileId, word, category, source: 'recovered', createdAt: now, updatedAt: now,
    }));
    const items = [...customItems, ...additions];
    await AsyncStorage.setItem(CUSTOM_VOCAB_KEY, JSON.stringify(items));
    if (!current()) {
      await AsyncStorage.setItem(CUSTOM_VOCAB_KEY, JSON.stringify(customItems));
      throw new Error('Recovery cancelled');
    }
    customItems = items;
    return additions.length;
  });
}

// ── Add ──

export function reservedTileId(id) {
  return Object.prototype.hasOwnProperty.call(deletedIds, id) || !!getTilePhoto(id);
}

export function addCustomVocabItem(word, category = 'noun', source = 'manual', requestedId) {
  if (isAccountDeletionPaused()) return Promise.resolve(null);
  return edit(() => runAddCustomVocabItem(word, category, source, requestedId));
}

async function runAddCustomVocabItem(word, category = 'noun', source = 'manual', requestedId) {
  if (!word || typeof word !== 'string') return null;
  const trimmed = word.trim();
  if (!trimmed) return null;
  if (customItems.some(item => item.word.toLowerCase() === trimmed.toLowerCase())) return null;

  const taken = value => customItems.some(item => String(item.id) === String(value)) || reservedTileId(String(value));
  let id = requestedId;
  if (id !== undefined) {
    if (!portableTileId(id) || taken(id)) return null;
  } else {
    id = Date.now();
    while (taken(id)) id += 1;
  }
  const entry = {
    id: String(id),
    word: trimmed,
    category,
    source,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await saveLocal([...customItems, entry]);
  syncToFirebase();
  return entry;
}

// ── Edit ──

export function updateCustomVocabItem(id, updates) {
  if (isAccountDeletionPaused()) return Promise.resolve(null);
  return edit(() => runUpdateCustomVocabItem(id, updates));
}

async function runUpdateCustomVocabItem(id, updates) {
  const existing = customItems.find(i => i.id === id);
  if (!existing) return null;
  const item = { ...existing };

  if (updates.word !== undefined) {
    const trimmed = updates.word.trim();
    if (!trimmed) return null;
    if (customItems.some(i => i.id !== id && i.word.toLowerCase() === trimmed.toLowerCase())) return null;
    item.word = trimmed;
  }
  if (updates.category !== undefined) {
    item.category = updates.category;
  }
  item.updatedAt = Date.now();

  await saveLocal(customItems.map(row => row === existing ? item : row));
  syncToFirebase();
  return item;
}

// ── Remove (with tombstone) ──

export function removeCustomVocabItem(id) {
  if (isAccountDeletionPaused()) return Promise.resolve(false);
  return edit(() => runRemoveCustomVocabItem(id));
}

async function runRemoveCustomVocabItem(id) {
  await saveLocal(customItems.filter(item => item.id !== id), { ...deletedIds, [id]: Date.now() });
  syncToFirebase();
  return true;
}

// ── Vocabulary requests ──

export function getVocabRequests() {
  if (isAccountDeletionPaused()) return Promise.resolve({});
  return trackAccountDataOperation(runGetVocabRequests());
}

async function runGetVocabRequests() {
  const generation = accountDataGeneration();
  let requests = {};
  try {
    const raw = await AsyncStorage.getItem(VOCAB_REQUESTS_KEY);
    requests = raw ? JSON.parse(raw) : {};
  } catch { /* */ }

  try {
    const uid = getSyncUid();
    if (uid) {
      const db = cloudDb;
      const snap = await fbGet(ref(db, `vocabRequests/${uid}`));
      if (generation === accountDataGeneration() && getSyncUid() === uid && snap.exists()) {
        const remote = snap.val() || {};
        for (const [term, ts] of Object.entries(remote)) {
          if (!requests[term] || ts > requests[term]) {
            requests[term] = ts;
          }
        }
        await AsyncStorage.setItem(VOCAB_REQUESTS_KEY, JSON.stringify(requests));
      }
    }
  } catch { /* */ }

  return requests;
}

export function dismissVocabRequest(term) {
  if (isAccountDeletionPaused()) return Promise.resolve(undefined);
  return trackAccountDataOperation(runDismissVocabRequest(term));
}

async function runDismissVocabRequest(term) {
  const generation = accountDataGeneration();
  try {
    const raw = await AsyncStorage.getItem(VOCAB_REQUESTS_KEY);
    const requests = raw ? JSON.parse(raw) : {};
    delete requests[term];
    await AsyncStorage.setItem(VOCAB_REQUESTS_KEY, JSON.stringify(requests));
  } catch { /* */ }

  try {
    const uid = getSyncUid();
    if (uid) {
      const db = cloudDb;
      const snap = await fbGet(ref(db, `vocabRequests/${uid}`));
      if (generation === accountDataGeneration() && getSyncUid() === uid && snap.exists()) {
        const remote = snap.val() || {};
        delete remote[term];
        await fbSet(ref(db, `vocabRequests/${uid}`), remote);
      }
    }
  } catch { /* */ }
}

// ── Persistence ──

async function saveLocal(items = customItems, removed = deletedIds) {
  try {
    if (removed === deletedIds) {
      await AsyncStorage.setItem(CUSTOM_VOCAB_KEY, JSON.stringify(items));
    } else {
      await AsyncStorage.multiSet([
        [CUSTOM_VOCAB_KEY, JSON.stringify(items)],
        [DELETED_IDS_KEY, JSON.stringify(removed)],
      ]);
    }
  } catch {
    throw new Error('Could not save vocabulary. Check device storage and retry.');
  }
  customItems = items;
  deletedIds = removed;
}

function syncToFirebase() {
  try {
    const uid = getSyncUid();
    if (!uid) return;
    const db = cloudDb;
    trackAccountDataOperation(fbSet(ref(db, `customVocab/${uid}`), {
      items: customItems,
      deletedIds: deletedIds,
    })).catch(() => {});
  } catch { /* non-blocking */ }
}

// The demonstration mailbox is never consulted during normal startup or sync.
// Commit only an explicitly approved append to a loaded, isolated test board.
// The stable ID makes a retry safe if the network failed after the local write.
export async function appendDemoWord(word, id) {
  if (cloudDb?.app?.options?.projectId !== 'demo-voice-rules' || !loaded ||
      isAccountDeletionPaused() || !/^support_[A-Za-z0-9_-]{16,64}$/.test(id) ||
      typeof word !== 'string' || !word.trim() || word.length > 100 || deletedIds[id]) return false;
  const previous = customItems.find(item => item.id === id);
  if (previous) return previous.word === word;
  if (customItems.some(item => item.word.toLowerCase() === word.toLowerCase())) return false;
  const now = Date.now();
  const entry = { id, word, category: 'noun', source: 'support', createdAt: now, updatedAt: now };
  customItems.push(entry);
  try {
    await AsyncStorage.setItem(CUSTOM_VOCAB_KEY, JSON.stringify(customItems));
    return customItems.includes(entry) && entry.word === word && !isAccountDeletionPaused();
  } catch (error) {
    customItems = customItems.filter(item => item !== entry);
    throw error;
  }
}
