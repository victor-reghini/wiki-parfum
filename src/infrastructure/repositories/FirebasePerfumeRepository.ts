import type { Perfume } from '../../domain/entities/Perfume';
import type {
  CatalogInitialLoadResult,
  CatalogSnapshotMeta,
  IPerfumeRepository,
} from '../../domain/repositories/PerfumeRepository';
import { getFirebaseFirestore, getFirebaseStorage } from '../firebase/firebaseClient';
import {
  buildFirebaseStoragePublicUrl,
  DEFAULT_FIREBASE_BOOTSTRAP_PATH,
  DEFAULT_FIREBASE_INDEX_PATH,
  mapPerfumeImagesToFirebaseStorage,
  type FirebaseWebConfig,
} from '../firebase/firebaseConfig';
import { fetchPerfumeDocumentViaRest } from '../firebase/firestoreRestClient';
import {
  computeCatalogMetadataLists,
  decodeCatalogBootstrap,
  decodeCompactCatalogIndex,
  isPerfumeRecord,
  type CatalogBootstrapPayload,
  type DecodedCompactCatalog,
} from './catalogIndexCodec';

export interface CompactIndexFetchResult {
  readonly decoded: DecodedCompactCatalog;
  readonly rawText?: string;
}

export interface FirebaseCatalogDataSource {
  fetchBootstrap?(): Promise<CatalogBootstrapPayload | null>;
  fetchCompactIndex?(): Promise<CompactIndexFetchResult | null>;
  fetchCatalogBundle(): Promise<readonly Perfume[] | null>;
  fetchAllFromFirestore(): Promise<readonly Perfume[]>;
  fetchByIdFromFirestore(id: string): Promise<Perfume | null>;
}

export interface CachedCatalogEntry {
  readonly perfumes: readonly Perfume[];
  readonly isFresh: boolean;
  readonly meta?: CatalogSnapshotMeta;
}

export interface CatalogBundleCache {
  read(): Promise<CachedCatalogEntry | null>;
  write(perfumes: readonly Perfume[]): Promise<void>;
  writeRaw?(rawText: string): Promise<void>;
}

const CATALOG_CACHE_NAME = 'wiki-parfum-catalog-v56';
const LEGACY_CACHE_NAMES = [
  ...Array.from({ length: 55 }, (_, idx) => `wiki-parfum-catalog-v${idx + 1}`),
] as const;
const CATALOG_FRESH_TTL_MS = 5 * 60 * 1000;
const CATALOG_MAX_STALE_MS = 7 * 24 * 60 * 60 * 1000;
const CACHED_AT_HEADER = 'X-Cached-At';

let legacyCachesCleared = false;

