import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';

export interface PublicFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  googleProvider: GoogleAuthProvider;
}

let cachedServices: FirebaseServices | null = null;
let cachedSignature = '';
let emulatorsConnected = false;

export function getPublicFirebaseConfig(): PublicFirebaseConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() || '';
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || '';
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() || '';
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() || '';

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return { apiKey, authDomain, projectId, appId };
}

export function isFirebaseConfigured(): boolean {
  return getPublicFirebaseConfig() !== null;
}

export function getFirebaseConfigError(): string | null {
  if (isFirebaseConfigured()) return null;
  return 'Account and checkout features are waiting on Firebase configuration (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`).';
}

export function getFirebaseServices(): FirebaseServices | null {
  const cfg = getPublicFirebaseConfig();
  if (!cfg) return null;

  const sig = `${cfg.apiKey}::${cfg.projectId}::${cfg.appId}`;
  if (cachedServices && cachedSignature === sig) {
    return cachedServices;
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(cfg);
  const auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback cleanly if storage persistence restricted in private browsing.
  });
  const db = getFirestore(app);

  if (
    !emulatorsConnected &&
    (import.meta.env.VITE_FIREBASE_USE_EMULATOR as string | undefined) === 'true' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    try {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(db, '127.0.0.1', 8080);
      emulatorsConnected = true;
    } catch {
      // Ignore already-connected warnings during Vite HMR.
    }
  }

  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  cachedServices = { app, auth, db, googleProvider };
  cachedSignature = sig;
  return cachedServices;
}

export function __resetFirebaseServicesForTests(): void {
  cachedServices = null;
  cachedSignature = '';
}
