import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore';
import type { FirebaseStorage } from 'firebase/storage';
import type { FirebaseWebConfig } from './firebaseConfig';

export interface FirebaseServices {
  readonly app: FirebaseApp;
  readonly db: Firestore;
  readonly storage: FirebaseStorage;
}

let cachedServicesPromise: Promise<FirebaseServices> | null = null;
let cachedConfigKey: string | null = null;

async function initializeFirebaseServices(
  config: FirebaseWebConfig,
): Promise<FirebaseServices> {
  const [{ getApps, initializeApp }, firestoreModule, { getStorage }] = await Promise.all([
    import('firebase/app'),
    import('firebase/firestore'),
    import('firebase/storage'),
  ]);

  const existingApps = getApps();
  const app =
    existingApps.length > 0
      ? existingApps[0]
      : initializeApp({
          apiKey: config.apiKey,
          authDomain: config.authDomain,
          projectId: config.projectId,
          storageBucket: config.storageBucket,
          messagingSenderId: config.messagingSenderId,
          appId: config.appId,
        });

  let db: Firestore;
  try {
    db = firestoreModule.initializeFirestore(app, {
      localCache: firestoreModule.persistentLocalCache({
        tabManager: firestoreModule.persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = firestoreModule.getFirestore(app);
  }

  const storage = getStorage(app);
  return { app, db, storage };
}

export function getFirebaseServices(config: FirebaseWebConfig): Promise<FirebaseServices> {
  const configKey = `${config.projectId}:${config.apiKey}:${config.storageBucket}`;
  if (cachedServicesPromise && cachedConfigKey === configKey) {
    return cachedServicesPromise;
  }

  cachedConfigKey = configKey;
  cachedServicesPromise = initializeFirebaseServices(config).catch((error: unknown) => {
    cachedServicesPromise = null;
    cachedConfigKey = null;
    throw error;
  });
  return cachedServicesPromise;
}
