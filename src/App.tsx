import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AccordWeight, Perfume, PerfumeCategory } from './domain/entities/Perfume';
import type { PerfumeRatingValue } from './domain/entities/Rating';
import { appDependencies } from './infrastructure/di/container';
import {
  parseRouteFromSearch,
  pushBrowserRoute,
} from './infrastructure/navigation/urlNavigation';
import { CatalogView } from './presentation/components/catalog/CatalogView';
import { LoadingState } from './presentation/components/common/StateFeedback';
import { AppShell, type AppPage } from './presentation/components/layout/AppShell';
import { useComparison } from './presentation/hooks/useComparison';
import { useFavorites } from './presentation/hooks/useFavorites';
import { usePerfumeCatalog } from './presentation/hooks/usePerfumeCatalog';
import { usePerfumeRatings } from './presentation/hooks/usePerfumeRatings';

const ComparisonModal = lazy(() =>
  import('./presentation/components/compare/ComparisonModal').then((module) => ({
    default: module.ComparisonModal,
  })),
);

const FavoritesView = lazy(() =>
  import('./presentation/components/favorites/FavoritesView').then((module) => ({
    default: module.FavoritesView,
  })),
);

const PerfumeDetailView = lazy(() =>
  import('./presentation/components/detail/PerfumeDetailView').then((module) => ({
    default: module.PerfumeDetailView,
  })),
);

const QuizPage = lazy(() =>
  import('./presentation/components/quiz/QuizPage').then((module) => ({
    default: module.QuizPage,
  })),
);

const GuidePage = lazy(() =>
  import('./presentation/components/guide/GuidePage').then((module) => ({
    default: module.GuidePage,
  })),
);

