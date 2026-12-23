// src/contexts/AuthContext.js
// Provides Firebase auth state and user role (user/caregiver) to the app.
// Role is read from Realtime Database at /users/{uid}/role on auth change.

import React, { createContext, useContext, useState, useEffect, useSyncExternalStore } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ref, get } from 'firebase/database';
import { auth, db } from '../../firebaseConfig';
import { resumeAccountDataSync, observeAccountBusy, isAccountBusy, deletionFinished } from '../services/accountDeletionBarrier';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const accountBusy = useSyncExternalStore(observeAccountBusy, isAccountBusy, isAccountBusy);
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null); // 'user' | 'caregiver' | null
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Firebase not configured: everyone is a local guest; nothing to wait for.
    if (!auth) {
      setLoading(false);
      return undefined;
    }
    let previousUid;
    let observation = 0;
    const unsubscribe = onAuthStateChanged(
      auth,
      async (u) => {
        // The initial observation must not invalidate concurrent local settings
        // loads. Only an actual session transition resumes a paused deletion.
        if (previousUid !== undefined && previousUid !== (u?.uid || null)) resumeAccountDataSync();
        previousUid = u?.uid || null;
        const version = ++observation;
        const waiting = deletionFinished();
        if (waiting) await waiting;
        if (version !== observation) return;
        setUser(u);
        setRole(null);
        if (u) {
          if (u.isAnonymous) {
            setRole(null);
          } else {
            // Fetch role from database (non-blocking on failure)
            try {
              const snap = await get(ref(db, `users/${u.uid}/role`));
              if (version !== observation) return;
              setRole(snap.exists() ? snap.val() : 'user');
            } catch {
              if (version !== observation) return;
              setRole('user'); // default if DB unreachable
            }
          }
        } else {
          setRole(null);
          // A local guest needs no Firebase identity. Explicit cloud feature
          // requests obtain their guest token at the point of use instead.
        }
        setLoading(false);
      },
      (e) => { setError(e); setLoading(false); }
    );
    return () => { observation++; unsubscribe?.(); };
  }, []);

  return (
    <AuthContext.Provider value={{ user, role, loading, error, accountBusy }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
