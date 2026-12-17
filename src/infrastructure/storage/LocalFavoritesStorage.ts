import type { IFavoritesStorage } from '../../domain/repositories/FavoritesStorage';

const STORAGE_KEY = 'wiki-parfum:favorite-ids';

export class LocalFavoritesStorage implements IFavoritesStorage {
  loadIds(): readonly string[] {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const validIds = parsed.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      );
      return Array.from(new Set(validIds));
    } catch {
      return [];
    }
  }

  saveIds(ids: readonly string[]): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Ignora indisponibilidade ou cota excedida do localStorage
    }
  }
}
