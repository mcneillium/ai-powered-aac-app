// Emulator experiment only. Invite IDs must be fresh per invitation.
// A helper can propose one word, never overwrite an existing board or consent.
import { ref, set, get, remove, runTransaction } from 'firebase/database';
import { accountDataGeneration, isAccountDeletionPaused, trackAccountDataOperation } from './accountDeletionBarrier';

const validUid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const validInvite = value => typeof value === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(value);

export function createBoardSupport(db, auth) {
  const owner = auth?.currentUser;
  if (db?.app?.options?.projectId !== 'demo-voice-rules' || !validUid(owner?.uid) || owner.isAnonymous) {
    throw new Error('Board support requires a signed-in demo account.');
  }
  const generation = accountDataGeneration();
  function check() {
    if (owner !== auth.currentUser || generation !== accountDataGeneration() || isAccountDeletionPaused()) {
      throw new Error('Account changed. Reopen board support.');
    }
  }
  function withPair(helper, operation) {
    check();
    if (!validUid(helper) || helper === owner.uid) throw new Error('Check the helper ID.');
    const pair = ref(db, 'boardSupport/' + owner.uid + '/' + helper);
    return trackAccountDataOperation(operation(pair).then(result => {
      check();
      return result;
    }));
  }
  return {
    invite(helper, inviteId) {
      if (!validInvite(inviteId)) throw new Error('Invalid invitation ID.');
      return withPair(helper, pair => set(pair, { inviteId }));
    },
    revoke: helper => withPair(helper, pair => remove(pair)),
    read: helper => withPair(helper, async pair => (await get(pair)).val()),
    // saveWord must durably append by stable ID, return true on success or
    // identical retry, and reject conflicts. Only called on explicit approval.
    accept(helper, expected, saveWord) {
      return withPair(helper, async pair => {
        const current = (await get(pair)).val();
        check();
        const word = current?.proposal?.word;
        if (!validInvite(expected) || current?.inviteId !== expected || current.confirmedId !== expected ||
            current.proposal?.inviteId !== expected || typeof word !== 'string' || !word.trim() || word.length > 100) {
          throw new Error('Suggestion changed. Review it again.');
        }
        const saved = await saveWord(word, 'support_' + expected);
        check();
        if (saved !== true) throw new Error('Word not saved. Check your board before retrying.');
        // Never clear a newer invitation if the connection was interrupted.
        const result = await runTransaction(pair, latest =>
          !latest || (latest.inviteId === expected && latest.proposal?.word === word) ? null : undefined,
        { applyLocally: false });
        return { saved: true, closed: result.committed };
      });
    },
  };
}