function scheduleIdleTask(task: () => void): void {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (window as Window & { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(task);
    return;
  }
  setTimeout(task, 0);
}

async function clearLegacyCaches(): Promise<void> {
  if (legacyCachesCleared || typeof caches === 'undefined') return;
  legacyCachesCleared = true;
  await Promise.all(
    LEGACY_CACHE_NAMES.map((legacyName) => caches.delete(legacyName).catch(() => false)),
  );
}

export class BrowserCatalogBundleCache implements CatalogBundleCache {
  private readonly cacheKey: string;

  constructor(
    private readonly storageBucket: string,
    catalogStoragePath: string,
  ) {
    this.cacheKey = `https://cache.wiki-parfum.local/${encodeURIComponent(
      storageBucket,
    )}/${encodeURIComponent(catalogStoragePath)}`;
  }

  async read(): Promise<CachedCatalogEntry | null> {
    try {
      if (typeof caches === 'undefined') {
        return null;
      }

      scheduleIdleTask(() => {
        void clearLegacyCaches();
      });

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
      const isFresh = age <= CATALOG_FRESH_TTL_MS;

      const compact = decodeCompactCatalogIndex(payload, this.storageBucket);
      if (compact) {
        return {
          perfumes: compact.perfumes,
          isFresh,
          meta: {
            totalCount: compact.totalCount,
            brands: compact.brands,
            lines: compact.lines,
            popularNotes: compact.popularNotes,
            isComplete: true,
          },
        };
      }

      const perfumes = parseCatalogBundlePayload(payload);
      if (!perfumes) {
        return null;
      }

      return {
        perfumes,
        isFresh,
      };
    } catch {
      return null;
    }
  }

  async writeRaw(rawText: string): Promise<void> {
    if (typeof caches === 'undefined' || !rawText) {
      return;
    }

    scheduleIdleTask(() => {
      void (async () => {
        try {
          await clearLegacyCaches();
          const cache = await caches.open(CATALOG_CACHE_NAME);
          const response = new Response(rawText, {
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              [CACHED_AT_HEADER]: String(Date.now()),
            },
          });
          await cache.put(this.cacheKey, response);
        } catch {
          // Ignore Cache API quota or private-browsing restrictions.
        }
      })();
    });
  }

  async write(perfumes: readonly Perfume[]): Promise<void> {
    if (typeof caches === 'undefined' || perfumes.length === 0) {
      return;
    }

    scheduleIdleTask(() => {
      void (async () => {
        try {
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
      })();
    });
  }
}

const NOOP_BUNDLE_CACHE: CatalogBundleCache = {
  read: async () => null,
  write: async () => undefined,
};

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
    if (perfume.isDetailHydrated === false) {
      return true;
    }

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
  private bootstrapResult: CatalogInitialLoadResult | null = null;
  private catalogMeta: CatalogSnapshotMeta | null = null;
  private pendingInitialLoad: Promise<CatalogInitialLoadResult> | null = null;
  private pendingLoad: Promise<readonly Perfume[]> | null = null;
  private backgroundRefresh: Promise<void> | null = null;
  private readonly hydratedById = new Map<string, Perfume>();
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

  getMetadata(): CatalogSnapshotMeta | null {
    return this.catalogMeta;
  }

  private notifyListeners(perfumes: readonly Perfume[]): void {
    for (const listener of this.listeners) {
      listener(perfumes);
    }
  }

  applyCatalogUpdate(
    perfumes: readonly Perfume[],
    mutatedPerfume?: Perfume,
    deletedId?: string,
  ): void {
    if (mutatedPerfume) {
      this.hydratedById.set(mutatedPerfume.id, mutatedPerfume);
    }
    if (deletedId) {
      this.hydratedById.delete(deletedId);
    }
    const merged = this.mergeHydratedRecords(perfumes);
    this.cachedPerfumes = merged;
    this.catalogMeta = this.buildMetaFromPerfumes(merged, true);
    this.bootstrapResult = { perfumes: merged.slice(0, 24), meta: this.catalogMeta };
    this.notifyListeners(merged);
    void this.bundleCache.write(merged);
  }

  private buildMetaFromPerfumes(
    perfumes: readonly Perfume[],
    isComplete: boolean,
  ): CatalogSnapshotMeta {
    const { brands, lines, popularNotes } = computeCatalogMetadataLists(perfumes);
    return {
      totalCount: perfumes.length,
      brands,
      lines,
      popularNotes,
      isComplete,
    };
  }

  private mergeHydratedRecords(perfumes: readonly Perfume[]): readonly Perfume[] {
    if (this.hydratedById.size === 0) {
      return perfumes;
    }
    let changed = false;
    const merged = perfumes.map((perfume) => {
      const hydrated = this.hydratedById.get(perfume.id);
      if (hydrated) {
        changed = true;
        return hydrated;
      }
      return perfume;
    });
    return changed ? merged : perfumes;
  }

  async loadInitial(): Promise<CatalogInitialLoadResult> {
    if (this.cachedPerfumes !== null) {
      const meta = this.catalogMeta ?? this.buildMetaFromPerfumes(this.cachedPerfumes, true);
      this.catalogMeta = meta;
      return { perfumes: this.cachedPerfumes, meta };
    }

    if (this.bootstrapResult !== null) {
      return this.bootstrapResult;
    }

    if (this.pendingInitialLoad !== null) {
      return this.pendingInitialLoad;
    }

    this.pendingInitialLoad = this.resolveInitial().finally(() => {
      this.pendingInitialLoad = null;
    });
    return this.pendingInitialLoad;
  }

  async loadFull(): Promise<readonly Perfume[]> {
    return this.findAll();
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
    const hydratedHit = this.hydratedById.get(id);
    if (hydratedHit) {
      return hydratedHit;
    }

    if (this.cachedPerfumes !== null) {
      const inFull = this.cachedPerfumes.find((perfume) => perfume.id === id);
      if (inFull && inFull.isDetailHydrated !== false) {
        return inFull;
      }
    }

    if (this.bootstrapResult !== null) {
      const inBoot = this.bootstrapResult.perfumes.find((perfume) => perfume.id === id);
      if (inBoot && inBoot.isDetailHydrated !== false) {
        return inBoot;
      }
    }

    try {
      const fromDoc = await this.dataSource.fetchByIdFromFirestore(id);
      if (fromDoc) {
        this.hydratedById.set(id, fromDoc);
        if (this.cachedPerfumes !== null) {
          this.cachedPerfumes = this.mergeHydratedRecords(this.cachedPerfumes);
        }
        return fromDoc;
      }
    } catch {
      // Fall through to full catalog resolution (Storage index/bundle or local fallback).
    }

    const all = await this.findAll();
    return all.find((perfume) => perfume.id === id) ?? null;
  }

  private async resolveInitial(): Promise<CatalogInitialLoadResult> {
    const cached = await this.bundleCache.read();
    if (cached && cached.perfumes.length > 0) {
      const normalized = this.mergeHydratedRecords(
        await normalizeCatalogRecommendations(cached.perfumes),
      );
      this.cachedPerfumes = normalized;
      const meta = cached.meta ?? this.buildMetaFromPerfumes(normalized, true);
      this.catalogMeta = meta;
      if (!cached.isFresh) {
        void this.refreshBundleInBackground();
      }
      return { perfumes: normalized, meta };
    }

    try {
      const bootstrap = await this.dataSource.fetchBootstrap?.();
      if (bootstrap && bootstrap.perfumes.length > 0) {
        for (const perfume of bootstrap.perfumes) {
          if (perfume.isDetailHydrated !== false) {
            this.hydratedById.set(perfume.id, perfume);
          }
        }
        const meta: CatalogSnapshotMeta = {
          totalCount: bootstrap.totalCount,
          brands: bootstrap.brands,
          lines: bootstrap.lines,
          popularNotes: bootstrap.popularNotes,
          isComplete: false,
        };
        this.catalogMeta = meta;
        this.bootstrapResult = { perfumes: bootstrap.perfumes, meta };
        return this.bootstrapResult;
      }
    } catch {
      // Fall through to full catalog load when bootstrap asset is unavailable.
    }

    const full = await this.findAll();
    const meta = this.catalogMeta ?? this.buildMetaFromPerfumes(full, true);
    this.catalogMeta = meta;
    return { perfumes: full, meta };
  }

  private async refreshBundleInBackground(): Promise<void> {
    if (this.backgroundRefresh !== null) {
      return this.backgroundRefresh;
    }

    this.backgroundRefresh = (async () => {
      try {
        const compactResult = await this.dataSource.fetchCompactIndex?.();
        if (compactResult && compactResult.decoded.perfumes.length > 0) {
          const merged = this.mergeHydratedRecords(compactResult.decoded.perfumes);
          this.cachedPerfumes = merged;
          this.catalogMeta = {
            totalCount: compactResult.decoded.totalCount,
            brands: compactResult.decoded.brands,
            lines: compactResult.decoded.lines,
            popularNotes: compactResult.decoded.popularNotes,
            isComplete: true,
          };
          this.notifyListeners(merged);
          if (compactResult.rawText && this.bundleCache.writeRaw) {
            await this.bundleCache.writeRaw(compactResult.rawText);
          } else {
            await this.bundleCache.write(merged);
          }
          return;
        }

        const freshBundle = await this.dataSource.fetchCatalogBundle();
        if (freshBundle && freshBundle.length > 0) {
          const normalized = await normalizeCatalogRecommendations(freshBundle);
          this.cachedPerfumes = normalized;
          this.catalogMeta = this.buildMetaFromPerfumes(normalized, true);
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
      const normalized = this.mergeHydratedRecords(
        await normalizeCatalogRecommendations(cached.perfumes),
      );
      this.cachedPerfumes = normalized;
      this.catalogMeta = cached.meta ?? this.buildMetaFromPerfumes(normalized, true);
      if (!cached.isFresh) {
        void this.refreshBundleInBackground();
      }
      return normalized;
    }

    try {
      const compactResult = await this.dataSource.fetchCompactIndex?.();
      if (compactResult && compactResult.decoded.perfumes.length > 0) {
        const merged = this.mergeHydratedRecords(compactResult.decoded.perfumes);
        this.cachedPerfumes = merged;
        this.catalogMeta = {
          totalCount: compactResult.decoded.totalCount,
          brands: compactResult.decoded.brands,
          lines: compactResult.decoded.lines,
          popularNotes: compactResult.decoded.popularNotes,
          isComplete: true,
        };
        if (compactResult.rawText && this.bundleCache.writeRaw) {
          void this.bundleCache.writeRaw(compactResult.rawText);
        } else {
          void this.bundleCache.write(merged);
        }
        return merged;
      }
    } catch {
      // Fallback to full JSON bundle when compact index is unavailable.
    }

    try {
      const bundle = await this.dataSource.fetchCatalogBundle();
      if (bundle && bundle.length > 0) {
        const normalized = await normalizeCatalogRecommendations(bundle);
        this.cachedPerfumes = normalized;
        this.catalogMeta = this.buildMetaFromPerfumes(normalized, true);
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
        this.catalogMeta = this.buildMetaFromPerfumes(normalized, true);
        void this.bundleCache.write(normalized);
        return normalized;
      }
    } catch {
      // Fallback to bundled static catalog when offline or unreachable.
    }

    const fallback = await normalizeCatalogRecommendations(await this.loadFallbackCatalog());
    this.cachedPerfumes = fallback;
    this.catalogMeta = this.buildMetaFromPerfumes(fallback, true);
    return fallback;
  }
}

export function createFirebasePerfumeRepository(
  config: FirebaseWebConfig,
): FirebasePerfumeRepository {
  const dataSource: FirebaseCatalogDataSource = {
    async fetchBootstrap(): Promise<CatalogBootstrapPayload | null> {
      const bootstrapUrl = buildFirebaseStoragePublicUrl(
        config.storageBucket,
        DEFAULT_FIREBASE_BOOTSTRAP_PATH,
      );
      const response = await fetch(bootstrapUrl);
      if (!response.ok) {
        return null;
      }
      const payload: unknown = await response.json();
      return decodeCatalogBootstrap(payload);
    },

    async fetchCompactIndex(): Promise<CompactIndexFetchResult | null> {
      const indexUrl = buildFirebaseStoragePublicUrl(
        config.storageBucket,
        DEFAULT_FIREBASE_INDEX_PATH,
      );
      const response = await fetch(indexUrl);
      if (!response.ok) {
        return null;
      }
      const rawText = await response.text();
      const payload: unknown = JSON.parse(rawText);
      const decoded = decodeCompactCatalogIndex(payload, config.storageBucket);
      if (!decoded) {
        return null;
      }
      return { decoded, rawText };
    },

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
      try {
        const viaRest = await fetchPerfumeDocumentViaRest(config.projectId, id);
        if (viaRest) {
          return viaRest;
        }
      } catch {
        // Fall back to Firestore SDK when REST fails.
      }

      const db = await getFirebaseFirestore(config);
      const { doc, getDoc } = await import('firebase/firestore');
      const snap = await getDoc(doc(db, 'perfumes', id));
      if (!snap.exists()) {
        return null;
      }
      const data = snap.data();
      return isPerfumeRecord(data) ? { ...data, isDetailHydrated: true } : null;
    },
  };

  return new FirebasePerfumeRepository(
    dataSource,
    createDefaultFallbackLoader(config.storageBucket),
    new BrowserCatalogBundleCache(config.storageBucket, DEFAULT_FIREBASE_INDEX_PATH),
  );
}
