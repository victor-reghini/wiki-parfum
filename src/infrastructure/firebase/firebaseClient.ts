import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { Functions } from 'firebase/functions';
import type { FirebaseStorage } from 'firebase/storage';
import type { FirebaseWebConfig } from './firebaseConfig';

export interface FirebaseServices {
  readonly app: FirebaseApp;
  readonly db: Firestore;
  readonly storage: FirebaseStorage;
}

let cachedAppPromise: Promise<FirebaseApp> | null = null;
let cachedAuthPromise: Promise<Auth> | null = null;
let cachedStoragePromise: Promise<FirebaseStorage> | null = null;
let cachedFirestorePromise: Promise<Firestore> | null = null;
const cachedFunctionsPromises = new Map<string, Promise<Functions>>();
let cachedConfigKey: string | null = null;

function ensureConfigScope(config: FirebaseWebConfig): void {
  const configKey = `${config.projectId}:${config.apiKey}:${config.storageBucket}`;
  if (cachedConfigKey !== configKey) {
    cachedConfigKey = configKey;
    cachedAppPromise = null;
    cachedAuthPromise = null;
    cachedStoragePromise = null;
    cachedFirestorePromise = null;
    cachedFunctionsPromises.clear();
  }
}

export function getFirebaseApp(config: FirebaseWebConfig): Promise<FirebaseApp> {
  ensureConfigScope(config);
  if (cachedAppPromise) {
    return cachedAppPromise;
  }

  cachedAppPromise = import('firebase/app')
    .then(({ getApps, initializeApp }) => {
      const existingApps = getApps();
      return existingApps.length > 0
        ? existingApps[0]
        : initializeApp({
            apiKey: config.apiKey,
            authDomain: config.authDomain,
            projectId: config.projectId,
            storageBucket: config.storageBucket,
            messagingSenderId: config.messagingSenderId,
            appId: config.appId,
          });
    })
    .catch((error: unknown) => {
      cachedAppPromise = null;
      throw error;
    });

  return cachedAppPromise;
}

export function getFirebaseAuth(config: FirebaseWebConfig): Promise<Auth> {
  ensureConfigScope(config);
  if (cachedAuthPromise) {
    return cachedAuthPromise;
  }

  cachedAuthPromise = Promise.all([getFirebaseApp(config), import('firebase/auth')])
    .then(([app, { getAuth }]) => getAuth(app))
    .catch((error: unknown) => {
      cachedAuthPromise = null;
      throw error;
    });

  return cachedAuthPromise;
}

export function getFirebaseStorage(config: FirebaseWebConfig): Promise<FirebaseStorage> {
  ensureConfigScope(config);
  if (cachedStoragePromise) {
    return cachedStoragePromise;
  }

  cachedStoragePromise = Promise.all([getFirebaseApp(config), import('firebase/storage')])
    .then(([app, { getStorage }]) => getStorage(app))
    .catch((error: unknown) => {
      cachedStoragePromise = null;
      throw error;
    });

  return cachedStoragePromise;
}

export function getFirebaseFirestore(config: FirebaseWebConfig): Promise<Firestore> {
  ensureConfigScope(config);
  if (cachedFirestorePromise) {
    return cachedFirestorePromise;
  }

  cachedFirestorePromise = Promise.all([getFirebaseApp(config), import('firebase/firestore')])
    .then(([app, firestoreModule]) => {
      try {
        return firestoreModule.initializeFirestore(app, {
          localCache: firestoreModule.persistentLocalCache({
            tabManager: firestoreModule.persistentMultipleTabManager(),
          }),
        });
      } catch {
        return firestoreModule.getFirestore(app);
      }
    })
    .catch((error: unknown) => {
      cachedFirestorePromise = null;
      throw error;
    });

  return cachedFirestorePromise;
}

export function getFirebaseFunctions(
  config: FirebaseWebConfig,
  region = 'southamerica-east1',
): Promise<Functions> {
  ensureConfigScope(config);
  const existing = cachedFunctionsPromises.get(region);
  if (existing) {
    return existing;
  }

  const promise = Promise.all([getFirebaseApp(config), import('firebase/functions')])
    .then(([app, { getFunctions }]) => getFunctions(app, region))
    .catch((error: unknown) => {
      cachedFunctionsPromises.delete(region);
      throw error;
    });

  cachedFunctionsPromises.set(region, promise);
  return promise;
}

export async function getFirebaseServices(config: FirebaseWebConfig): Promise<FirebaseServices> {
  const [app, db, storage] = await Promise.all([
    getFirebaseApp(config),
    getFirebaseFirestore(config),
    getFirebaseStorage(config),
  ]);
  return { app, db, storage };
}
