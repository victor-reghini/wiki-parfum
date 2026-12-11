import { describe, expect, it, vi } from 'vitest';
import type { Perfume } from '../../domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../data/perfumesCatalog';
import {
  FirebasePerfumeRepository,
  parseCatalogBundlePayload,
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
});
