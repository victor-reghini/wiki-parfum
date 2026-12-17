import { useCallback, useMemo, useRef, useState } from 'react';
import type { AppDependencies } from '../../infrastructure/di/container';

export function useFavorites(dependencies: AppDependencies) {
  const [favoriteIds, setFavoriteIds] = useState<readonly string[]>(() =>
    dependencies.manageFavorites.load(),
  );
  const favoriteIdsRef = useRef(favoriteIds);
  favoriteIdsRef.current = favoriteIds;

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const toggleFavorite = useCallback(
    (perfumeId: string) => {
      const result = dependencies.manageFavorites.toggle(favoriteIdsRef.current, perfumeId);
      favoriteIdsRef.current = result.ids;
      setFavoriteIds(result.ids);
      return result.status;
    },
    [dependencies.manageFavorites],
  );

  const replaceFavorites = useCallback(
    (ids: readonly string[]) => {
      const next = dependencies.manageFavorites.replace(ids);
      favoriteIdsRef.current = next;
      setFavoriteIds(next);
      return next;
    },
    [dependencies.manageFavorites],
  );

  const clearFavorites = useCallback(() => {
    const cleared = dependencies.manageFavorites.clear();
    favoriteIdsRef.current = cleared;
    setFavoriteIds(cleared);
  }, [dependencies.manageFavorites]);

  return {
    favoriteIds,
    favoriteIdSet,
    toggleFavorite,
    replaceFavorites,
    clearFavorites,
  };
}
