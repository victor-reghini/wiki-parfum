export const DEFAULT_FIREBASE_CATALOG_PATH = 'catalog/perfumes.v1.json';

export interface FirebaseWebConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  readonly storageBucket: string;
  readonly messagingSenderId: string;
  readonly appId: string;
  readonly catalogStoragePath: string;
}

function readRequiredEnv(
  env: Record<string, string | undefined>,
  key: string,
): string | null {
  const value = env[key]?.trim();
  return value && value.length > 0 ? value : null;
}

export function resolveFirebaseWebConfig(
  env: Record<string, string | undefined>,
): FirebaseWebConfig | null {
  const source = env.VITE_DATA_SOURCE?.trim().toLowerCase();
  if (source !== 'firebase') {
    return null;
  }

  const apiKey = readRequiredEnv(env, 'VITE_FIREBASE_API_KEY');
  const authDomain = readRequiredEnv(env, 'VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = readRequiredEnv(env, 'VITE_FIREBASE_PROJECT_ID');
  const storageBucket = readRequiredEnv(env, 'VITE_FIREBASE_STORAGE_BUCKET');
  const messagingSenderId = readRequiredEnv(env, 'VITE_FIREBASE_MESSAGING_SENDER_ID');
  const appId = readRequiredEnv(env, 'VITE_FIREBASE_APP_ID');

  if (
    !apiKey ||
    !authDomain ||
    !projectId ||
    !storageBucket ||
    !messagingSenderId ||
    !appId
  ) {
    return null;
  }

  const catalogStoragePath =
    env.VITE_FIREBASE_CATALOG_PATH?.trim() || DEFAULT_FIREBASE_CATALOG_PATH;

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    catalogStoragePath,
  };
}
