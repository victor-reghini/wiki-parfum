import { describe, expect, it } from 'vitest';
import { PERFUMES_CATALOG } from '../data/perfumesCatalog';
import {
  buildFirebaseStoragePublicUrl,
  DEFAULT_FIREBASE_CATALOG_PATH,
  mapPerfumeImagesToFirebaseStorage,
  resolveFirebaseStorageBucket,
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

  it('builds public Storage URLs, resolves bucket independently, and maps local image URLs to Storage WebPs', () => {
    expect(
      buildFirebaseStoragePublicUrl('wiki-parfum.firebasestorage.app', 'catalog/perfumes.v1.json'),
    ).toBe(
      'https://firebasestorage.googleapis.com/v0/b/wiki-parfum.firebasestorage.app/o/catalog%2Fperfumes.v1.json?alt=media',
    );

    expect(resolveFirebaseStorageBucket({})).toBeNull();
    expect(resolveFirebaseStorageBucket({ VITE_FIREBASE_STORAGE_BUCKET: '  my-bucket  ' })).toBe(
      'my-bucket',
    );

    const sample = PERFUMES_CATALOG[0];
    const untouched = mapPerfumeImagesToFirebaseStorage([sample], null);
    expect(untouched[0].imageUrl).toBe(sample.imageUrl);

    const mapped = mapPerfumeImagesToFirebaseStorage(
      [
        sample,
        {
          ...sample,
          id: 'custom-remote',
          imageUrl: 'https://cdn.example.com/custom.webp',
        },
      ],
      'wiki-parfum.firebasestorage.app',
    );
    expect(mapped[0].imageUrl).toBe(
      `https://firebasestorage.googleapis.com/v0/b/wiki-parfum.firebasestorage.app/o/perfumes%2F${sample.id}.webp?alt=media`,
    );
    expect(mapped[1].imageUrl).toBe('https://cdn.example.com/custom.webp');
  });
});
