// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG_FILTER_SNAPSHOT } from '../../domain/repositories/CatalogFilterStorage';
import {
  CATALOG_FILTER_STORAGE_KEY,
  LocalCatalogFilterStorage,
} from './LocalCatalogFilterStorage';

describe('LocalCatalogFilterStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns null when storage is empty, malformed, or contains an inactive snapshot', () => {
    const storage = new LocalCatalogFilterStorage();

    expect(storage.load()).toBeNull();

    window.localStorage.setItem(CATALOG_FILTER_STORAGE_KEY, '{invalid-json');
    expect(storage.load()).toBeNull();

    window.localStorage.setItem(
      CATALOG_FILTER_STORAGE_KEY,
      JSON.stringify(DEFAULT_CATALOG_FILTER_SNAPSHOT),
    );
    expect(storage.load()).toBeNull();
  });

  it('saves, sanitizes, and restores active catalog filter sessions', () => {
    const storage = new LocalCatalogFilterStorage();

    window.localStorage.setItem(
      CATALOG_FILTER_STORAGE_KEY,
      JSON.stringify({
        searchQuery: 'sauvage',
        categoryFilter: 'Invalida',
        originFilter: 'Internacional',
        audienceFilter: 'Infantil',
        brandFilter: 'todas',
        lineFilter: 'Sauvage',
        concentrationFilter: 'EDP',
        occasionFilter: 'Noite',
        priceRangeFilter: '$$',
        sortBy: 'preco-asc',
        accordFilters: [
          { name: 'cítrico', intensity: 140 },
          { name: 'cítrico', intensity: 50 },
          { name: 'inexistente', intensity: 80 },
          { name: 'amadeirado', intensity: 3 },
        ],
        noteFilters: ['  Bergamota ', 'bergamota', '', 123, 'Baunilha'],
        basedOnPerfumeLabel: '  Dior Sauvage  ',
      }),
    );

    const loaded = storage.load();
    expect(loaded).toEqual({
      searchQuery: 'sauvage',
      categoryFilter: 'todos',
      originFilter: 'Internacional',
      audienceFilter: 'Infantil',
      brandFilter: 'todas',
      lineFilter: 'todas',
      concentrationFilter: 'EDP',
      occasionFilter: 'Noite',
      priceRangeFilter: '$$',
      recommendationFilter: false,
      sortBy: 'preco-asc',
      accordFilters: [
        { name: 'cítrico', intensity: 100 },
        { name: 'amadeirado', intensity: 10 },
      ],
      noteFilters: ['Bergamota', 'Baunilha'],
      basedOnPerfumeLabel: 'Dior Sauvage',
    });

    const invalidPriceAndSort = {
      ...DEFAULT_CATALOG_FILTER_SNAPSHOT,
      priceRangeFilter: 'Faixa inventada',
      sortBy: 'afinidade',
    };
    window.localStorage.setItem(CATALOG_FILTER_STORAGE_KEY, JSON.stringify(invalidPriceAndSort));
    expect(storage.load()).toBeNull();

    const customSnapshot = {
      ...DEFAULT_CATALOG_FILTER_SNAPSHOT,
      brandFilter: 'O Boticário',
      lineFilter: 'Malbec',
      accordFilters: [{ name: 'amadeirado' as const, intensity: 80 }],
      noteFilters: ['Patchouli'],
    };
    storage.save(customSnapshot);
    expect(storage.load()).toEqual(customSnapshot);

    const noteOnlySnapshot = {
      ...DEFAULT_CATALOG_FILTER_SNAPSHOT,
      noteFilters: ['Lavanda'],
    };
    storage.save(noteOnlySnapshot);
    expect(storage.load()).toEqual(noteOnlySnapshot);

    const recSnapshot = {
      ...DEFAULT_CATALOG_FILTER_SNAPSHOT,
      recommendationFilter: true,
      sortBy: 'recomendacao' as const,
    };
    storage.save(recSnapshot);
    expect(storage.load()).toEqual(recSnapshot);

    // Migrates legacy BRL filter labels cleanly into $ - $$$$$ tiers
    window.localStorage.setItem(
      CATALOG_FILTER_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_CATALOG_FILTER_SNAPSHOT,
        priceRangeFilter: 'R$ 151 a R$ 300',
      }),
    );
    expect(storage.load()?.priceRangeFilter).toBe('$$');
  });

  it('clears persisted storage when saving an inactive default snapshot', () => {
    const storage = new LocalCatalogFilterStorage();

    storage.save({
      ...DEFAULT_CATALOG_FILTER_SNAPSHOT,
      originFilter: 'Nacional',
    });
    expect(window.localStorage.getItem(CATALOG_FILTER_STORAGE_KEY)).not.toBeNull();

    storage.save(DEFAULT_CATALOG_FILTER_SNAPSHOT);
    expect(window.localStorage.getItem(CATALOG_FILTER_STORAGE_KEY)).toBeNull();
    expect(storage.load()).toBeNull();
  });
});
