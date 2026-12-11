import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIREBASE_CATALOG_PATH,
  resolveFirebaseWebConfig,
} from './firebaseConfig';

const VALID_ENV = {
  VITE_DATA_SOURCE: 'firebase',
  VITE_FIREBASE_API_KEY: '  test-api-key  ',
  VITE_FIREBASE_AUTH_DOMAIN: 'wiki-parfum.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'wiki-parfum',
  VITE_FIREBASE_STORAGE_BUCKET: 'wiki-parfum.firebasestorage.app',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '1234567890',
  VITE_FIREBASE_APP_ID: '1:1234567890:web:abcdef',
};

describe('resolveFirebaseWebConfig', () => {
  it('returns null when VITE_DATA_SOURCE is unset or static', () => {
    expect(resolveFirebaseWebConfig({})).toBeNull();
    expect(resolveFirebaseWebConfig({ ...VALID_ENV, VITE_DATA_SOURCE: 'static' })).toBeNull();
    expect(resolveFirebaseWebConfig({ ...VALID_ENV, VITE_DATA_SOURCE: '' })).toBeNull();
  });

  it('returns null when VITE_DATA_SOURCE is firebase but any required key is missing or blank', () => {
    expect(
      resolveFirebaseWebConfig({
        ...VALID_ENV,
        VITE_FIREBASE_API_KEY: '   ',
      }),
    ).toBeNull();

    const { VITE_FIREBASE_PROJECT_ID: _removed, ...withoutProjectId } = VALID_ENV;
    expect(resolveFirebaseWebConfig(withoutProjectId)).toBeNull();
  });

  it('returns trimmed FirebaseWebConfig with default or custom catalog path', () => {
    expect(resolveFirebaseWebConfig(VALID_ENV)).toEqual({
      apiKey: 'test-api-key',
      authDomain: 'wiki-parfum.firebaseapp.com',
      projectId: 'wiki-parfum',
      storageBucket: 'wiki-parfum.firebasestorage.app',
      messagingSenderId: '1234567890',
      appId: '1:1234567890:web:abcdef',
      catalogStoragePath: DEFAULT_FIREBASE_CATALOG_PATH,
    });

    expect(
      resolveFirebaseWebConfig({
        ...VALID_ENV,
        VITE_DATA_SOURCE: ' FIREBASE ',
        VITE_FIREBASE_CATALOG_PATH: '  catalog/perfumes.v2.json  ',
      }),
    ).toEqual({
      apiKey: 'test-api-key',
      authDomain: 'wiki-parfum.firebaseapp.com',
      projectId: 'wiki-parfum',
      storageBucket: 'wiki-parfum.firebasestorage.app',
      messagingSenderId: '1234567890',
      appId: '1:1234567890:web:abcdef',
      catalogStoragePath: 'catalog/perfumes.v2.json',
    });
  });
});
