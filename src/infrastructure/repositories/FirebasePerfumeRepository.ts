import type { Perfume } from '../../domain/entities/Perfume';
import type { IPerfumeRepository } from '../../domain/repositories/PerfumeRepository';
import { getFirebaseFirestore, getFirebaseStorage } from '../firebase/firebaseClient';
import {
  buildFirebaseStoragePublicUrl,
  mapPerfumeImagesToFirebaseStorage,
  type FirebaseWebConfig,
} from '../firebase/firebaseConfig';

export interface FirebaseCatalogDataSource {
  fetchCatalogBundle(): Promise<readonly Perfume[] | null>;
  fetchAllFromFirestore(): Promise<readonly Perfume[]>;
  fetchByIdFromFirestore(id: string): Promise<Perfume | null>;
}

export interface CachedCatalogEntry {
  readonly perfumes: readonly Perfume[];
  readonly isFresh: boolean;
}

export interface CatalogBundleCache {
  read(): Promise<CachedCatalogEntry | null>;
  write(perfumes: readonly Perfume[]): Promise<void>;
}

const CATALOG_CACHE_NAME = 'wiki-parfum-catalog-v54';
const LEGACY_CACHE_NAMES = [
  'wiki-parfum-catalog-v1',
  'wiki-parfum-catalog-v2',
  'wiki-parfum-catalog-v3',
  'wiki-parfum-catalog-v4',
  'wiki-parfum-catalog-v5',
  'wiki-parfum-catalog-v6',
  'wiki-parfum-catalog-v7',
  'wiki-parfum-catalog-v8',
  'wiki-parfum-catalog-v9',
  'wiki-parfum-catalog-v10',
  'wiki-parfum-catalog-v11',
  'wiki-parfum-catalog-v12',
  'wiki-parfum-catalog-v13',
  'wiki-parfum-catalog-v14',
  'wiki-parfum-catalog-v15',
  'wiki-parfum-catalog-v16',
  'wiki-parfum-catalog-v17',
  'wiki-parfum-catalog-v18',
  'wiki-parfum-catalog-v19',
  'wiki-parfum-catalog-v20',
  'wiki-parfum-catalog-v21',
  'wiki-parfum-catalog-v22',
  'wiki-parfum-catalog-v23',
  'wiki-parfum-catalog-v24',
  'wiki-parfum-catalog-v25',
  'wiki-parfum-catalog-v26',
  'wiki-parfum-catalog-v27',
  'wiki-parfum-catalog-v28',
  'wiki-parfum-catalog-v29',
  'wiki-parfum-catalog-v30',
  'wiki-parfum-catalog-v31',
  'wiki-parfum-catalog-v32',
  'wiki-parfum-catalog-v33',
  'wiki-parfum-catalog-v34',
  'wiki-parfum-catalog-v35',
  'wiki-parfum-catalog-v36',
  'wiki-parfum-catalog-v37',
  'wiki-parfum-catalog-v38',
  'wiki-parfum-catalog-v39',
  'wiki-parfum-catalog-v40',
  'wiki-parfum-catalog-v41',
  'wiki-parfum-catalog-v42',
  'wiki-parfum-catalog-v43',
  'wiki-parfum-catalog-v44',
  'wiki-parfum-catalog-v45',
  'wiki-parfum-catalog-v46',
  'wiki-parfum-catalog-v47',
  'wiki-parfum-catalog-v48',
  'wiki-parfum-catalog-v49',
  'wiki-parfum-catalog-v50',
  'wiki-parfum-catalog-v51',
  'wiki-parfum-catalog-v52',
  'wiki-parfum-catalog-v53',
] as const;
const CATALOG_FRESH_TTL_MS = 5 * 60 * 1000;
const CATALOG_MAX_STALE_MS = 7 * 24 * 60 * 60 * 1000;
const CACHED_AT_HEADER = 'X-Cached-At';

async function clearLegacyCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  await Promise.all(
    LEGACY_CACHE_NAMES.map((legacyName) => caches.delete(legacyName).catch(() => false)),
  );
}

export class BrowserCatalogBundleCache implements CatalogBundleCache {
  private readonly cacheKey: string;

  constructor(storageBucket: string, catalogStoragePath: string) {
    this.cacheKey = `https://cache.wiki-parfum.local/${encodeURIComponent(
      storageBucket,
    )}/${encodeURIComponent(catalogStoragePath)}`;
  }

