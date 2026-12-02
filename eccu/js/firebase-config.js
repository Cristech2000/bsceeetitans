// ECCU Engineering Exhibition 2026 – Firebase Modular SDK (v13.4.0)
// IMPORTANT: Uses Firebase Authentication and Firebase Realtime Database ONLY.

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  push,
  remove,
  onValue,
  query,
  orderByChild,
  serverTimestamp,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCpLHO2Rum-K0TATYT0AelMdFcA4bNxQaA",
  authDomain: "eccu-exhibition.firebaseapp.com",
  databaseURL: "https://eccu-exhibition-default-rtdb.firebaseio.com",
  projectId: "eccu-exhibition",
  storageBucket: "eccu-exhibition.firebasestorage.app",
  messagingSenderId: "612139759548",
  appId: "1:612139759548:web:f39e985d99a53ad0609db9",
  measurementId: "G-ZETTBPDY54"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const database = getDatabase(app);

// Persist session in local browser storage across refreshes
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn("Persistence warning:", err.message);
});

/**
 * Provisions a new Judge Firebase Authentication account using an isolated secondary
 * Firebase App instance so the active Administrator session is never signed out.
 */
export async function provisionJudgeAuthAccount(email, temporaryPassword) {
  const secondaryName = "ECCUSecondaryProvisioner";
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing || initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email, temporaryPassword);
    const uid = credential.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } catch (err) {
    try { await signOut(secondaryAuth); } catch (_) {}
    throw err;
  }
}

export {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  ref,
  get,
  set,
  update,
  push,
  remove,
  onValue,
  query,
  orderByChild,
  serverTimestamp,
  runTransaction
};
