import type { Perfume } from '../../domain/entities/Perfume';

export const DEFAULT_FIREBASE_CATALOG_PATH = 'catalog/perfumes.v1.json';
export const DEFAULT_FIREBASE_BOOTSTRAP_PATH = 'catalog/bootstrap.v1.json';
export const DEFAULT_FIREBASE_INDEX_PATH = 'catalog/index.v1.json';
const LOCAL_PERFUME_IMAGE_PREFIX = '/images/perfumes/';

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

export function buildFirebaseStoragePublicUrl(
  storageBucket: string,
  objectPath: string,
): string {
  return `https://firebasestorage.googleapis.com/v0/b/${storageBucket}/o/${encodeURIComponent(
    objectPath,
  )}?alt=media`;
}

export function resolveFirebaseStorageBucket(
  env: Record<string, string | undefined>,
): string | null {
  return readRequiredEnv(env, 'VITE_FIREBASE_STORAGE_BUCKET');
}

export function mapPerfumeImagesToFirebaseStorage(
  perfumes: readonly Perfume[],
  storageBucket: string | null | undefined,
): readonly Perfume[] {
  const bucket = storageBucket?.trim();
  if (!bucket) {
    return perfumes;
  }

  return perfumes.map((perfume) => {
    if (!perfume.imageUrl.startsWith(LOCAL_PERFUME_IMAGE_PREFIX)) {
      return perfume;
    }
    return {
      ...perfume,
      imageUrl: buildFirebaseStoragePublicUrl(bucket, `perfumes/${perfume.id}.webp`),
    };
  });
}

export function resolveFirebaseWebConfig(
  env: Record<string, string | undefined>,
): FirebaseWebConfig | null {
  const source = env.VITE_DATA_SOURCE?.trim().toLowerCase();
  if (source !== 'firebase') {
    return null;
  }

  return resolveFirebaseAuthConfig(env);
}

export function resolveFirebaseAuthConfig(
  env: Record<string, string | undefined>,
): FirebaseWebConfig | null {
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
