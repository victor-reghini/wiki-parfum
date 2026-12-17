import { useCallback, useMemo, useRef, useState } from 'react';
import type { PerfumeRatingValue, PerfumeRatingsMap } from '../../domain/entities/Rating';
import type { AppDependencies } from '../../infrastructure/di/container';

export interface RatingStats {
  readonly totalCount: number;
  readonly loveCount: number;
  readonly likeCount: number;
  readonly dislikeCount: number;
}

export function usePerfumeRatings(dependencies: AppDependencies) {
  const [ratings, setRatings] = useState<PerfumeRatingsMap>(() =>
    dependencies.manageRatings.load(),
  );
  const ratingsRef = useRef(ratings);
  ratingsRef.current = ratings;

  const ratePerfume = useCallback(
    (perfumeId: string, rating: PerfumeRatingValue): PerfumeRatingValue | null => {
      const result = dependencies.manageRatings.rate(ratingsRef.current, perfumeId, rating);
      ratingsRef.current = result.ratings;
      setRatings(result.ratings);
      return result.activeRating;
    },
    [dependencies.manageRatings],
  );

  const replaceRatings = useCallback(
    (nextRatings: PerfumeRatingsMap) => {
      const replaced = dependencies.manageRatings.replace(nextRatings);
      ratingsRef.current = replaced;
      setRatings(replaced);
      return replaced;
    },
    [dependencies.manageRatings],
  );

  const clearRatings = useCallback(() => {
    const cleared = dependencies.manageRatings.clear();
    ratingsRef.current = cleared;
    setRatings(cleared);
  }, [dependencies.manageRatings]);

  const ratingStats = useMemo<RatingStats>(() => {
    let loveCount = 0;
    let likeCount = 0;
    let dislikeCount = 0;

    for (const value of Object.values(ratings)) {
      if (value === 'love') loveCount += 1;
      else if (value === 'like') likeCount += 1;
      else if (value === 'dislike') dislikeCount += 1;
    }

    return {
      totalCount: loveCount + likeCount + dislikeCount,
      loveCount,
      likeCount,
      dislikeCount,
    };
  }, [ratings]);

  return {
    ratings,
    ratingStats,
    ratePerfume,
    replaceRatings,
    clearRatings,
  };
}
