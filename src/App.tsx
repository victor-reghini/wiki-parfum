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
import { appDependencies } from './infrastructure/di/container';
import {
  parseRouteFromSearch,
  pushBrowserRoute,
} from './infrastructure/navigation/urlNavigation';
import { CatalogView } from './presentation/components/catalog/CatalogView';
import { LoadingState } from './presentation/components/common/StateFeedback';
import { AppShell, type AppPage } from './presentation/components/layout/AppShell';
import { useComparison } from './presentation/hooks/useComparison';
import { useEducationContent } from './presentation/hooks/useEducationContent';
import { useOlfactoryQuiz } from './presentation/hooks/useOlfactoryQuiz';
import { usePerfumeCatalog } from './presentation/hooks/usePerfumeCatalog';

const ComparisonModal = lazy(() =>
  import('./presentation/components/compare/ComparisonModal').then((module) => ({
    default: module.ComparisonModal,
  })),
);

const PerfumeDetailView = lazy(() =>
  import('./presentation/components/detail/PerfumeDetailView').then((module) => ({
    default: module.PerfumeDetailView,
  })),
);
const QuizView = lazy(() =>
  import('./presentation/components/quiz/QuizView').then((module) => ({
    default: module.QuizView,
  })),
);
const PerfumeryGuideView = lazy(() =>
  import('./presentation/components/guide/PerfumeryGuideView').then((module) => ({
    default: module.PerfumeryGuideView,
  })),
);

export function App() {
  const catalog = usePerfumeCatalog(appDependencies);
  const education = useEducationContent(appDependencies);
  const comparison = useComparison(appDependencies);
  const quiz = useOlfactoryQuiz(appDependencies);

  const initialRouteRef = useRef(
    parseRouteFromSearch(typeof window !== 'undefined' ? window.location.search : ''),
  );
  const initialRoute = initialRouteRef.current;

  const [currentPage, setCurrentPage] = useState<AppPage>(initialRoute.page);
  const [selectedPerfumeId, setSelectedPerfumeId] = useState<string>(
    initialRoute.page === 'detail' ? initialRoute.perfumeId : 'le-beau-paradise-garden',
  );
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
    return (
      catalog.perfumes.find((perfume) => perfume.id === selectedPerfumeId) ??
      catalog.perfumes[0] ??
      null
    );
  }, [catalog.perfumes, selectedPerfumeId]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (currentPage === 'detail' && selectedPerfume) {
      document.title = `${selectedPerfume.name} - ${selectedPerfume.brand} | Wiki Parfum`;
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
      .map((id) => catalog.perfumes.find((perfume) => perfume.id === id))
      .filter((perfume): perfume is Perfume => perfume !== undefined);
  }, [catalog.perfumes, comparison.comparisonIds]);

  return (
    <AppShell
      currentPage={currentPage}
      onNavigate={navigateTo}
      comparisonCount={comparedPerfumes.length}
      onOpenComparison={() => setIsComparisonOpen(true)}
      toastMessage={toastMessage}
    >
      {currentPage === 'catalog' && (
        <CatalogView
          status={catalog.status}
          errorMessage={catalog.errorMessage}
          onRetry={catalog.retryLoad}
          rankedPerfumes={catalog.rankedPerfumes}
          totalCatalogCount={catalog.perfumes.length}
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
          basedOnPerfumeLabel={catalog.basedOnPerfumeLabel}
          comparisonIds={comparison.comparisonIds}
          onUpdateAccordIntensity={catalog.updateAccordIntensity}
          onAddAccord={catalog.addAccordFilter}
          onRemoveAccord={catalog.removeAccordFilter}
          onToggleNote={catalog.toggleNoteFilter}
          onRemoveNote={catalog.removeNoteFilter}
          onClearNotes={catalog.clearNoteFilters}
          onClearAll={() => {
            catalog.clearAllFilters();
            pushBrowserRoute({ page: 'catalog' });
            showToast('Todos os filtros foram limpos.');
          }}
          onSearchChange={catalog.setSearchQuery}
          onCategoryChange={catalog.setCategoryFilter}
          onOriginChange={catalog.setOriginFilter}
          onBrandChange={catalog.setBrandFilter}
          onLineChange={catalog.setLineFilter}
          onConcentrationChange={catalog.setConcentrationFilter}
          onOccasionChange={catalog.setOccasionFilter}
          onClearBasedOnLabel={catalog.clearBasedOnLabel}
          onOpenDetail={openPerfumeDetail}
          onToggleCompare={handleToggleCompare}
          onOpenGuide={() => navigateTo('guide')}
          onOpenQuiz={() => navigateTo('quiz')}
        />
      )}

      {currentPage === 'quiz' && (
        <Suspense fallback={<LoadingState message="Carregando Quiz Olfativo..." />}>
          <QuizView
            stage={quiz.stage}
            mode={quiz.mode}
            preferences={quiz.preferences}
            activeQuestions={quiz.activeQuestions}
            currentIndex={quiz.currentIndex}
            currentQuestion={quiz.currentQuestion}
            answers={quiz.answers}
            answeredCount={quiz.answeredCount}
            report={quiz.report}
            isSubmitting={quiz.isSubmitting}
            comparisonIds={comparison.comparisonIds}
            onWearAudienceChange={quiz.setWearAudience}
            onAttractAudienceChange={quiz.setAttractAudience}
            onToggleRestriction={quiz.toggleRestriction}
            onStartQuiz={quiz.startQuiz}
            onAnswerQuestion={quiz.answerQuestion}
            onGoPrevious={quiz.goPrevious}
            onGoNext={quiz.goNext}
            onSubmitQuiz={quiz.submitQuiz}
            onOpenSavedReport={quiz.openSavedReport}
            onRestartToIntro={quiz.restartToIntro}
            onClearAndRestart={quiz.clearSavedAndRestart}
            onOpenDetail={openPerfumeDetail}
            onToggleCompare={handleToggleCompare}
            onApplyAccordsToCatalog={handleApplyQuizAccords}
          />
        </Suspense>
      )}

      {currentPage === 'detail' && selectedPerfume && (
        <Suspense fallback={<LoadingState message="Carregando ficha olfativa..." />}>
          <PerfumeDetailView
            key={selectedPerfume.id}
            perfume={selectedPerfume}
            allPerfumes={catalog.perfumes}
            isInComparison={comparison.comparisonIds.includes(selectedPerfume.id)}
            onBackToCatalog={() => {
              catalog.setBrandFilter('todas');
              setCurrentPage('catalog');
              pushBrowserRoute({ page: 'catalog' });
            }}
            onFilterByBrand={handleFilterByBrandFromBreadcrumb}
            onFilterByLine={handleFilterByLineFromBreadcrumb}
            onSelectPerfume={openPerfumeDetail}
            onSearchByAccords={handleSearchByAccords}
            onToggleCompare={handleToggleCompare}
            onOpenComparison={() => setIsComparisonOpen(true)}
          />
        </Suspense>
      )}

      {currentPage === 'guide' && (
        <Suspense fallback={<LoadingState message="Carregando Guia da Perfumaria..." />}>
          <PerfumeryGuideView
            content={education.content}
            status={education.status}
            errorMessage={education.errorMessage}
            onRetry={education.retryLoad}
            onExploreCategory={handleExploreCategory}
          />
        </Suspense>
      )}

      {isComparisonOpen && (
        <Suspense fallback={null}>
          <ComparisonModal
            isOpen={isComparisonOpen}
            perfumes={comparedPerfumes}
            onClose={() => setIsComparisonOpen(false)}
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
