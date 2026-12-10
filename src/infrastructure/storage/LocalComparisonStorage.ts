import type { IComparisonStorage } from '../../domain/repositories/ComparisonStorage';

const STORAGE_KEY = 'wiki-parfum:comparison-ids';
const LEGACY_STORAGE_KEY = 'atelier-olfativo:comparison-ids';

export class LocalComparisonStorage implements IComparisonStorage {
  loadIds(): readonly string[] {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      return [];
    }
  }

  saveIds(ids: readonly string[]): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }
}
