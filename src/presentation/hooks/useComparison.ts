import { useCallback, useState } from 'react';
import type { AppDependencies } from '../../infrastructure/di/container';

export function useComparison(dependencies: AppDependencies) {
  const [comparisonIds, setComparisonIds] = useState<readonly string[]>(() =>
    dependencies.manageComparison.load(),
  );

  const togglePerfume = useCallback(
    (perfumeId: string) => {
      const result = dependencies.manageComparison.toggle(comparisonIds, perfumeId);
      setComparisonIds(result.ids);
      return result.status;
    },
    [comparisonIds, dependencies.manageComparison],
  );

  const clearComparison = useCallback(() => {
    setComparisonIds(dependencies.manageComparison.clear());
  }, [dependencies.manageComparison]);

  return {
    comparisonIds,
    togglePerfume,
    clearComparison,
  };
}