  async read(): Promise<CachedCatalogEntry | null> {
    try {
      if (typeof caches === 'undefined') {
        return null;
      }

      void clearLegacyCaches();

      const cache = await caches.open(CATALOG_CACHE_NAME);
      const response = await cache.match(this.cacheKey);
      if (!response) {
        return null;
      }

      const cachedAtRaw = response.headers.get(CACHED_AT_HEADER);
      const cachedAt = cachedAtRaw ? Number(cachedAtRaw) : 0;
      const age = Number.isFinite(cachedAt) && cachedAt > 0 ? Date.now() - cachedAt : Infinity;

      if (age > CATALOG_MAX_STALE_MS) {
        await cache.delete(this.cacheKey);
        return null;
      }

      const payload: unknown = await response.json();
      const perfumes = parseCatalogBundlePayload(payload);
      if (!perfumes) {
        return null;
      }

      return {
        perfumes,
        isFresh: age <= CATALOG_FRESH_TTL_MS,
      };
    } catch {
      return null;
    }
  }

  async write(perfumes: readonly Perfume[]): Promise<void> {
    try {
      if (typeof caches === 'undefined' || perfumes.length === 0) {
        return;
      }

      await clearLegacyCaches();
      const cache = await caches.open(CATALOG_CACHE_NAME);
      const response = new Response(JSON.stringify({ perfumes }), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          [CACHED_AT_HEADER]: String(Date.now()),
        },
      });
      await cache.put(this.cacheKey, response);
    } catch {
      // Ignore Cache API quota or private-browsing restrictions.
    }
  }
}

const NOOP_BUNDLE_CACHE: CatalogBundleCache = {
  read: async () => null,
  write: async () => undefined,
};

function isPerfumeRecord(value: unknown): value is Perfume {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === 'string' &&
    typeof candidate.brand === 'string' &&
    Array.isArray(candidate.accords) &&
    candidate.pyramid !== null &&
    typeof candidate.pyramid === 'object'
  );
}

export function parseCatalogBundlePayload(payload: unknown): readonly Perfume[] | null {
  let rawItems: unknown = payload;
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    rawItems = (payload as Record<string, unknown>).perfumes;
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return null;
  }

  const valid = rawItems.filter(isPerfumeRecord);
  return valid.length > 0 ? valid : null;
}

function hasCompleteRecommendations(
  perfumes: readonly Perfume[],
  minSimilares = 2,
  minInspirados = 1,
): boolean {
  return perfumes.every((perfume) => {
    const { similares, inspirados } = perfume.buyingGuide;
    if (similares.length < minSimilares || inspirados.length < minInspirados) {
      return false;
    }

    const similarIds = new Set<string>();
    for (const sim of similares) {
      if (sim.linkedPerfumeId === perfume.id) return false;
      if (sim.linkedPerfumeId) similarIds.add(sim.linkedPerfumeId);
    }

    for (const insp of inspirados) {
      if (insp.linkedPerfumeId === perfume.id) return false;
      if (insp.linkedPerfumeId && similarIds.has(insp.linkedPerfumeId)) return false;
    }

    return true;
  });
}

async function normalizeCatalogRecommendations(
  perfumes: readonly Perfume[],
): Promise<readonly Perfume[]> {
  if (hasCompleteRecommendations(perfumes)) {
    return perfumes;
  }

  const { ensureCatalogRecommendations } = await import(
    '../../domain/services/similarPerfumesResolver'
  );
  return ensureCatalogRecommendations(perfumes);
}

function createDefaultFallbackLoader(
  storageBucket?: string | null,
): () => Promise<readonly Perfume[]> {
  return () =>
    import('../data/perfumesCatalog').then((module) =>
      mapPerfumeImagesToFirebaseStorage(module.PERFUMES_CATALOG, storageBucket),
    );
}

export class FirebasePerfumeRepository implements IPerfumeRepository {
  private cachedPerfumes: readonly Perfume[] | null = null;
  private pendingLoad: Promise<readonly Perfume[]> | null = null;
  private backgroundRefresh: Promise<void> | null = null;
  private readonly listeners = new Set<(perfumes: readonly Perfume[]) => void>();

  constructor(
    private readonly dataSource: FirebaseCatalogDataSource,
    private readonly loadFallbackCatalog: () => Promise<readonly Perfume[]> = createDefaultFallbackLoader(),
    private readonly bundleCache: CatalogBundleCache = NOOP_BUNDLE_CACHE,
  ) {}

