import type { Perfume } from '../../domain/entities/Perfume';
import type { IPerfumeRepository } from '../../domain/repositories/PerfumeRepository';
import { getFirebaseServices } from '../firebase/firebaseClient';
import type { FirebaseWebConfig } from '../firebase/firebaseConfig';

export interface FirebaseCatalogDataSource {
  fetchCatalogBundle(): Promise<readonly Perfume[] | null>;
  fetchAllFromFirestore(): Promise<readonly Perfume[]>;
  fetchByIdFromFirestore(id: string): Promise<Perfume | null>;
}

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

const defaultFallbackLoader = (): Promise<readonly Perfume[]> =>
  import('../data/perfumesCatalog').then((module) => module.PERFUMES_CATALOG);

export class FirebasePerfumeRepository implements IPerfumeRepository {
  private cachedPerfumes: readonly Perfume[] | null = null;
  private pendingLoad: Promise<readonly Perfume[]> | null = null;

  constructor(
    private readonly dataSource: FirebaseCatalogDataSource,
    private readonly loadFallbackCatalog: () => Promise<readonly Perfume[]> = defaultFallbackLoader,
  ) {}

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

  private async resolveCatalog(): Promise<readonly Perfume[]> {
    try {
      const bundle = await this.dataSource.fetchCatalogBundle();
      if (bundle && bundle.length > 0) {
        this.cachedPerfumes = bundle;
        return bundle;
      }
    } catch {
      // Fallback to Firestore collection query when bundle is unavailable.
    }

    try {
      const firestoreItems = await this.dataSource.fetchAllFromFirestore();
      if (firestoreItems.length > 0) {
        this.cachedPerfumes = firestoreItems;
        return firestoreItems;
      }
    } catch {
      // Fallback to bundled static catalog when offline or unreachable.
    }

    const fallback = await this.loadFallbackCatalog();
    this.cachedPerfumes = fallback;
    return fallback;
  }
}

export function createFirebasePerfumeRepository(
  config: FirebaseWebConfig,
): FirebasePerfumeRepository {
  const dataSource: FirebaseCatalogDataSource = {
    async fetchCatalogBundle(): Promise<readonly Perfume[] | null> {
      const { storage } = await getFirebaseServices(config);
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
      const { db } = await getFirebaseServices(config);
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
      const { db } = await getFirebaseServices(config);
      const { doc, getDoc } = await import('firebase/firestore');
      const snap = await getDoc(doc(db, 'perfumes', id));
      if (!snap.exists()) {
        return null;
      }
      const data = snap.data();
      return isPerfumeRecord(data) ? data : null;
    },
  };

  return new FirebasePerfumeRepository(dataSource);
}
