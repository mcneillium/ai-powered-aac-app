// Account deletion must drain earlier sync writes before removing their data.
// A failed deletion stays paused until a new sign-in, so retries cannot race
// background writers recreating data that was already removed.
let paused = false;
let generation = 0;
const pending = new Set();
const stoppers = new Set();

export function isAccountDeletionPaused() { return paused; }
export function accountDataGeneration() { return generation; }

export function trackAccountDataOperation(operation) {
  const promise = Promise.resolve(operation);
  pending.add(promise);
  promise.then(() => pending.delete(promise), () => pending.delete(promise));
  return promise;
}

export function registerAccountDeletionStopper(stop) {
  stoppers.add(stop);
  return () => stoppers.delete(stop);
}

export async function beginAccountDeletion() {
  paused = true;
  generation += 1;
  const stopped = await Promise.allSettled([...stoppers].map(stop => Promise.resolve().then(stop)));
  // A completing operation can start another tracked write. Drain until no
  // earlier operation remains; new public mutations must check paused first.
  while (pending.size) await Promise.allSettled([...pending]);
  if (stopped.some(result => result.status === 'rejected')) {
    throw new Error('Could not pause account data operations.');
  }
}

export function resumeAccountDataSync() {
  generation += 1;
  if (action?.deletion) {
    resumePending = true;
    return;
  }
  paused = false;
}

// Hold one identity-changing operation across every asynchronous phase.
// Unlike a sync pause, this ends even on failure so the owner can retry.
let action = null;
let resumePending = false;
const listeners = new Set();
export const isAccountBusy = () => !!action;
export function observeAccountBusy(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function deletionFinished() {
  return action?.deletion ? action.finished : null;
}
export function tryAccountAction({ deletion = false } = {}) {
  if (action) return null;
  let finish;
  const lock = { deletion, finished: new Promise(resolve => { finish = resolve; }) };
  action = lock;
  listeners.forEach(listener => listener());
  return () => {
    if (action !== lock) return;
    action = null;
    if (resumePending) {
      resumePending = false;
      resumeAccountDataSync();
    }
    finish();
    listeners.forEach(listener => listener());
  };
}

// Account erasure removes device settings too. Keep the mounted provider
// in step with storage without resetting preferences on ordinary sign-out.
const settingsResetListeners = new Set();
export function observeSettingsErasure(listener) {
  settingsResetListeners.add(listener);
  return () => settingsResetListeners.delete(listener);
}
export function notifySettingsErased() {
  settingsResetListeners.forEach(listener => listener());
}
