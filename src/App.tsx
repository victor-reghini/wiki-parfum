import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AccordWeight, Perfume, PerfumeCategory } from './domain/entities/Perfume';
import { appDependencies } from './infrastructure/di/container';
import {
  parseRouteFromSearch,
  pushBrowserRoute,
} from './infrastructure/navigation/urlNavigation';
import { CatalogView } from './presentation/components/catalog/CatalogView';
import { ComparisonModal } from './presentation/components/compare/ComparisonModal';
import { PerfumeDetailView } from './presentation/components/detail/PerfumeDetailView';
import { PerfumeryGuideView } from './presentation/components/guide/PerfumeryGuideView';
import { AppShell, type AppPage } from './presentation/components/layout/AppShell';
import { QuizView } from './presentation/components/quiz/QuizView';
import { useComparison } from './presentation/hooks/useComparison';
import { useEducationContent } from './presentation/hooks/useEducationContent';
import { useOlfactoryQuiz } from './presentation/hooks/useOlfactoryQuiz';
import { usePerfumeCatalog } from './presentation/hooks/usePerfumeCatalog';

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

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
      } else {
        setCurrentPage(route.page);
      }
      scrollToTop();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    catalog.applyBrandAndLineFilter,
    catalog.brandFilter,
    catalog.lineFilter,
    catalog.setBrandFilter,
    scrollToTop,
  ]);

  const navigateTo = useCallback(
    (page: AppPage) => {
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
      scrollToTop();
    },
    [
      catalog.brandFilter,
      catalog.lineFilter,
      catalog.perfumes,
      catalog.rankedPerfumes,
      scrollToTop,
      selectedPerfumeId,
    ],
  );

  const openPerfumeDetail = useCallback(
    (perfumeId: string) => {
      setSelectedPerfumeId(perfumeId);
      setCurrentPage('detail');
      pushBrowserRoute({ page: 'detail', perfumeId });
      scrollToTop();
    },
    [scrollToTop],
  );

  const handleFilterByBrandFromBreadcrumb = useCallback(
    (brand: string) => {
      catalog.applyBrandAndLineFilter(brand);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog', brand });
      scrollToTop();
    },
    [catalog, scrollToTop],
  );

  const handleFilterByLineFromBreadcrumb = useCallback(
    (brand: string, line: string) => {
      catalog.applyBrandAndLineFilter(brand, line);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog', brand, line });
      scrollToTop();
    },
    [catalog, scrollToTop],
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
      scrollToTop();
      showToast(`Acordes ajustados conforme ${perfume.name}.`);
    },
    [catalog, scrollToTop, showToast],
  );

  const handleExploreCategory = useCallback(
    (category: PerfumeCategory) => {
      catalog.clearAllFilters();
      catalog.setCategoryFilter(category);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      scrollToTop();
      showToast(`Catálogo filtrado por categoria: ${category}.`);
    },
    [catalog, scrollToTop, showToast],
  );

  const handleApplyQuizAccords = useCallback(
    (accords: readonly AccordWeight[]) => {
      catalog.applyAccordWeights(accords, 'Seu Relatório do Quiz Olfativo');
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      scrollToTop();
      showToast('Catálogo ordenado pelos acordes do seu Quiz Olfativo.');
    },
    [catalog, scrollToTop, showToast],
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
      )}

      {currentPage === 'detail' && selectedPerfume && (
        <PerfumeDetailView
          perfume={selectedPerfume}
          allPerfumes={catalog.perfumes}
          isInComparison={comparison.comparisonIds.includes(selectedPerfume.id)}
          onBackToCatalog={() => {
            catalog.setBrandFilter('todas');
            setCurrentPage('catalog');
            pushBrowserRoute({ page: 'catalog' });
            scrollToTop();
          }}
          onFilterByBrand={handleFilterByBrandFromBreadcrumb}
          onFilterByLine={handleFilterByLineFromBreadcrumb}
          onSelectPerfume={openPerfumeDetail}
          onSearchByAccords={handleSearchByAccords}
          onToggleCompare={handleToggleCompare}
          onOpenComparison={() => setIsComparisonOpen(true)}
        />
      )}

      {currentPage === 'guide' && (
        <PerfumeryGuideView
          content={education.content}
          status={education.status}
          errorMessage={education.errorMessage}
          onRetry={education.retryLoad}
          onExploreCategory={handleExploreCategory}
        />
      )}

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
    </AppShell>
  );
}
export default App;
