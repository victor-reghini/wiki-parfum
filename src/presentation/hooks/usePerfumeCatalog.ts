import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AccordName,
  AccordWeight,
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
  const [brandFilter, setBrandFilterState] = useState<'todas' | string>('todas');
  const [lineFilter, setLineFilter] = useState<'todas' | string>('todas');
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

  const setBrandFilter = useCallback((brand: 'todas' | string) => {
    setBrandFilterState(brand);
    setLineFilter('todas');
  }, []);

  const availableBrands = useMemo(() => {
    const unique = new Set(perfumes.map((perfume) => perfume.brand));
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [perfumes]);

  const availableLines = useMemo(() => {
    const scoped =
      brandFilter === 'todas'
        ? perfumes
        : perfumes.filter((perfume) => perfume.brand === brandFilter);
    const unique = new Set(
      scoped
        .map((perfume) => perfume.line)
        .filter((line): line is string => Boolean(line && line.trim().length > 0)),
    );
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [perfumes, brandFilter]);

  const rankedPerfumes = useMemo(
    () =>
      dependencies.rankPerfumes.execute(perfumes, {
        searchQuery,
        category: categoryFilter,
        origin: originFilter,
        brand: brandFilter,
        line: lineFilter,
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
      lineFilter,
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
    setBrandFilterState('todas');
    setLineFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter('todas');
    setSearchQuery('');
    setBasedOnPerfumeLabel(null);
  }, []);

  const applyAccordWeights = useCallback((accords: readonly AccordWeight[], label: string) => {
    setAccordFilters(
      accords.slice(0, 5).map((accord) => ({
        name: accord.name,
        intensity: accord.pct,
      })),
    );
    setBasedOnPerfumeLabel(label);
    setCategoryFilter('todos');
    setOriginFilter('todas');
    setBrandFilterState('todas');
    setLineFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter('todas');
    setSearchQuery('');
  }, []);

  const loadFromPerfume = useCallback(
    (perfume: Perfume) => {
      applyAccordWeights(perfume.accords, `${perfume.name} (${perfume.brand})`);
    },
    [applyAccordWeights],
  );

  return {
    perfumes,
    rankedPerfumes,
    availableBrands,
    availableLines,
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
    lineFilter,
    setLineFilter,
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
    applyAccordWeights,
  };
}
