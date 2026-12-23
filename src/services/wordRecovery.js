import { get, ref } from 'firebase/database';
import { auth, db } from '../../firebaseConfig';
import { accountDataGeneration, isAccountDeletionPaused } from './accountDeletionBarrier';
import { prepareRecoveredWords, appendRecoveredWords } from './customVocabStore';
import { MAX_ITEMS, portableTileId } from './portable-board-format';

const categories = new Set(['noun', 'verb', 'adjective', 'social', 'important', 'misc', 'pronoun']);
let epoch = 0;
let clearing = 0;
const saves = new Set();
const invalidators = new Set();
const previews = new WeakMap();

export function recoveryAvailable(user) {
  return !!(user && user.isAnonymous === false && typeof user.uid === 'string'
    && /^[A-Za-z0-9_-]{1,128}$/.test(user.uid) && db?.app?.options?.projectId
    && !db.app.options.projectId.startsWith('demo-') && !isAccountDeletionPaused() && !clearing);
}

export function onRecoveryReset(clear) {
  invalidators.add(clear);
  return () => invalidators.delete(clear);
}

export async function withoutRecovery(remove) {
  epoch++;
  clearing++;
  try {
    invalidators.forEach(clear => clear());
    await Promise.allSettled([...saves]);
    return await remove();
  } finally {
    clearing--;
  }
}

// Only labels and categories cross this boundary. IDs preserve tombstones and
// stable positions. The client never passes URIs or remote files to storage.
function parse(value) {
  if (value == null) return { words: [], skipped: 0 };
  const rows = Array.isArray(value) ? value : value.items ?? [];
  const removed = value.deletedIds ?? {};
  if (typeof value !== 'object' || !Array.isArray(rows) || rows.length > MAX_ITEMS ||
      typeof removed !== 'object' || Array.isArray(removed)) throw new Error('Unsupported snapshot');
  const clean = [];
  for (const row of rows) {
    if (!row || !portableTileId(row.id) || !categories.has(row.category) ||
        typeof row.word !== 'string' || !row.word.trim() || row.word.length > 100 ||
        /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(row.word)) {
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(removed, row.id)) {
      clean.push({ tileId: row.id, word: row.word.trim(), category: row.category });
    }
  }
  return { words: clean, skipped: rows.length - clean.length };
}

async function readWords(session) {
  if (!session.current()) throw new Error('Account changed');
  let timer;
  try {
    const snap = await Promise.race([
      get(ref(db, 'customVocab/' + session.user.uid)),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Read timed out')), 15000); }),
    ]);
    if (!session.current()) throw new Error('Account changed');
    return parse(snap.val());
  } finally {
    clearTimeout(timer);
  }
}

export async function previewAccountWords(user) {
  const started = epoch;
  const generation = accountDataGeneration();
  const session = {
    user,
    current: () => started === epoch && generation === accountDataGeneration()
      && auth?.currentUser === user && recoveryAvailable(user),
  };
  const rows = await readWords(session);
  const plan = await prepareRecoveredWords(rows.words, session.current);
  if (!session.current()) throw new Error('Account changed');
  const preview = Object.freeze({
    words: Object.freeze(plan.add.map(row => Object.freeze(row))),
    skipped: rows.skipped + plan.skipped.length,
    capacity: plan.capacity,
  });
  previews.set(preview, { session, rows });
  return preview;
}

export async function confirmAccountWords(preview, ids) {
  const state = previews.get(preview);
  previews.delete(preview);
  if (!state || !Array.isArray(ids) || !ids.length) throw new Error('Preview required');
  const { session, rows } = state;
  const chosen = preview.words.filter(row => ids.includes(row.tileId));
  if (chosen.length !== ids.length || ids.length > preview.capacity) throw new Error('Selection changed');
  const latest = await readWords(session);
  if (!session.current() || JSON.stringify(latest) !== JSON.stringify(rows)) throw new Error('Preview changed');
  const save = appendRecoveredWords(chosen, session.current);
  saves.add(save);
  try {
    return await save;
  } finally {
    saves.delete(save);
  }
}