  subscribe(listener: (perfumes: readonly Perfume[]) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(perfumes: readonly Perfume[]): void {
    for (const listener of this.listeners) {
      listener(perfumes);
    }
  }

  async findAll(): Promise<readonly Perfume[]> {
    if (this.cachedPerfumes !== null) {
      return this.cachedPerfumes;
    }

    if (this.pendingLoad !== null) {
      return this.pendingLoad;
    }

    this.pendingLoad = this.resolveCatalog().finally(() => {
      this.pendingLoad = null;
    });
    return this.pendingLoad;
  }

  async findById(id: string): Promise<Perfume | null> {
    if (this.cachedPerfumes !== null) {
      return this.cachedPerfumes.find((perfume) => perfume.id === id) ?? null;
    }

    try {
      const fromDoc = await this.dataSource.fetchByIdFromFirestore(id);
      if (fromDoc) {
        return fromDoc;
      }
    } catch {
      // Fall through to full catalog resolution (Storage bundle or local fallback).
    }

    const all = await this.findAll();
    return all.find((perfume) => perfume.id === id) ?? null;
  }

  private async refreshBundleInBackground(): Promise<void> {
    if (this.backgroundRefresh !== null) {
      return this.backgroundRefresh;
    }

    this.backgroundRefresh = (async () => {
      try {
        const freshBundle = await this.dataSource.fetchCatalogBundle();
        if (freshBundle && freshBundle.length > 0) {
          const normalized = await normalizeCatalogRecommendations(freshBundle);
          this.cachedPerfumes = normalized;
          this.notifyListeners(normalized);
          await this.bundleCache.write(normalized);
        }
      } catch {
        // Keep stale cached catalog silently when offline or unreachable.
      } finally {
        this.backgroundRefresh = null;
      }
    })();

    return this.backgroundRefresh;
  }

  private async resolveCatalog(): Promise<readonly Perfume[]> {
    const cached = await this.bundleCache.read();
    if (cached && cached.perfumes.length > 0) {
      const normalized = await normalizeCatalogRecommendations(cached.perfumes);
      this.cachedPerfumes = normalized;
      if (!cached.isFresh) {
        void this.refreshBundleInBackground();
      }
      return normalized;
    }

    try {
      const bundle = await this.dataSource.fetchCatalogBundle();
      if (bundle && bundle.length > 0) {
        const normalized = await normalizeCatalogRecommendations(bundle);
        this.cachedPerfumes = normalized;
        void this.bundleCache.write(normalized);
        return normalized;
      }
    } catch {
      // Fallback to Firestore collection query when bundle is unavailable.
    }

    try {
      const firestoreItems = await this.dataSource.fetchAllFromFirestore();
      if (firestoreItems.length > 0) {
        const normalized = await normalizeCatalogRecommendations(firestoreItems);
        this.cachedPerfumes = normalized;
        void this.bundleCache.write(normalized);
        return normalized;
      }
    } catch {
      // Fallback to bundled static catalog when offline or unreachable.
    }

    const fallback = await normalizeCatalogRecommendations(await this.loadFallbackCatalog());
    this.cachedPerfumes = fallback;
    return fallback;
  }
}

export function createFirebasePerfumeRepository(
  config: FirebaseWebConfig,
): FirebasePerfumeRepository {
  const dataSource: FirebaseCatalogDataSource = {
    async fetchCatalogBundle(): Promise<readonly Perfume[] | null> {
      const publicUrl = buildFirebaseStoragePublicUrl(
        config.storageBucket,
        config.catalogStoragePath,
      );

      try {
        const directResponse = await fetch(publicUrl);
        if (directResponse.ok) {
          const payload: unknown = await directResponse.json();
          const parsed = parseCatalogBundlePayload(payload);
          if (parsed) {
            return parsed;
          }
        }
      } catch {
        // Fall through to SDK getDownloadURL when direct REST fetch fails.
      }

      const storage = await getFirebaseStorage(config);
      const { getDownloadURL, ref } = await import('firebase/storage');
      const url = await getDownloadURL(ref(storage, config.catalogStoragePath));
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload: unknown = await response.json();
      return parseCatalogBundlePayload(payload);
    },

    async fetchAllFromFirestore(): Promise<readonly Perfume[]> {
      const db = await getFirebaseFirestore(config);
      const { collection, getDocs } = await import('firebase/firestore');
      const snapshot = await getDocs(collection(db, 'perfumes'));
      const items: Perfume[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (isPerfumeRecord(data)) {
          items.push(data);
        }
      });
      return items;
    },

    async fetchByIdFromFirestore(id: string): Promise<Perfume | null> {
      const db = await getFirebaseFirestore(config);
      const { doc, getDoc } = await import('firebase/firestore');
      const snap = await getDoc(doc(db, 'perfumes', id));
      if (!snap.exists()) {
        return null;
      }
      const data = snap.data();
      return isPerfumeRecord(data) ? data : null;
    },
  };

  return new FirebasePerfumeRepository(
    dataSource,
    createDefaultFallbackLoader(config.storageBucket),
    new BrowserCatalogBundleCache(config.storageBucket, config.catalogStoragePath),
  );
}
