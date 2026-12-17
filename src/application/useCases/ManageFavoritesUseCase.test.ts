// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalFavoritesStorage } from '../../infrastructure/storage/LocalFavoritesStorage';
import { ManageFavoritesUseCase } from './ManageFavoritesUseCase';

describe('ManageFavoritesUseCase & LocalFavoritesStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists unlimited favorite perfumes across reloads, deduplicates, and clears cleanly', () => {
    const storage = new LocalFavoritesStorage();
    const useCase = new ManageFavoritesUseCase(storage);

    expect(useCase.load()).toEqual([]);

    const r1 = useCase.toggle([], 'malbec-tradicional');
    expect(r1.status).toBe('added');
    expect(r1.ids).toEqual(['malbec-tradicional']);

    const r2 = useCase.toggle(r1.ids, 'bleu-de-chanel-edp');
    const r3 = useCase.toggle(r2.ids, 'olympea-edp');
    const r4 = useCase.toggle(r3.ids, 'sauvage-edp');
    expect(r4.status).toBe('added');
    expect(r4.ids).toEqual([
      'sauvage-edp',
      'olympea-edp',
      'bleu-de-chanel-edp',
      'malbec-tradicional',
    ]);

    const reloaded = new ManageFavoritesUseCase(new LocalFavoritesStorage()).load();
    expect(reloaded).toEqual(r4.ids);

    const removed = useCase.toggle(reloaded, 'olympea-edp');
    expect(removed.status).toBe('removed');
    expect(removed.ids).toEqual(['sauvage-edp', 'bleu-de-chanel-edp', 'malbec-tradicional']);

    window.localStorage.setItem(
      'wiki-parfum:favorite-ids',
      JSON.stringify(['sauvage-edp', 'sauvage-edp', '', 123, 'malbec-tradicional']),
    );
    expect(new LocalFavoritesStorage().loadIds()).toEqual([
      'sauvage-edp',
      'malbec-tradicional',
    ]);

    expect(useCase.clear()).toEqual([]);
    expect(new LocalFavoritesStorage().loadIds()).toEqual([]);
  });
});
