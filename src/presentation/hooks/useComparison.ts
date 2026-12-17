import { useCallback, useRef, useState } from 'react';
import type { AppDependencies } from '../../infrastructure/di/container';

export function useComparison(dependencies: AppDependencies) {
  const [comparisonIds, setComparisonIds] = useState<readonly string[]>(() =>
    dependencies.manageComparison.load(),
  );
  const comparisonIdsRef = useRef(comparisonIds);
  comparisonIdsRef.current = comparisonIds;

  const togglePerfume = useCallback(
    (perfumeId: string) => {
      const result = dependencies.manageComparison.toggle(comparisonIdsRef.current, perfumeId);
      comparisonIdsRef.current = result.ids;
      setComparisonIds(result.ids);
      return result.status;
    },
    [dependencies.manageComparison],
  );

  const replaceComparison = useCallback(
    (ids: readonly string[]) => {
      const next = dependencies.manageComparison.replace(ids);
      comparisonIdsRef.current = next;
      setComparisonIds(next);
      return next;
    },
    [dependencies.manageComparison],
  );

  const clearComparison = useCallback(() => {
    const cleared = dependencies.manageComparison.clear();
    comparisonIdsRef.current = cleared;
    setComparisonIds(cleared);
  }, [dependencies.manageComparison]);

  return {
    comparisonIds,
    togglePerfume,
    replaceComparison,
    clearComparison,
  };
}
