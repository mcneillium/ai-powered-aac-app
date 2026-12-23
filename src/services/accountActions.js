// src/services/accountActions.js
// Sign out and delete account, shared by the Classic Profile screen and the
// new Me screen. Account deletion removes synced data and every personal
// store on this device (see localData.js).

import { Alert } from 'react-native';
import { signOut, deleteUser } from 'firebase/auth';
import { ref, remove } from 'firebase/database';
import { auth as cloudAuth, db as cloudDb } from '../../firebaseConfig';
import { deleteLocalPersonalData, resetBoardSession } from './localData';
import { beginAccountDeletion, accountDataGeneration, tryAccountAction, isAccountBusy } from './accountDeletionBarrier';

export async function logOut() {
  const release = tryAccountAction();
  if (!release) return;
  try {
    if (cloudAuth) {
      await signOut(cloudAuth);
      resetBoardSession();
    }
  } catch (e) {
    Alert.alert('Error', 'Could not log out. Please try again.');
  } finally {
    release();
  }
}

export function confirmDeleteAccount(currentUser = cloudAuth?.currentUser) {
  const uid = currentUser?.uid;
  if (!uid || currentUser.isAnonymous || currentUser !== cloudAuth?.currentUser || isAccountBusy()) return;
  const original = accountDataGeneration();
  const sameSession = generation => cloudAuth?.currentUser === currentUser &&
    currentUser.uid === uid && !currentUser.isAnonymous && generation === accountDataGeneration();
  Alert.alert(
    'Delete Account',
    'This will permanently delete your account, all synced data, and the messages, favourites, words and learning stored on this device.\n\nThis cannot be undone.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete Account',
        style: 'destructive',
        onPress: async () => {
          const release = tryAccountAction({ deletion: true });
          if (!release) return;
          try {
            if (!sameSession(original)) {
              Alert.alert('Account changed', 'Open your current account and confirm deletion again.');
              return;
            }
            const draining = beginAccountDeletion();
            const generation = accountDataGeneration();
            const assertCurrent = () => {
              if (!sameSession(generation)) throw new Error('Account changed');
            };
            await draining;
            assertCurrent();
            if (!cloudDb) throw new Error('Account data is unavailable.');
            // Wait for every removal even if one fails. Keep Auth available
            // for an authenticated retry instead of leaving orphaned data.
            const results = await Promise.allSettled([
              'users', 'userSettings', 'userLogs', 'userSync',
              'customVocab', 'vocabRequests', 'feedback',
              ...(cloudDb.app?.options?.projectId === 'demo-voice-rules' ? ['boardSupport'] : []),
            ].map(path => Promise.resolve().then(() => {
              assertCurrent();
              return remove(ref(cloudDb, `${path}/${uid}`));
            })));
            assertCurrent();
            if (results.some(result => result.status === 'rejected')) {
              throw new Error('Account data removal was incomplete.');
            }

            // Clear all personal data on this device, including Voice 2
            // stores (learned prediction data, tile photos) and settings.
            await deleteLocalPersonalData({ includeSettings: true, assertCurrent });

            // Delete auth account
            assertCurrent();
            await deleteUser(currentUser);
            Alert.alert('Account Deleted', 'Your sign-in account, synced Voice records and local Voice data have been removed. Copies you shared are separate.');
          } catch (error) {
            if (currentUser !== cloudAuth?.currentUser || currentUser.uid !== uid) {
              Alert.alert('Account changed', 'Deletion stopped. Some data may already have been removed. Sign back in to the original account to check and retry.');
            } else if (error.code === 'auth/requires-recent-login') {
              Alert.alert(
                'Re-authentication Required',
                'Some data may already have been removed. For security, please log out and log back in, then try deleting again.'
              );
            } else {
              Alert.alert('Deletion Incomplete', 'Your account has not been deleted. Some data may already have been removed. Please try deleting again. Account sync is paused until you log out and log back in.');
            }
          } finally {
            release();
          }
        },
      },
    ]
  );
}
