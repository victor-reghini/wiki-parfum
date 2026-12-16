import { describe, expect, it, vi } from 'vitest';
import type { Perfume } from '../../domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../data/perfumesCatalog';
import {
  encodeCatalogBootstrap,
  encodeCompactCatalogIndex,
  decodeCompactCatalogIndex,
} from './catalogIndexCodec';
import {
  FirebasePerfumeRepository,
  parseCatalogBundlePayload,
  type CatalogBundleCache,
  type FirebaseCatalogDataSource,
} from './FirebasePerfumeRepository';

const SAMPLE_PERFUME: Perfume = PERFUMES_CATALOG[0];
const SECOND_PERFUME: Perfume = PERFUMES_CATALOG[1];

describe('parseCatalogBundlePayload', () => {
  it('accepts either wrapped { perfumes } bundle object or bare Perfume[] arrays', () => {
    expect(parseCatalogBundlePayload({ perfumes: [SAMPLE_PERFUME] })).toEqual([SAMPLE_PERFUME]);
    expect(parseCatalogBundlePayload([SAMPLE_PERFUME, SECOND_PERFUME])).toEqual([
      SAMPLE_PERFUME,
      SECOND_PERFUME,
    ]);
    expect(parseCatalogBundlePayload({ perfumes: [] })).toBeNull();
    expect(parseCatalogBundlePayload('invalid')).toBeNull();
  });
});