export function App() {
  const perfumeRatings = usePerfumeRatings(appDependencies);
  const catalog = usePerfumeCatalog(appDependencies, perfumeRatings.ratings);
  const comparison = useComparison(appDependencies);
  const favorites = useFavorites(appDependencies);

  const initialRouteRef = useRef(
    parseRouteFromSearch(typeof window !== 'undefined' ? window.location.search : ''),
  );
  const initialRoute = initialRouteRef.current;

  const [currentPage, setCurrentPage] = useState<AppPage>(initialRoute.page);
  const [selectedPerfumeId, setSelectedPerfumeId] = useState<string>(
    initialRoute.page === 'detail' ? initialRoute.perfumeId : 'le-beau-paradise-garden',
  );
  const [hydratedPerfumes, setHydratedPerfumes] = useState<Readonly<Record<string, Perfume>>>({});
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const didApplyInitialFiltersRef = useRef(false);
  const hasMountedRouteRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const scrollToTopInstant = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  useLayoutEffect(() => {
    if (!hasMountedRouteRef.current) {
      hasMountedRouteRef.current = true;
      return;
    }
    scrollToTopInstant();
  }, [currentPage, selectedPerfumeId, scrollToTopInstant]);

  useEffect(() => {
    if (didApplyInitialFiltersRef.current) return;
    didApplyInitialFiltersRef.current = true;
    const route = initialRouteRef.current;
    if (route.page === 'catalog' && route.brand) {
      catalog.applyBrandAndLineFilter(route.brand, route.line);
    }
  }, [catalog]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handlePopState = () => {
      const route = parseRouteFromSearch(window.location.search);
      if (route.page === 'detail') {
        setSelectedPerfumeId(route.perfumeId);
        setCurrentPage('detail');
      } else if (route.page === 'catalog') {
        setCurrentPage('catalog');
        if (route.brand) {
          catalog.applyBrandAndLineFilter(route.brand, route.line);
        } else if (catalog.brandFilter !== 'todas' || catalog.lineFilter !== 'todas') {
          catalog.setBrandFilter('todas');
        }
        if (currentPage === 'catalog') {
          scrollToTopInstant();
        }
      } else {
        setCurrentPage(route.page);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    catalog.applyBrandAndLineFilter,
    catalog.brandFilter,
    catalog.lineFilter,
    catalog.setBrandFilter,
    currentPage,
    scrollToTopInstant,
  ]);

  const navigateTo = useCallback(
    (page: AppPage) => {
      if (page === currentPage) {
        scrollToTopInstant();
      }
      if (page === 'detail') {
        const targetId =
          selectedPerfumeId ||
          catalog.rankedPerfumes[0]?.perfume.id ||
          catalog.perfumes[0]?.id ||
          'le-beau-paradise-garden';
        setSelectedPerfumeId(targetId);
        setCurrentPage('detail');
        pushBrowserRoute({ page: 'detail', perfumeId: targetId });
      } else if (page === 'catalog') {
        setCurrentPage('catalog');
        pushBrowserRoute({
          page: 'catalog',
          brand: catalog.brandFilter !== 'todas' ? catalog.brandFilter : undefined,
          line: catalog.lineFilter !== 'todas' ? catalog.lineFilter : undefined,
        });
      } else {
        setCurrentPage(page);
        pushBrowserRoute({ page });
      }
    },
    [
      catalog.brandFilter,
      catalog.lineFilter,
      catalog.perfumes,
      catalog.rankedPerfumes,
      currentPage,
      scrollToTopInstant,
      selectedPerfumeId,
    ],
  );

  const openPerfumeDetail = useCallback((perfumeId: string) => {
    setSelectedPerfumeId(perfumeId);
    setCurrentPage('detail');
    pushBrowserRoute({ page: 'detail', perfumeId });
  }, []);

  const handleFilterByBrandFromBreadcrumb = useCallback(
    (brand: string) => {
      catalog.applyBrandAndLineFilter(brand);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog', brand });
    },
    [catalog],
  );

  const handleFilterByLineFromBreadcrumb = useCallback(
    (brand: string, line: string) => {
      catalog.applyBrandAndLineFilter(brand, line);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog', brand, line });
    },
    [catalog],
  );

  const handleToggleCompare = useCallback(
    (perfumeId: string) => {
      const result = comparison.togglePerfume(perfumeId);
      if (result === 'added') {
        showToast('Perfume adicionado à mesa comparadora.');
      } else if (result === 'removed') {
        showToast('Perfume removido da mesa comparadora.');
      } else {
        showToast('Limite de 3 fragrâncias no comparador atingido. Remova uma para trocar.');
      }
    },
    [comparison, showToast],
  );

  const handleToggleFavorite = useCallback(
    (perfumeId: string) => {
      const status = favorites.toggleFavorite(perfumeId);
      showToast(
        status === 'added' ? 'Perfume salvo nos favoritos.' : 'Perfume removido dos favoritos.',
      );
    },
    [favorites, showToast],
  );

  const handleClearFavorites = useCallback(() => {
    favorites.clearFavorites();
    showToast('Lista de favoritos limpa.');
  }, [favorites, showToast]);

  const handleRatePerfume = useCallback(
    (perfumeId: string, rating: PerfumeRatingValue) => {
      const next = perfumeRatings.ratePerfume(perfumeId, rating);
      if (next === 'love') {
        showToast('Marcado como Amei! Usaremos isso nas suas recomendações.');
      } else if (next === 'like') {
        showToast('Marcado como Gostei. Usaremos isso nas suas recomendações.');
      } else if (next === 'dislike') {
        showToast('Marcado como Não gostei. Evitaremos perfis parecidos nas recomendações.');
      } else {
        showToast('Avaliação removida.');
      }
    },
    [perfumeRatings, showToast],
  );

  const handleToggleRecommendationFilter = useCallback(() => {
    if (perfumeRatings.ratingStats.totalCount === 0) {
      showToast(
        'Avalie ao menos um perfume (Não gostei, Gostei ou Amei) para ativar recomendações personalizadas.',
      );
      return;
    }
    const willActivate = !catalog.recommendationFilter;
    catalog.toggleRecommendationFilter();
    showToast(
      willActivate
        ? 'Filtro de recomendações ativado com base nas suas avaliações.'
        : 'Filtro de recomendações desativado.',
    );
  }, [catalog, perfumeRatings.ratingStats.totalCount, showToast]);

  const handleClearRatings = useCallback(() => {
    perfumeRatings.clearRatings();
    showToast('Todas as avaliações foram limpas.');
  }, [perfumeRatings, showToast]);

  const handleSearchByAccords = useCallback(
    (perfume: Perfume) => {
      catalog.loadFromPerfume(perfume);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      showToast(`Acordes ajustados conforme ${perfume.name}.`);
    },
    [catalog, showToast],
  );

  const handleExploreCategory = useCallback(
    (category: PerfumeCategory) => {
      catalog.clearAllFilters();
      catalog.setCategoryFilter(category);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      showToast(`Catálogo filtrado por categoria: ${category}.`);
    },
    [catalog, showToast],
  );

  const handleApplyQuizAccords = useCallback(
    (accords: readonly AccordWeight[]) => {
      catalog.applyAccordWeights(accords, 'Seu Relatório do Quiz Olfativo');
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      showToast('Catálogo ordenado pelos acordes do seu Quiz Olfativo.');
    },
    [catalog, showToast],
  );

  const selectedPerfume = useMemo(() => {
    const hydrated = hydratedPerfumes[selectedPerfumeId];
    if (hydrated) {
      return hydrated;
    }
    const found = catalog.perfumes.find((perfume) => perfume.id === selectedPerfumeId);
    if (found) {
      return found;
    }
    if (catalog.isCatalogComplete) {
      return catalog.perfumes[0] ?? null;
    }
    return null;
  }, [catalog.isCatalogComplete, catalog.perfumes, hydratedPerfumes, selectedPerfumeId]);

  const favoritePerfumes = useMemo(() => {
    if (favorites.favoriteIds.length === 0) {
      return [];
    }
    const lookup = new Map<string, Perfume>();
    for (const perfume of catalog.perfumes) {
      lookup.set(perfume.id, perfume);
    }
    for (const [id, perfume] of Object.entries(hydratedPerfumes)) {
      lookup.set(id, perfume);
    }
    return favorites.favoriteIds
      .map((id) => lookup.get(id))
      .filter((perfume): perfume is Perfume => perfume !== undefined);
  }, [catalog.perfumes, favorites.favoriteIds, hydratedPerfumes]);

  useEffect(() => {
    if (currentPage === 'detail') {
      if (!catalog.isCatalogComplete) {
        void catalog.ensureFullCatalog();
      }
      if (!selectedPerfume || selectedPerfume.isDetailHydrated === false) {
        let cancelled = false;
        void appDependencies.getCatalog.findById(selectedPerfumeId).then((loaded) => {
          if (!cancelled && loaded) {
            setHydratedPerfumes((prev) => ({ ...prev, [loaded.id]: loaded }));
          }
        });
        return () => {
          cancelled = true;
        };
      }
    } else if (currentPage === 'quiz' && !catalog.isCatalogComplete) {
      void catalog.ensureFullCatalog();
    } else if (
      currentPage === 'favorites' &&
      !catalog.isCatalogComplete &&
      favorites.favoriteIds.length > favoritePerfumes.length
    ) {
      void catalog.ensureFullCatalog();
    }
    return undefined;
  }, [
    catalog,
    currentPage,
    favoritePerfumes.length,
    favorites.favoriteIds.length,
    selectedPerfume,
    selectedPerfumeId,
  ]);

  useEffect(() => {
    if (isComparisonOpen && !catalog.isCatalogComplete) {
      void catalog.ensureFullCatalog();
    }
  }, [catalog, isComparisonOpen]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (currentPage === 'detail' && selectedPerfume) {
      document.title = `${selectedPerfume.name} - ${selectedPerfume.brand} | Wiki Parfum`;
    } else if (currentPage === 'favorites') {
      document.title = 'Favoritos | Wiki Parfum';
    } else if (currentPage === 'quiz') {
      document.title = 'Quiz Olfativo | Wiki Parfum';
    } else if (currentPage === 'guide') {
      document.title = 'Guia da Perfumaria | Wiki Parfum';
    } else {
      document.title = 'Wiki Parfum - Enciclopédia e Curadoria de Perfumes';
    }
  }, [currentPage, selectedPerfume]);

  const comparedPerfumes = useMemo(() => {
    return comparison.comparisonIds
      .map(
        (id) =>
          hydratedPerfumes[id] ?? catalog.perfumes.find((perfume) => perfume.id === id),
      )
      .filter((perfume): perfume is Perfume => perfume !== undefined);
  }, [catalog.perfumes, comparison.comparisonIds, hydratedPerfumes]);

  const handleOpenComparison = useCallback(() => setIsComparisonOpen(true), []);
  const handleCloseComparison = useCallback(() => setIsComparisonOpen(false), []);
  const handleClearAllFilters = useCallback(() => {
    catalog.clearAllFilters();
    pushBrowserRoute({ page: 'catalog' });
    showToast('Todos os filtros foram limpos.');
  }, [catalog, showToast]);
  const handleOpenGuide = useCallback(() => navigateTo('guide'), [navigateTo]);
  const handleOpenQuiz = useCallback(() => navigateTo('quiz'), [navigateTo]);
  const handleBackToCatalog = useCallback(() => {
    catalog.setBrandFilter('todas');
    setCurrentPage('catalog');
    pushBrowserRoute({ page: 'catalog' });
  }, [catalog]);
  const handleExploreCatalog = useCallback(() => navigateTo('catalog'), [navigateTo]);

  return (
    <AppShell
      currentPage={currentPage}
      onNavigate={navigateTo}
      comparisonCount={comparedPerfumes.length}
      favoritesCount={favorites.favoriteIds.length}
      onOpenComparison={handleOpenComparison}
      toastMessage={toastMessage}
    >
      {currentPage === 'catalog' && (
        <CatalogView
          status={catalog.status}
          errorMessage={catalog.errorMessage}
          onRetry={catalog.retryLoad}
          rankedPerfumes={catalog.rankedPerfumes}
          totalCatalogCount={catalog.totalCatalogCount}
          isCatalogComplete={catalog.isCatalogComplete}
          isLoadingFull={catalog.isLoadingFull}
          onEnsureFullCatalog={catalog.ensureFullCatalog}
          accordFilters={catalog.accordFilters}
          noteFilters={catalog.noteFilters}
          availableNotes={catalog.availableNotes}
          searchQuery={catalog.searchQuery}
          categoryFilter={catalog.categoryFilter}
          originFilter={catalog.originFilter}
          brandFilter={catalog.brandFilter}
          availableBrands={catalog.availableBrands}
          lineFilter={catalog.lineFilter}
          availableLines={catalog.availableLines}
          concentrationFilter={catalog.concentrationFilter}
          occasionFilter={catalog.occasionFilter}
          priceRangeFilter={catalog.priceRangeFilter}
          recommendationFilter={catalog.recommendationFilter}
          sortBy={catalog.sortBy}
          hasNonDefaultSort={catalog.hasNonDefaultSort}
          basedOnPerfumeLabel={catalog.basedOnPerfumeLabel}
          comparisonIds={comparison.comparisonIds}
          favoriteIdSet={favorites.favoriteIdSet}
          ratings={perfumeRatings.ratings}
          ratingStats={perfumeRatings.ratingStats}
          tasteProfile={catalog.tasteProfile}
          onUpdateAccordIntensity={catalog.updateAccordIntensity}
          onAddAccord={catalog.addAccordFilter}
          onRemoveAccord={catalog.removeAccordFilter}
          onToggleNote={catalog.toggleNoteFilter}
          onRemoveNote={catalog.removeNoteFilter}
          onClearNotes={catalog.clearNoteFilters}
          onClearAll={handleClearAllFilters}
          onSearchChange={catalog.setSearchQuery}
          onCategoryChange={catalog.setCategoryFilter}
          onOriginChange={catalog.setOriginFilter}
          onBrandChange={catalog.setBrandFilter}
          onLineChange={catalog.setLineFilter}
          onConcentrationChange={catalog.setConcentrationFilter}
          onOccasionChange={catalog.setOccasionFilter}
          onPriceRangeChange={catalog.setPriceRangeFilter}
          onToggleRecommendationFilter={handleToggleRecommendationFilter}
          onSortChange={catalog.setSortBy}
          onClearBasedOnLabel={catalog.clearBasedOnLabel}
          onOpenDetail={openPerfumeDetail}
          onToggleCompare={handleToggleCompare}
          onToggleFavorite={handleToggleFavorite}
          onRatePerfume={handleRatePerfume}
          onClearRatings={handleClearRatings}
          onOpenGuide={handleOpenGuide}
          onOpenQuiz={handleOpenQuiz}
        />
      )}

      {currentPage === 'favorites' && (
        <Suspense fallback={<LoadingState message="Carregando Favoritos..." />}>
          <FavoritesView
            favoritePerfumes={favoritePerfumes}
            totalFavoriteIds={favorites.favoriteIds.length}
            isLoadingCatalog={
              catalog.status === 'loading' ||
              (catalog.isLoadingFull && favoritePerfumes.length < favorites.favoriteIds.length)
            }
            comparisonIds={comparison.comparisonIds}
            ratings={perfumeRatings.ratings}
            onOpenDetail={openPerfumeDetail}
            onToggleCompare={handleToggleCompare}
            onToggleFavorite={handleToggleFavorite}
            onRatePerfume={handleRatePerfume}
            onClearFavorites={handleClearFavorites}
            onExploreCatalog={handleExploreCatalog}
          />
        </Suspense>
      )}

      {currentPage === 'quiz' && (
        <Suspense fallback={<LoadingState message="Carregando Quiz Olfativo..." />}>
          <QuizPage
            comparisonIds={comparison.comparisonIds}
            favoriteIds={favorites.favoriteIds}
            ratings={perfumeRatings.ratings}
            onOpenDetail={openPerfumeDetail}
            onToggleCompare={handleToggleCompare}
            onToggleFavorite={handleToggleFavorite}
            onRatePerfume={handleRatePerfume}
            onApplyAccordsToCatalog={handleApplyQuizAccords}
          />
        </Suspense>
      )}

      {currentPage === 'detail' && (
        selectedPerfume ? (
          <Suspense fallback={<LoadingState message="Carregando ficha olfativa..." />}>
            <PerfumeDetailView
              key={selectedPerfume.id}
              perfume={selectedPerfume}
              allPerfumes={catalog.perfumes}
              isInComparison={comparison.comparisonIds.includes(selectedPerfume.id)}
              isFavorite={favorites.favoriteIdSet.has(selectedPerfume.id)}
              userRating={perfumeRatings.ratings[selectedPerfume.id] ?? null}
              onBackToCatalog={handleBackToCatalog}
              onFilterByBrand={handleFilterByBrandFromBreadcrumb}
              onFilterByLine={handleFilterByLineFromBreadcrumb}
              onSelectPerfume={openPerfumeDetail}
              onSearchByAccords={handleSearchByAccords}
              onToggleCompare={handleToggleCompare}
              onToggleFavorite={handleToggleFavorite}
              onRatePerfume={handleRatePerfume}
              onOpenComparison={handleOpenComparison}
            />
          </Suspense>
        ) : (
          <LoadingState message="Carregando ficha olfativa..." />
        )
      )}

      {currentPage === 'guide' && (
        <Suspense fallback={<LoadingState message="Carregando Guia da Perfumaria..." />}>
          <GuidePage onExploreCategory={handleExploreCategory} />
        </Suspense>
      )}

      {isComparisonOpen && (
        <Suspense fallback={null}>
          <ComparisonModal
            isOpen={isComparisonOpen}
            perfumes={comparedPerfumes}
            onClose={handleCloseComparison}
            onRemove={handleToggleCompare}
            onClear={() => {
              comparison.clearComparison();
              showToast('Mesa comparadora esvaziada.');
            }}
            onOpenDetail={openPerfumeDetail}
          />
        </Suspense>
      )}
    </AppShell>
  );
}
export default App;
