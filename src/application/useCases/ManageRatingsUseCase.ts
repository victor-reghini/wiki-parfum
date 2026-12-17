import type { PerfumeRatingValue, PerfumeRatingsMap } from '../../domain/entities/Rating';
import type { IRatingsStorage } from '../../domain/repositories/RatingsStorage';

export interface RatePerfumeResult {
  readonly ratings: PerfumeRatingsMap;
  readonly activeRating: PerfumeRatingValue | null;
}

export class ManageRatingsUseCase {
  constructor(private readonly storage: IRatingsStorage) {}

  load(): PerfumeRatingsMap {
    return this.storage.load();
  }

  rate(
    current: PerfumeRatingsMap,
    perfumeId: string,
    rating: PerfumeRatingValue,
  ): RatePerfumeResult {
    const next: Record<string, PerfumeRatingValue> = { ...current };

    if (next[perfumeId] === rating) {
      delete next[perfumeId];
      this.storage.save(next);
      return { ratings: next, activeRating: null };
    }

    next[perfumeId] = rating;
    this.storage.save(next);
    return { ratings: next, activeRating: rating };
  }

  replace(ratings: PerfumeRatingsMap): PerfumeRatingsMap {
    const next: Record<string, PerfumeRatingValue> = { ...ratings };
    this.storage.save(next);
    return next;
  }

  clear(): PerfumeRatingsMap {
    this.storage.save({});
    return {};
  }
}
