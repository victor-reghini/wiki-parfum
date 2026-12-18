import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { CatalogSortOption } from '../../application/useCases/RankPerfumesUseCase';
import type {
  AccordName,
  AccordWeight,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../domain/entities/Perfume';
import type { PerfumeRatingsMap } from '../../domain/entities/Rating';
import {
  DEFAULT_CATALOG_FILTER_SNAPSHOT,
  hasActiveCatalogFilters,
  hasNonDefaultCatalogSort,
  type CatalogFilterSnapshot,
} from '../../domain/repositories/CatalogFilterStorage';
import type { CatalogSnapshotMeta } from '../../domain/repositories/PerfumeRepository';
import type { AccordFilter } from '../../domain/services/CompatibilityScorer';
import type { AudienceFilter } from '../../domain/services/audienceFilterUtils';
import {
  extractCatalogNotes,
  getUniquePerfumeNotes,
  normalizeNoteText,
} from '../../domain/services/noteFilterUtils';
import type { PriceRangeFilter } from '../../domain/services/perfumePriceUtils';
import { buildRatingTasteProfile } from '../../domain/services/RatingRecommendationScorer';
import type { AppDependencies } from '../../infrastructure/di/container';

export type AsyncStatus = 'loading' | 'ready' | 'error';

const PT_BR_COLLATOR = new Intl.Collator('pt-BR');

export function usePerfumeCatalog(
  dependencies: AppDependencies,
  ratings: PerfumeRatingsMap = {},
) {
  const [perfumes, setPerfumes] = useState<readonly Perfume[]>([]);
  const [catalogMeta, setCatalogMeta] = useState<CatalogSnapshotMeta | null>(null);
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [isLoadingFull, setIsLoadingFull] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const pendingFullRef = useRef<Promise<readonly Perfume[]> | null>(null);

  const [initialSnapshot] = useState<CatalogFilterSnapshot>(
    () => dependencies.catalogFilterStorage.load() ?? DEFAULT_CATALOG_FILTER_SNAPSHOT,
  );

  const [searchQuery, setSearchQuery] = useState(initialSnapshot.searchQuery);
  const [categoryFilter, setCategoryFilter] = useState<'todos' | PerfumeCategory>(
    initialSnapshot.categoryFilter,
  );
  const [originFilter, setOriginFilter] = useState<'todas' | PerfumeOrigin>(
    initialSnapshot.originFilter,
  );
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>(
    initialSnapshot.audienceFilter,
  );
  const [brandFilter, setBrandFilterState] = useState<'todas' | string>(
    initialSnapshot.brandFilter,
  );
  const [lineFilter, setLineFilter] = useState<'todas' | string>(initialSnapshot.lineFilter);
  const [concentrationFilter, setConcentrationFilter] = useState<'todas' | ConcentrationType>(
    initialSnapshot.concentrationFilter,
  );
  const [occasionFilter, setOccasionFilter] = useState<'todas' | string>(
    initialSnapshot.occasionFilter,
  );
  const [priceRangeFilter, setPriceRangeFilter] = useState<PriceRangeFilter>(
    initialSnapshot.priceRangeFilter,
  );
  const [recommendationFilter, setRecommendationFilter] = useState<boolean>(
    initialSnapshot.recommendationFilter,
  );
  const [sortBy, setSortBy] = useState<CatalogSortOption>(initialSnapshot.sortBy);
  const [accordFilters, setAccordFilters] = useState<readonly AccordFilter[]>(
    initialSnapshot.accordFilters,
  );
  const [noteFilters, setNoteFilters] = useState<readonly string[]>(initialSnapshot.noteFilters);
  const [basedOnPerfumeLabel, setBasedOnPerfumeLabel] = useState<string | null>(
    initialSnapshot.basedOnPerfumeLabel,
  );

  const ratingsCount = useMemo(() => Object.keys(ratings).length, [ratings]);

  useEffect(() => {
    if (accordFilters.length === 0 && sortBy === 'afinidade') {
      setSortBy(recommendationFilter ? 'recomendacao' : 'nome-asc');
    }
  }, [accordFilters.length, recommendationFilter, sortBy]);

  useEffect(() => {
    if (ratingsCount === 0 && (recommendationFilter || sortBy === 'recomendacao')) {
      setRecommendationFilter(false);
      if (sortBy === 'recomendacao') {
        setSortBy(accordFilters.length > 0 ? 'afinidade' : 'nome-asc');
      }
    }
  }, [accordFilters.length, ratingsCount, recommendationFilter, sortBy]);

  useEffect(() => {
    dependencies.catalogFilterStorage.save({
      searchQuery,
      categoryFilter,
      originFilter,
      audienceFilter,
      brandFilter,
      lineFilter,
      concentrationFilter,
      occasionFilter,
      priceRangeFilter,
      recommendationFilter,
      sortBy,
      accordFilters,
      noteFilters,
      basedOnPerfumeLabel,
    });
  }, [
    dependencies.catalogFilterStorage,
    searchQuery,
    categoryFilter,
    originFilter,
    audienceFilter,
    brandFilter,
    lineFilter,
    concentrationFilter,
    occasionFilter,
    priceRangeFilter,
    recommendationFilter,
    sortBy,
    accordFilters,
    noteFilters,
    basedOnPerfumeLabel,
  ]);

  const ensureFullCatalog = useCallback(async (): Promise<readonly Perfume[]> => {
    if (catalogMeta?.isComplete && perfumes.length > 0) {
      return perfumes;
    }
    if (pendingFullRef.current) {
      return pendingFullRef.current;
    }

    setIsLoadingFull(true);
    const promise = dependencies.getCatalog
      .loadFull()
      .then((fullItems) => {
        setPerfumes(fullItems);
        const latestMeta = dependencies.getCatalog.getMetadata();
        setCatalogMeta(
          latestMeta ?? {
            totalCount: fullItems.length,
            brands: [],
            lines: [],
            popularNotes: [],
            isComplete: true,
          },
        );
        setStatus('ready');
        return fullItems;
      })
      .catch((error: unknown) => {
        if (perfumes.length === 0) {
          setErrorMessage('Não foi possível carregar o catálogo de perfumes agora.');
          setStatus('error');
        }
        throw error;
      })
      .finally(() => {
        pendingFullRef.current = null;
        setIsLoadingFull(false);
      });

    pendingFullRef.current = promise;
    return promise;
  }, [catalogMeta?.isComplete, dependencies.getCatalog, perfumes]);

  const loadCatalog = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);
    try {
      const initial = await dependencies.getCatalog.loadInitial();
      setPerfumes(initial.perfumes);
      setCatalogMeta(initial.meta);
      setStatus('ready');
      if (!initial.meta.isComplete && hasActiveCatalogFilters(initialSnapshot)) {
        void ensureFullCatalog();
      }
    } catch {
      setErrorMessage('Não foi possível carregar o catálogo de perfumes agora.');
      setStatus('error');
    }
  }, [dependencies.getCatalog, ensureFullCatalog, initialSnapshot]);

  useEffect(() => {
    void loadCatalog();
    return dependencies.getCatalog.subscribe((freshItems) => {
      setPerfumes(freshItems);
      const latestMeta = dependencies.getCatalog.getMetadata();
      setCatalogMeta(
        latestMeta ?? {
          totalCount: freshItems.length,
          brands: [],
          lines: [],
          popularNotes: [],
          isComplete: true,
        },
      );
      setStatus('ready');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dependencies.getCatalog]);

  const hasNonDefaultSort = hasNonDefaultCatalogSort({
    sortBy,
    accordFilters,
    recommendationFilter,
  });

  const hasAnyActiveFilter =
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'todos' ||
    originFilter !== 'todas' ||
    audienceFilter !== 'todos' ||
    brandFilter !== 'todas' ||
    lineFilter !== 'todas' ||
    concentrationFilter !== 'todas' ||
    occasionFilter !== 'todas' ||
    priceRangeFilter !== 'todos' ||
    recommendationFilter ||
    accordFilters.length > 0 ||
    noteFilters.length > 0 ||
    hasNonDefaultSort;

  useEffect(() => {
    if (status === 'ready' && catalogMeta && !catalogMeta.isComplete && hasAnyActiveFilter) {
      void ensureFullCatalog();
    }
  }, [catalogMeta, ensureFullCatalog, hasAnyActiveFilter, status]);

  const setBrandFilter = useCallback((brand: 'todas' | string) => {
    setBrandFilterState(brand);
    setLineFilter('todas');
  }, []);

  const applyBrandAndLineFilter = useCallback(
    (brand: string, line?: string) => {
      setBrandFilterState(brand || 'todas');
      setLineFilter(line && line.trim().length > 0 ? line : 'todas');
      setSearchQuery('');
      setCategoryFilter('todos');
      setOriginFilter('todas');
      setAudienceFilter('todos');
      setConcentrationFilter('todas');
      setOccasionFilter('todas');
      setPriceRangeFilter('todos');
      setNoteFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.noteFilters);
      setBasedOnPerfumeLabel(null);
      if (catalogMeta && !catalogMeta.isComplete) {
        void ensureFullCatalog();
      }
    },
    [catalogMeta, ensureFullCatalog],
  );

  const isCatalogComplete = catalogMeta?.isComplete ?? true;

  const availableBrands = useMemo(() => {
    if (!isCatalogComplete && catalogMeta && catalogMeta.brands.length > 0) {
      return catalogMeta.brands;
    }
    const unique = new Set(perfumes.map((perfume) => perfume.brand));
    return Array.from(unique).sort((a, b) => PT_BR_COLLATOR.compare(a, b));
  }, [catalogMeta, isCatalogComplete, perfumes]);

  const availableLines = useMemo(() => {
    if (!isCatalogComplete && brandFilter === 'todas' && catalogMeta && catalogMeta.lines.length > 0) {
      return catalogMeta.lines;
    }
    const scoped =
      brandFilter === 'todas'
        ? perfumes
        : perfumes.filter((perfume) => perfume.brand === brandFilter);
    const unique = new Set(
      scoped
        .map((perfume) => perfume.line)
        .filter((line): line is string => Boolean(line && line.trim().length > 0)),
    );
    return Array.from(unique).sort((a, b) => PT_BR_COLLATOR.compare(a, b));
  }, [brandFilter, catalogMeta, isCatalogComplete, perfumes]);

  const availableNotes = useMemo(() => {
    if (!isCatalogComplete && catalogMeta && catalogMeta.popularNotes.length > 0) {
      return catalogMeta.popularNotes;
    }
    return extractCatalogNotes(perfumes);
  }, [catalogMeta, isCatalogComplete, perfumes]);

  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredAccordFilters = useDeferredValue(accordFilters);
  const deferredRatings = useDeferredValue(ratings);

  const tasteProfile = useMemo(
    () => buildRatingTasteProfile(perfumes, deferredRatings),
    [deferredRatings, perfumes],
  );

  const rankedPerfumes = useMemo(
    () =>
      dependencies.rankPerfumes.execute(perfumes, {
        searchQuery: deferredSearchQuery,
        category: categoryFilter,
        origin: originFilter,
        audience: audienceFilter,
        brand: brandFilter,
        line: lineFilter,
        concentrationType: concentrationFilter,
        occasion: occasionFilter,
        priceRange: priceRangeFilter,
        accordFilters: deferredAccordFilters,
        noteFilters,
        recommendationFilter,
        userRatings: deferredRatings,
        tasteProfile,
        sortBy,
      }),
    [
      dependencies.rankPerfumes,
      perfumes,
      deferredSearchQuery,
      categoryFilter,
      originFilter,
      audienceFilter,
      brandFilter,
      lineFilter,
      concentrationFilter,
      occasionFilter,
      priceRangeFilter,
      deferredAccordFilters,
      noteFilters,
      recommendationFilter,
      deferredRatings,
      tasteProfile,
      sortBy,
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
    setSortBy('afinidade');
    setBasedOnPerfumeLabel(null);
  }, []);

  const removeAccordFilter = useCallback((name: AccordName) => {
    setAccordFilters((prev) => prev.filter((filter) => filter.name !== name));
    setBasedOnPerfumeLabel(null);
  }, []);

  const toggleNoteFilter = useCallback((noteName: string) => {
    const trimmed = noteName.trim();
    const targetNorm = normalizeNoteText(trimmed);
    if (!targetNorm) return;

    setNoteFilters((prev) => {
      const exists = prev.some((item) => normalizeNoteText(item) === targetNorm);
      if (exists) {
        return prev.filter((item) => normalizeNoteText(item) !== targetNorm);
      }
      return [...prev, trimmed];
    });
  }, []);

  const removeNoteFilter = useCallback((noteName: string) => {
    const targetNorm = normalizeNoteText(noteName);
    setNoteFilters((prev) => prev.filter((item) => normalizeNoteText(item) !== targetNorm));
  }, []);

  const clearNoteFilters = useCallback(() => {
    setNoteFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.noteFilters);
  }, []);

  const clearAllFilters = useCallback(() => {
    setAccordFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.accordFilters);
    setNoteFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.noteFilters);
    setCategoryFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.categoryFilter);
    setOriginFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.originFilter);
    setAudienceFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.audienceFilter);
    setBrandFilterState(DEFAULT_CATALOG_FILTER_SNAPSHOT.brandFilter);
    setLineFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.lineFilter);
    setConcentrationFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.concentrationFilter);
    setOccasionFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.occasionFilter);
    setPriceRangeFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.priceRangeFilter);
    setRecommendationFilter(DEFAULT_CATALOG_FILTER_SNAPSHOT.recommendationFilter);
    setSortBy(DEFAULT_CATALOG_FILTER_SNAPSHOT.sortBy);
    setSearchQuery(DEFAULT_CATALOG_FILTER_SNAPSHOT.searchQuery);
    setBasedOnPerfumeLabel(DEFAULT_CATALOG_FILTER_SNAPSHOT.basedOnPerfumeLabel);
    dependencies.catalogFilterStorage.clear();
  }, [dependencies.catalogFilterStorage]);

  const applyAccordWeights = useCallback((accords: readonly AccordWeight[], label: string) => {
    setAccordFilters(
      accords.slice(0, 5).map((accord) => ({
        name: accord.name,
        intensity: accord.pct,
      })),
    );
    setSortBy('afinidade');
    setBasedOnPerfumeLabel(label);
    setCategoryFilter('todos');
    setOriginFilter('todas');
    setAudienceFilter('todos');
    setBrandFilterState('todas');
    setLineFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter('todas');
    setPriceRangeFilter('todos');
    setNoteFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.noteFilters);
    setSearchQuery('');
  }, []);

  const loadFromPerfume = useCallback(
    (perfume: Perfume) => {
      applyAccordWeights(perfume.accords, `${perfume.name} (${perfume.brand})`);
    },
    [applyAccordWeights],
  );

  const loadNotesFromPerfume = useCallback((perfume: Perfume) => {
    const notes = getUniquePerfumeNotes(perfume);
    setAccordFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.accordFilters);
    setNoteFilters(notes);
    setCategoryFilter('todos');
    setOriginFilter('todas');
    setAudienceFilter('todos');
    setBrandFilterState('todas');
    setLineFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter('todas');
    setPriceRangeFilter('todos');
    setRecommendationFilter(false);
    setSortBy('nome-asc');
    setSearchQuery('');
    setBasedOnPerfumeLabel(`Notas de ${perfume.name} (${perfume.brand})`);
  }, []);

  const loadSingleNoteFilter = useCallback((noteName: string) => {
    const trimmed = noteName.trim();
    if (!trimmed) return;
    setAccordFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.accordFilters);
    setNoteFilters([trimmed]);
    setCategoryFilter('todos');
    setOriginFilter('todas');
    setAudienceFilter('todos');
    setBrandFilterState('todas');
    setLineFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter('todas');
    setPriceRangeFilter('todos');
    setRecommendationFilter(false);
    setSortBy('nome-asc');
    setSearchQuery('');
    setBasedOnPerfumeLabel(null);
  }, []);

  const loadOccasionFilter = useCallback((occasion: string) => {
    const trimmed = occasion.trim();
    if (!trimmed) return;
    setAccordFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.accordFilters);
    setNoteFilters(DEFAULT_CATALOG_FILTER_SNAPSHOT.noteFilters);
    setCategoryFilter('todos');
    setOriginFilter('todas');
    setAudienceFilter('todos');
    setBrandFilterState('todas');
    setLineFilter('todas');
    setConcentrationFilter('todas');
    setOccasionFilter(trimmed);
    setPriceRangeFilter('todos');
    setRecommendationFilter(false);
    setSortBy('nome-asc');
    setSearchQuery('');
    setBasedOnPerfumeLabel(null);
  }, []);

  const clearBasedOnLabel = useCallback(() => setBasedOnPerfumeLabel(null), []);

  const toggleRecommendationFilter = useCallback(() => {
    const next = !recommendationFilter;
    setRecommendationFilter(next);
    if (next) {
      setSortBy('recomendacao');
      if (catalogMeta && !catalogMeta.isComplete) {
        void ensureFullCatalog();
      }
    } else if (sortBy === 'recomendacao') {
      setSortBy(accordFilters.length > 0 ? 'afinidade' : 'nome-asc');
    }
  }, [accordFilters.length, catalogMeta, ensureFullCatalog, recommendationFilter, sortBy]);

  const totalCatalogCount = catalogMeta ? Math.max(catalogMeta.totalCount, perfumes.length) : perfumes.length;

  return {
    perfumes,
    rankedPerfumes,
    totalCatalogCount,
    isCatalogComplete,
    isLoadingFull,
    ensureFullCatalog,
    availableBrands,
    availableLines,
    availableNotes,
    status,
    errorMessage,
    retryLoad: loadCatalog,
    searchQuery,
    setSearchQuery,
    categoryFilter,
    setCategoryFilter,
    originFilter,
    setOriginFilter,
    audienceFilter,
    setAudienceFilter,
    brandFilter,
    setBrandFilter,
    lineFilter,
    setLineFilter,
    concentrationFilter,
    setConcentrationFilter,
    occasionFilter,
    setOccasionFilter,
    priceRangeFilter,
    setPriceRangeFilter,
    recommendationFilter,
    setRecommendationFilter,
    toggleRecommendationFilter,
    tasteProfile,
    sortBy,
    setSortBy,
    hasNonDefaultSort,
    accordFilters,
    noteFilters,
    basedOnPerfumeLabel,
    clearBasedOnLabel,
    updateAccordIntensity,
    addAccordFilter,
    removeAccordFilter,
    toggleNoteFilter,
    removeNoteFilter,
    clearNoteFilters,
    clearAllFilters,
    applyBrandAndLineFilter,
    loadFromPerfume,
    loadNotesFromPerfume,
    loadSingleNoteFilter,
    loadOccasionFilter,
    applyAccordWeights,
  };
}
