import type { PerfumeRatingValue, PerfumeRatingsMap } from '../../domain/entities/Rating';
import type { IRatingsStorage } from '../../domain/repositories/RatingsStorage';

export const RATINGS_STORAGE_KEY = 'wiki-parfum:perfume-ratings-v1';

const VALID_RATINGS = new Set<PerfumeRatingValue>(['dislike', 'like', 'love']);

export class LocalRatingsStorage implements IRatingsStorage {
  load(): PerfumeRatingsMap {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {};
    }

    try {
      const raw = window.localStorage.getItem(RATINGS_STORAGE_KEY);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {};
      }

      const result: Record<string, PerfumeRatingValue> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        const trimmedKey = key.trim();
        if (
          trimmedKey.length > 0 &&
          typeof value === 'string' &&
          VALID_RATINGS.has(value as PerfumeRatingValue)
        ) {
          result[trimmedKey] = value as PerfumeRatingValue;
        }
      }
      return result;
    } catch {
      return {};
    }
  }

  save(ratings: PerfumeRatingsMap): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }

    try {
      const entries = Object.entries(ratings);
      if (entries.length === 0) {
        window.localStorage.removeItem(RATINGS_STORAGE_KEY);
        return;
      }
      window.localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratings));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }
}