describe('FirebasePerfumeRepository', () => {
  it('loads from the Storage JSON bundle once and serves subsequent calls from memory cache', async () => {
    const dataSource: FirebaseCatalogDataSource = {
      fetchCatalogBundle: vi.fn().mockResolvedValue([SAMPLE_PERFUME, SECOND_PERFUME]),
      fetchAllFromFirestore: vi.fn(),
      fetchByIdFromFirestore: vi.fn(),
    };
    const fallbackLoader = vi.fn();

    const repo = new FirebasePerfumeRepository(dataSource, fallbackLoader);

    const [first, concurrent] = await Promise.all([repo.findAll(), repo.findAll()]);
    const third = await repo.findAll();
    const foundById = await repo.findById(SECOND_PERFUME.id);

    expect(first).toHaveLength(2);
    expect(concurrent).toBe(first);
    expect(third).toBe(first);
    expect(foundById?.id).toBe(SECOND_PERFUME.id);
    expect(dataSource.fetchCatalogBundle).toHaveBeenCalledTimes(1);
    expect(dataSource.fetchAllFromFirestore).not.toHaveBeenCalled();
    expect(dataSource.fetchByIdFromFirestore).not.toHaveBeenCalled();
    expect(fallbackLoader).not.toHaveBeenCalled();
  });

  it('falls back to Firestore when the Storage bundle fails or returns empty', async () => {
    const dataSource: FirebaseCatalogDataSource = {
      fetchCatalogBundle: vi.fn().mockRejectedValue(new Error('Bundle unavailable')),
      fetchAllFromFirestore: vi.fn().mockResolvedValue([SAMPLE_PERFUME]),
      fetchByIdFromFirestore: vi.fn(),
    };
    const fallbackLoader = vi.fn();

    const repo = new FirebasePerfumeRepository(dataSource, fallbackLoader);
    const items = await repo.findAll();

    expect(items).toEqual([SAMPLE_PERFUME]);
    expect(dataSource.fetchCatalogBundle).toHaveBeenCalledTimes(1);
    expect(dataSource.fetchAllFromFirestore).toHaveBeenCalledTimes(1);
    expect(fallbackLoader).not.toHaveBeenCalled();
  });

  it('falls back gracefully to the bundled static catalog when both Storage and Firestore fail', async () => {
    const dataSource: FirebaseCatalogDataSource = {
      fetchCatalogBundle: vi.fn().mockResolvedValue(null),
      fetchAllFromFirestore: vi.fn().mockRejectedValue(new Error('Offline')),
      fetchByIdFromFirestore: vi.fn().mockRejectedValue(new Error('Offline')),
    };
    const fallbackLoader = vi.fn().mockResolvedValue([SAMPLE_PERFUME, SECOND_PERFUME]);

    const repo = new FirebasePerfumeRepository(dataSource, fallbackLoader);

    const byId = await repo.findById(SECOND_PERFUME.id);
    expect(byId?.id).toBe(SECOND_PERFUME.id);
    expect(dataSource.fetchByIdFromFirestore).toHaveBeenCalledWith(SECOND_PERFUME.id);
    expect(fallbackLoader).toHaveBeenCalledTimes(1);
  });

  it('reads single documents directly from Firestore when cache is cold', async () => {
    const dataSource: FirebaseCatalogDataSource = {
      fetchCatalogBundle: vi.fn(),
      fetchAllFromFirestore: vi.fn(),
      fetchByIdFromFirestore: vi.fn().mockResolvedValue(SAMPLE_PERFUME),
    };

    const repo = new FirebasePerfumeRepository(dataSource);
    const item = await repo.findById(SAMPLE_PERFUME.id);

    expect(item?.id).toBe(SAMPLE_PERFUME.id);
    expect(dataSource.fetchByIdFromFirestore).toHaveBeenCalledWith(SAMPLE_PERFUME.id);
    expect(dataSource.fetchCatalogBundle).not.toHaveBeenCalled();
  });

  it('serves fresh cached catalog immediately without hitting network, and refreshes stale cache in background', async () => {
    const freshDataSource: FirebaseCatalogDataSource = {
      fetchCatalogBundle: vi.fn(),
      fetchAllFromFirestore: vi.fn(),
      fetchByIdFromFirestore: vi.fn(),
    };
    const freshCache: CatalogBundleCache = {
      read: vi.fn().mockResolvedValue({ perfumes: [SAMPLE_PERFUME], isFresh: true }),
      write: vi.fn().mockResolvedValue(undefined),
    };

    const freshRepo = new FirebasePerfumeRepository(freshDataSource, vi.fn(), freshCache);
    const freshResult = await freshRepo.findAll();
    expect(freshResult).toEqual([SAMPLE_PERFUME]);
    expect(freshDataSource.fetchCatalogBundle).not.toHaveBeenCalled();

    const staleDataSource: FirebaseCatalogDataSource = {
      fetchCatalogBundle: vi.fn().mockResolvedValue([SAMPLE_PERFUME, SECOND_PERFUME]),
      fetchAllFromFirestore: vi.fn(),
      fetchByIdFromFirestore: vi.fn(),
    };
    const staleCache: CatalogBundleCache = {
      read: vi.fn().mockResolvedValue({ perfumes: [SAMPLE_PERFUME], isFresh: false }),
      write: vi.fn().mockResolvedValue(undefined),
    };

    const staleRepo = new FirebasePerfumeRepository(staleDataSource, vi.fn(), staleCache);
    const subscriber = vi.fn();
    const unsubscribe = staleRepo.subscribe(subscriber);
    const immediateResult = await staleRepo.findAll();
    expect(immediateResult).toEqual([SAMPLE_PERFUME]);

    await vi.waitFor(() => {
      expect(staleDataSource.fetchCatalogBundle).toHaveBeenCalledTimes(1);
      expect(staleCache.write).toHaveBeenCalledWith([SAMPLE_PERFUME, SECOND_PERFUME]);
      expect(subscriber).toHaveBeenCalledWith([SAMPLE_PERFUME, SECOND_PERFUME]);
    });
    unsubscribe();
    expect(await staleRepo.findAll()).toEqual([SAMPLE_PERFUME, SECOND_PERFUME]);

    const legacyPerfumes = PERFUMES_CATALOG.filter((item) => item.audience === 'Feminino')
      .slice(0, 6)
      .map((item) => ({
        ...item,
        buyingGuide: { ...item.buyingGuide, similares: [], inspirados: [] },
      }));
    const legacyCache: CatalogBundleCache = {
      read: vi.fn().mockResolvedValue({ perfumes: legacyPerfumes, isFresh: true }),
      write: vi.fn().mockResolvedValue(undefined),
    };
    const legacyRepo = new FirebasePerfumeRepository(
      {
        fetchCatalogBundle: vi.fn(),
        fetchAllFromFirestore: vi.fn(),
        fetchByIdFromFirestore: vi.fn(),
      },
      vi.fn(),
      legacyCache,
    );
    const healedCatalog = await legacyRepo.findAll();
    expect(
      healedCatalog.every(
        (item) => item.buyingGuide.similares.length >= 2 && item.buyingGuide.inspirados.length >= 1,
      ),
    ).toBe(true);

    const coldDataSource: FirebaseCatalogDataSource = {
      fetchCatalogBundle: vi.fn().mockResolvedValue([SECOND_PERFUME]),
      fetchAllFromFirestore: vi.fn(),
      fetchByIdFromFirestore: vi.fn(),
    };
    const coldCache: CatalogBundleCache = {
      read: vi.fn().mockResolvedValue(null),
      write: vi.fn().mockResolvedValue(undefined),
    };
    const coldRepo = new FirebasePerfumeRepository(coldDataSource, vi.fn(), coldCache);
    expect(await coldRepo.findAll()).toEqual([SECOND_PERFUME]);
    expect(coldCache.write).toHaveBeenCalledWith([SECOND_PERFUME]);
  });

  it('supports two-stage loadInitial bootstrap followed by on-demand loadFull compact index and raw caching', async () => {
    const subset = PERFUMES_CATALOG.slice(0, 30);
    const bootstrapPayload = encodeCatalogBootstrap(subset, {
      version: 'boot-1',
      updatedAt: '2026-12-16T00:00:00.000Z',
    });
    const compactEncoded = encodeCompactCatalogIndex(subset, {
      version: 'idx-1',
      updatedAt: '2026-12-16T00:00:00.000Z',
      storageBucket: 'wiki-parfum-br.firebasestorage.app',
    });
    const compactRaw = JSON.stringify(compactEncoded);
    const decoded = decodeCompactCatalogIndex(compactEncoded)!;

    const dataSource: FirebaseCatalogDataSource = {
      fetchBootstrap: vi.fn().mockResolvedValue(bootstrapPayload),
      fetchCompactIndex: vi.fn().mockResolvedValue({ decoded, rawText: compactRaw }),
      fetchCatalogBundle: vi.fn(),
      fetchAllFromFirestore: vi.fn(),
      fetchByIdFromFirestore: vi.fn(),
    };
    const cache: CatalogBundleCache = {
      read: vi.fn().mockResolvedValue(null),
      write: vi.fn().mockResolvedValue(undefined),
      writeRaw: vi.fn().mockResolvedValue(undefined),
    };

    const repo = new FirebasePerfumeRepository(dataSource, vi.fn(), cache);

    const initial = await repo.loadInitial();
    expect(initial.perfumes).toHaveLength(24);
    expect(initial.meta.totalCount).toBe(30);
    expect(initial.meta.isComplete).toBe(false);
    expect(dataSource.fetchBootstrap).toHaveBeenCalledTimes(1);
    expect(dataSource.fetchCompactIndex).not.toHaveBeenCalled();

    const full = await repo.loadFull();
    expect(full).toHaveLength(30);
    expect(repo.getMetadata()?.isComplete).toBe(true);
    expect(dataSource.fetchCompactIndex).toHaveBeenCalledTimes(1);
    expect(cache.writeRaw).toHaveBeenCalledWith(compactRaw);
    expect(dataSource.fetchCatalogBundle).not.toHaveBeenCalled();
  });
});
