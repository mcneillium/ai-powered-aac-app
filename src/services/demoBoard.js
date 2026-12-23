import { auth, db } from '../../firebaseConfig';
import { appendDemoWord } from './customVocabStore';
import { createBoardSupport } from './boardSupport';

// Test harness only. Requires a disposable app installation and one owner.
// Call after showing the proposed word and receiving explicit approval.
export function reviewDemoBoard() {
  const support = createBoardSupport(db, auth);
  return {
    ...support,
    accept: (helper, inviteId) => support.accept(helper, inviteId, appendDemoWord),
  };
}
