import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AccordName,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../domain/entities/Perfume';
import type { AccordFilter } from '../../domain/services/CompatibilityScorer';
import type { AppDependencies } from '../../infrastructure/di/container';

const INITIAL_ACCORD_FILTERS: readonly AccordFilter[] = [
  { name: 'cítrico', intensity: 85 },
  { name: 'baunilha', intensity: 75 },
  { name: 'aromático', intensity: 60 },
];

export type AsyncStatus = 'loading' | 'ready' | 'error';

export function usePerfumeCatalog(dependencies: AppDependencies) {
  const [perfumes, setPerfumes] = useState<readonly Perfume[]>([]);
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'todos' | PerfumeCategory>('todos');
  const [originFilter, setOriginFilter] = useState<'todas' | PerfumeOrigin>('todas');
  const [brandFilter, setBrandFilter] = useState<'todas' | string>('todas');
  const [concentrationFilter, setConcentrationFilter] =
    useState<'todas' | ConcentrationType>('todas');
  const [occasionFilter, setOccasionFilter] = useState<'todas' | string>('todas');
  const [accordFilters, setAccordFilters] = useState<readonly AccordFilter[]>(INITIAL_ACCORD_FILTERS);
  const [basedOnPerfumeLabel, setBasedOnPerfumeLabel] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);
    try {
      const items = await dependencies.getCatalog.execute();
      setPerfumes(items);
      setStatus('ready');
    } catch {
      setErrorMessage('Não foi possível carregar o catálogo de perfumes agora.');
      setStatus('error');
    }
  }, [dependencies.getCatalog]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const availableBrands = useMemo(() => {
    const unique = new Set(perfumes.map((perfume) => perfume.brand));
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [perfumes]);

  const rankedPerfumes = useMemo(
    () =>
      dependencies.rankPerfumes.execute(perfumes, {
        searchQuery,
        category: categoryFilter,
        origin: originFilter,
        brand: brandFilter,
        concentrationType: concentrationFilter,
        occasion: occasionFilter,
        accordFilters,
      }),
    [
      dependencies.rankPerfumes,
      perfumes,
      searchQuery,
      categoryFilter,
      originFilter,
      brandFilter,
      concentrationFilter,
      occasionFilter,
      accordFilters,
    ],
  );

  const updateAccordIntensity = useCallback((name: AccordName, intensity: number) => {
    setAccordFilters((prev) =>
      prev.map((filter) => (filter.name === name ? { ...filter, intensity } : filter)),
    );
    setBasedOnPerfumeLabel(null);
  }, []);

  const addAccordFilter = useCallback((name: AccordName) => {
    setAccordFilters((prev) => {
      if (prev.some((filter) => filter.name === name)) return prev;
      return [...prev, { name, intensity: 70 }];
    });
    setBasedOnPerfumeLabel(null);
  }, []);

  const removeAccordFilter = useCallback((name: AccordName) => {
    setAccordFilters((prev) => prev.filter((filter) => filter.name !== name));
    setBasedOnPerfumeLabel(null);
  }, []);

  const clearAllFilters = useCallback(() => {
    setAccordFilters([]);
    setCategoryFilter('todos');
    setOriginFilter('todas');
    setBrandFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter('todas');
    setSearchQuery('');
    setBasedOnPerfumeLabel(null);
  }, []);

  const loadFromPerfume = useCallback((perfume: Perfume) => {
    setAccordFilters(
      perfume.accords.slice(0, 5).map((accord) => ({
        name: accord.name,
        intensity: accord.pct,
      })),
    );
    setBasedOnPerfumeLabel(`${perfume.name} (${perfume.brand})`);
    setCategoryFilter('todos');
    setOriginFilter('todas');
    setBrandFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter('todas');
    setSearchQuery('');
  }, []);

  return {
    perfumes,
    rankedPerfumes,
    availableBrands,
    status,
    errorMessage,
    retryLoad: loadCatalog,
    searchQuery,
    setSearchQuery,
    categoryFilter,
    setCategoryFilter,
    originFilter,
    setOriginFilter,
    brandFilter,
    setBrandFilter,
    concentrationFilter,
    setConcentrationFilter,
    occasionFilter,
    setOccasionFilter,
    accordFilters,
    basedOnPerfumeLabel,
    clearBasedOnLabel: () => setBasedOnPerfumeLabel(null),
    updateAccordIntensity,
    addAccordFilter,
    removeAccordFilter,
    clearAllFilters,
    loadFromPerfume,
  };
}
