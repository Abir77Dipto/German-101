import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Pass explicit firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// Default to keeping the user signed in across refreshes and restarts
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore if browser blocks persistence
});

const provider = new GoogleAuthProvider();
let isSigningIn = false;

export function initAuth(onAuthState: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!isSigningIn) {
      onAuthState(user);
    }
  });
}

export async function googleSignIn(keepSignedIn = true): Promise<User> {
  try {
    isSigningIn = true;
    await setPersistence(
      auth,
      keepSignedIn ? browserLocalPersistence : browserSessionPersistence
    );
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } finally {
    isSigningIn = false;
  }
}

export async function switchGoogleAccount(): Promise<User> {
  try {
    isSigningIn = true;
    const switchProvider = new GoogleAuthProvider();
    switchProvider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, switchProvider);
    return result.user;
  } finally {
    isSigningIn = false;
  }
}

export async function logout(): Promise<void> {
  await auth.signOut();
}
