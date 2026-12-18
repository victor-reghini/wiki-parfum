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
import { buildQuizResultSummary } from './application/useCases/SyncUserDataUseCase';
import type { AccordWeight, Perfume, PerfumeCategory } from './domain/entities/Perfume';
import type { QuizReport } from './domain/entities/Quiz';
import type { PerfumeRatingValue } from './domain/entities/Rating';
import type { SavedQuizState } from './domain/repositories/QuizStorage';
import { appDependencies, type AppDependencies } from './infrastructure/di/container';
import {
  parseRouteFromLocation,
  pushBrowserRoute,
} from './infrastructure/navigation/urlNavigation';
import {
  SITE_ORIGIN,
  applyDocumentSeo,
  buildPerfumeDetailSeo,
} from './infrastructure/seo/documentSeo';
import { CatalogView } from './presentation/components/catalog/CatalogView';
import { LoadingState } from './presentation/components/common/StateFeedback';
import { AppShell, type AppPage } from './presentation/components/layout/AppShell';
import { useComparison } from './presentation/hooks/useComparison';
import { useFavorites } from './presentation/hooks/useFavorites';
import { usePerfumeCatalog } from './presentation/hooks/usePerfumeCatalog';
import { usePerfumeRatings } from './presentation/hooks/usePerfumeRatings';
import { useUserAccount } from './presentation/hooks/useUserAccount';

const ComparisonModal = lazy(() =>
  import('./presentation/components/compare/ComparisonModal').then((module) => ({
    default: module.ComparisonModal,
  })),
);

const ComparisonPage = lazy(() =>
  import('./presentation/components/compare/ComparisonPage').then((module) => ({
    default: module.ComparisonPage,
  })),
);

const AuthModal = lazy(() =>
  import('./presentation/components/auth/AuthModal').then((module) => ({
    default: module.AuthModal,
  })),
);

const SyncLocalDataModal = lazy(() =>
  import('./presentation/components/auth/SyncLocalDataModal').then((module) => ({
    default: module.SyncLocalDataModal,
  })),
);

const AccountModal = lazy(() =>
  import('./presentation/components/auth/AccountModal').then((module) => ({
    default: module.AccountModal,
  })),
);

const PhotoIdentifierModal = lazy(() =>
  import('./presentation/components/catalog/PhotoIdentifierModal').then((module) => ({
    default: module.PhotoIdentifierModal,
  })),
);

const AdminPanelView = lazy(() =>
  import('./presentation/components/admin/AdminPanelView').then((module) => ({
    default: module.AdminPanelView,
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

interface AppProps {
  readonly dependencies?: AppDependencies;
}

export function App({ dependencies = appDependencies }: AppProps = {}) {
  const perfumeRatings = usePerfumeRatings(dependencies);
  const catalog = usePerfumeCatalog(dependencies, perfumeRatings.ratings);
  const comparison = useComparison(dependencies);
  const favorites = useFavorites(dependencies);

  const initialRouteRef = useRef(
    parseRouteFromLocation(
      typeof window !== 'undefined' ? window.location.pathname : '/',
      typeof window !== 'undefined' ? window.location.search : '',
    ),
  );
  const initialRoute = initialRouteRef.current;

  const [currentPage, setCurrentPage] = useState<AppPage>(initialRoute.page);
  const [selectedPerfumeId, setSelectedPerfumeId] = useState<string>(
    initialRoute.page === 'detail' ? initialRoute.perfumeId : 'le-beau-paradise-garden',
  );
  const [hydratedPerfumes, setHydratedPerfumes] = useState<Readonly<Record<string, Perfume>>>({});
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isPhotoIdentifierOpen, setIsPhotoIdentifierOpen] = useState(false);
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

  const account = useUserAccount({
    dependencies,
    replaceFavorites: favorites.replaceFavorites,
    replaceComparison: comparison.replaceComparison,
    replaceRatings: perfumeRatings.replaceRatings,
    onToast: showToast,
  });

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
      const route = parseRouteFromLocation(window.location.pathname, window.location.search);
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
        account.scheduleCloudSync();
        showToast('Perfume adicionado à mesa comparadora.');
      } else if (result === 'removed') {
        account.scheduleCloudSync();
        showToast('Perfume removido da mesa comparadora.');
      } else {
        showToast('Limite de 3 fragrâncias no comparador atingido. Remova uma para trocar.');
      }
    },
    [account, comparison, showToast],
  );

  const handleToggleFavorite = useCallback(
    (perfumeId: string) => {
      const status = favorites.toggleFavorite(perfumeId);
      account.scheduleCloudSync();
      showToast(
        status === 'added' ? 'Perfume salvo nos favoritos.' : 'Perfume removido dos favoritos.',
      );
    },
    [account, favorites, showToast],
  );

  const handleClearFavorites = useCallback(() => {
    favorites.clearFavorites();
    account.scheduleCloudSync();
    showToast('Lista de favoritos limpa.');
  }, [account, favorites, showToast]);

  const handleRatePerfume = useCallback(
    (perfumeId: string, rating: PerfumeRatingValue) => {
      const next = perfumeRatings.ratePerfume(perfumeId, rating);
      account.scheduleCloudSync();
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
    [account, perfumeRatings, showToast],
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
    account.scheduleCloudSync();
    showToast('Todas as avaliações foram limpas.');
  }, [account, perfumeRatings, showToast]);

  const handleQuizEvaluated = useCallback(
    (quizState: SavedQuizState, report: QuizReport) => {
      const quizResult = buildQuizResultSummary(report);
      dependencies.localSyncMetadata.saveQuizResultSummary(quizResult);
      account.scheduleCloudSync({ quizState, quizResult });
    },
    [account, dependencies.localSyncMetadata],
  );

  const handleQuizCleared = useCallback(() => {
    dependencies.localSyncMetadata.saveQuizResultSummary(null);
    account.scheduleCloudSync({ quizState: null, quizResult: null });
  }, [account, dependencies.localSyncMetadata]);

  const handleSearchByAccords = useCallback(
    (perfume: Perfume) => {
      catalog.loadFromPerfume(perfume);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      showToast(`Acordes ajustados conforme ${perfume.name}.`);
    },
    [catalog, showToast],
  );

  const handleSearchByNotes = useCallback(
    (perfume: Perfume) => {
      catalog.loadNotesFromPerfume(perfume);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      showToast(`Notas filtradas conforme ${perfume.name}, ordenadas por notas em comum.`);
    },
    [catalog, showToast],
  );

  const handleSearchBySingleNote = useCallback(
    (note: string) => {
      catalog.loadSingleNoteFilter(note);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      showToast(`Catálogo filtrado pela nota ${note}.`);
    },
    [catalog, showToast],
  );

  const handleSearchByOccasion = useCallback(
    (occasion: string) => {
      catalog.loadOccasionFilter(occasion);
      setCurrentPage('catalog');
      pushBrowserRoute({ page: 'catalog' });
      showToast(`Catálogo filtrado por ocasião: ${occasion}.`);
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
        void dependencies.getCatalog.findById(selectedPerfumeId).then((loaded) => {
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
    } else if (currentPage === 'admin' && !catalog.isCatalogComplete) {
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
    dependencies.getCatalog,
    favoritePerfumes.length,
    favorites.favoriteIds.length,
    selectedPerfume,
    selectedPerfumeId,
  ]);

  useEffect(() => {
    if ((isComparisonOpen || currentPage === 'compare') && !catalog.isCatalogComplete) {
      void catalog.ensureFullCatalog();
    }
  }, [catalog, currentPage, isComparisonOpen]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (currentPage === 'detail' && selectedPerfume) {
      applyDocumentSeo(buildPerfumeDetailSeo(selectedPerfume));
    } else if (currentPage === 'favorites') {
      applyDocumentSeo({
        title: 'Favoritos | Wiki Parfum',
        description:
          'Sua seleção pessoal de perfumes favoritos salvos no Wiki Parfum para comparar notas, fixação e preços.',
        canonicalPath: '/favoritos',
        robots: 'noindex, follow',
        jsonLd: null,
      });
    } else if (currentPage === 'compare') {
      applyDocumentSeo({
        title: 'Comparador de Perfumes | Wiki Parfum',
        description:
          'Compare até 3 perfumes lado a lado por acordes, pirâmide olfativa, fixação, projeção e faixa de preço no Brasil.',
        canonicalPath: '/comparar',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Comparador de Perfumes | Wiki Parfum',
          url: `${SITE_ORIGIN}/comparar`,
          inLanguage: 'pt-BR',
        },
      });
    } else if (currentPage === 'quiz') {
      applyDocumentSeo({
        title: 'Quiz Olfativo | Descubra seu Perfume Ideal - Wiki Parfum',
        description:
          'Responda ao Quiz Olfativo do Wiki Parfum e encontre perfumes nacionais, importados e contratipos sob medida para o seu estilo.',
        canonicalPath: '/quiz',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Quiz Olfativo | Wiki Parfum',
          url: `${SITE_ORIGIN}/quiz`,
          inLanguage: 'pt-BR',
        },
      });
    } else if (currentPage === 'guide') {
      applyDocumentSeo({
        title: 'Guia da Perfumaria: Pirâmide, Fixação e Concentrações | Wiki Parfum',
        description:
          'Entenda a diferença entre Body Splash, Deo Colônia, EDT, EDP e Parfum, pirâmide olfativa e dicas para fazer o perfume durar mais.',
        canonicalPath: '/guia',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: 'Guia da Perfumaria: Pirâmide, Fixação e Concentrações',
          url: `${SITE_ORIGIN}/guia`,
          inLanguage: 'pt-BR',
        },
      });
    } else if (currentPage === 'admin') {
      applyDocumentSeo({
        title: 'Painel Administrativo | Wiki Parfum',
        description: 'Gerenciamento editorial do catálogo Wiki Parfum.',
        canonicalPath: '/admin',
        robots: 'noindex, nofollow',
        jsonLd: null,
      });
    } else if (catalog.brandFilter !== 'todas') {
      applyDocumentSeo({
        title: `Perfumes ${catalog.brandFilter} | Catálogo, Notas e Preços - Wiki Parfum`,
        description: `Explore todos os perfumes da marca ${catalog.brandFilter} no Wiki Parfum, com notas olfativas, acordes, fixação e links de compra.`,
        canonicalPath: `/?marca=${encodeURIComponent(catalog.brandFilter)}`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `Perfumes ${catalog.brandFilter}`,
          url: `${SITE_ORIGIN}/?marca=${encodeURIComponent(catalog.brandFilter)}`,
          inLanguage: 'pt-BR',
        },
      });
    } else {
      applyDocumentSeo({
        title: 'Wiki Parfum - Enciclopédia, Quiz Olfativo e Catálogo de Perfumes',
        description:
          'Descubra perfumes nacionais e internacionais por acordes e notas olfativas. Compare originais, similares e contratipos e faça o Quiz Olfativo.',
        canonicalPath: '/',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Wiki Parfum',
          url: `${SITE_ORIGIN}/`,
          inLanguage: 'pt-BR',
          description:
            'Descubra perfumes nacionais e internacionais por acordes e notas olfativas. Compare originais, similares e contratipos e faça o Quiz Olfativo.',
        },
      });
    }
  }, [catalog.brandFilter, currentPage, selectedPerfume]);

  const comparedPerfumes = useMemo(() => {
    return comparison.comparisonIds
      .map(
        (id) =>
          hydratedPerfumes[id] ?? catalog.perfumes.find((perfume) => perfume.id === id),
      )
      .filter((perfume): perfume is Perfume => perfume !== undefined);
  }, [catalog.perfumes, comparison.comparisonIds, hydratedPerfumes]);

  const handleOpenComparison = useCallback(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 767px)').matches
    ) {
      navigateTo('compare');
      return;
    }
    setIsComparisonOpen(true);
  }, [navigateTo]);
  const handleCloseComparison = useCallback(() => setIsComparisonOpen(false), []);
  const handleClearComparison = useCallback(() => {
    comparison.clearComparison();
    account.scheduleCloudSync();
    showToast('Mesa comparadora esvaziada.');
  }, [account, comparison, showToast]);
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
  const handleOpenAuth = useCallback(() => setIsAuthModalOpen(true), []);
  const handleCloseAuth = useCallback(() => setIsAuthModalOpen(false), []);
  const handleOpenAccount = useCallback(() => setIsAccountModalOpen(true), []);
  const handleCloseAccount = useCallback(() => setIsAccountModalOpen(false), []);
  const handleOpenAdmin = useCallback(() => navigateTo('admin'), [navigateTo]);
  const loadAllAdminProfiles = useCallback(
    () => dependencies.userProfileRepository.listAllProfiles(),
    [dependencies.userProfileRepository],
  );
  const loadAdminUids = useCallback(
    () => dependencies.userProfileRepository.listAdminUids(),
    [dependencies.userProfileRepository],
  );
  const handleAdminGrantAdmin = useCallback(
    async (uid: string, email: string) => {
      await dependencies.userProfileRepository.grantAdmin(uid, email);
      showToast('Usuário promovido a administrador.');
    },
    [dependencies.userProfileRepository, showToast],
  );
  const handleAdminRevokeAdmin = useCallback(
    async (uid: string) => {
      await dependencies.userProfileRepository.revokeAdmin(uid);
      showToast('Permissão de administrador removida.');
    },
    [dependencies.userProfileRepository, showToast],
  );
  const handleAdminDeleteUserProfile = useCallback(
    async (uid: string) => {
      await dependencies.userProfileRepository.deleteUserProfile(uid);
      showToast('Usuário removido do painel administrativo.');
    },
    [dependencies.userProfileRepository, showToast],
  );
  const handleAdminFindPerfumeById = useCallback(
    (perfumeId: string) => dependencies.getCatalog.findById(perfumeId),
    [dependencies.getCatalog],
  );
  const handleAdminUpsertPerfume = useCallback(
    async (perfume: Perfume, imageFile?: File | null) => {
      const currentCatalog = catalog.isCatalogComplete
        ? catalog.perfumes
        : await catalog.ensureFullCatalog();
      const result = await dependencies.adminCatalogRepository.upsertPerfume(
        perfume,
        currentCatalog,
        imageFile,
      );
      dependencies.getCatalog.applyCatalogUpdate(result.catalog, result.perfume);
      setHydratedPerfumes((prev) => ({
        ...prev,
        [result.perfume.id]: result.perfume,
      }));
      showToast(
        result.publishedToStorage
          ? 'Perfume salvo e catálogo publicado.'
          : 'Perfume salvo no catálogo.',
      );
    },
    [catalog, dependencies.adminCatalogRepository, dependencies.getCatalog, showToast],
  );
  const handleAdminDeletePerfume = useCallback(
    async (perfumeId: string) => {
      const currentCatalog = catalog.isCatalogComplete
        ? catalog.perfumes
        : await catalog.ensureFullCatalog();
      const result = await dependencies.adminCatalogRepository.deletePerfume(
        perfumeId,
        currentCatalog,
      );
      dependencies.getCatalog.applyCatalogUpdate(result.catalog, undefined, perfumeId);
      setHydratedPerfumes((prev) => {
        if (!(perfumeId in prev)) return prev;
        const next = { ...prev };
        delete next[perfumeId];
        return next;
      });
      showToast(
        result.publishedToStorage
          ? 'Perfume removido e catálogo atualizado.'
          : 'Perfume removido do catálogo.',
      );
    },
    [catalog, dependencies.adminCatalogRepository, dependencies.getCatalog, showToast],
  );

  return (
    <AppShell
      currentPage={currentPage}
      onNavigate={navigateTo}
      comparisonCount={comparedPerfumes.length}
      favoritesCount={favorites.favoriteIds.length}
      currentUser={account.user}
      isSyncingAccount={account.isSyncing}
      hasPendingLocalSync={Boolean(account.pendingLocalSync && account.hasDismissedPendingSync)}
      onOpenComparison={handleOpenComparison}
      onOpenAuth={handleOpenAuth}
      onOpenAccount={handleOpenAccount}
      onSignOut={account.signOut}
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
          audienceFilter={catalog.audienceFilter}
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
          onAudienceChange={catalog.setAudienceFilter}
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
          onOpenPhotoIdentifier={() => setIsPhotoIdentifierOpen(true)}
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

      {currentPage === 'compare' && (
        <Suspense fallback={<LoadingState message="Carregando comparador..." />}>
          <ComparisonPage
            perfumes={comparedPerfumes}
            isLoadingCatalog={
              catalog.status === 'loading' ||
              (catalog.isLoadingFull && comparedPerfumes.length < comparison.comparisonIds.length)
            }
            onRemove={handleToggleCompare}
            onClear={handleClearComparison}
            onOpenDetail={openPerfumeDetail}
            onExploreCatalog={handleExploreCatalog}
          />
        </Suspense>
      )}

      {currentPage === 'quiz' && (
        <Suspense fallback={<LoadingState message="Carregando Quiz Olfativo..." />}>
          <QuizPage
            key={account.quizSyncVersion}
            dependencies={dependencies}
            comparisonIds={comparison.comparisonIds}
            favoriteIds={favorites.favoriteIds}
            ratings={perfumeRatings.ratings}
            onOpenDetail={openPerfumeDetail}
            onToggleCompare={handleToggleCompare}
            onToggleFavorite={handleToggleFavorite}
            onRatePerfume={handleRatePerfume}
            onApplyAccordsToCatalog={handleApplyQuizAccords}
            onQuizEvaluated={handleQuizEvaluated}
            onQuizCleared={handleQuizCleared}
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
              onSearchByNotes={handleSearchByNotes}
              onSearchBySingleNote={handleSearchBySingleNote}
              onSearchByOccasion={handleSearchByOccasion}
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

      {currentPage === 'admin' && (
        <Suspense fallback={<LoadingState message="Carregando Painel Administrativo..." />}>
          <AdminPanelView
            currentUser={account.user}
            allPerfumes={catalog.perfumes}
            totalCatalogCount={catalog.totalCatalogCount}
            isLoadingCatalog={catalog.isLoadingFull || catalog.status === 'loading'}
            loadAllProfiles={loadAllAdminProfiles}
            loadAdminUids={loadAdminUids}
            onGrantAdmin={handleAdminGrantAdmin}
            onRevokeAdmin={handleAdminRevokeAdmin}
            onDeleteUserProfile={handleAdminDeleteUserProfile}
            onFindPerfumeById={handleAdminFindPerfumeById}
            onUpsertPerfume={handleAdminUpsertPerfume}
            onDeletePerfume={handleAdminDeletePerfume}
            onOpenAuth={handleOpenAuth}
            onOpenDetail={openPerfumeDetail}
          />
        </Suspense>
      )}

      {isComparisonOpen && (
        <Suspense fallback={null}>
          <ComparisonModal
            isOpen={isComparisonOpen}
            perfumes={comparedPerfumes}
            onClose={handleCloseComparison}
            onRemove={handleToggleCompare}
            onClear={handleClearComparison}
            onOpenDetail={openPerfumeDetail}
          />
        </Suspense>
      )}

      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            authGateway={dependencies.authGateway}
            onClose={handleCloseAuth}
            onSuccess={showToast}
          />
        </Suspense>
      )}

      {account.pendingLocalSync && !account.hasDismissedPendingSync && (
        <Suspense fallback={null}>
          <SyncLocalDataModal
            isOpen={true}
            pendingSync={account.pendingLocalSync}
            onConfirmSync={account.confirmSyncLocalToAccount}
            onDeclineUseCloud={account.declineSyncUseAccountData}
            onDismiss={account.dismissPendingSync}
          />
        </Suspense>
      )}

      {isPhotoIdentifierOpen && (
        <Suspense fallback={null}>
          <PhotoIdentifierModal
            isOpen={isPhotoIdentifierOpen}
            isAuthenticated={Boolean(account.user)}
            gateway={dependencies.photoIdentifierGateway}
            perfumes={catalog.perfumes}
            isCatalogComplete={catalog.isCatalogComplete}
            onEnsureFullCatalog={catalog.ensureFullCatalog}
            onOpenAuth={handleOpenAuth}
            onSelectPerfume={openPerfumeDetail}
            onSearchQuery={(query) => {
              catalog.clearAllFilters();
              catalog.setSearchQuery(query);
              setCurrentPage('catalog');
              pushBrowserRoute({ page: 'catalog' });
              showToast(`Buscando "${query}" no catálogo.`);
            }}
            onClose={() => setIsPhotoIdentifierOpen(false)}
          />
        </Suspense>
      )}

      {isAccountModalOpen && (
        <Suspense fallback={null}>
          <AccountModal
            isOpen={isAccountModalOpen}
            user={account.user}
            favoritesCount={favorites.favoriteIds.length}
            ratingsCount={perfumeRatings.ratingStats.totalCount}
            hasQuiz={account.hasSavedQuiz}
            isSyncing={account.isSyncing}
            hasPendingSync={Boolean(account.pendingLocalSync && account.hasDismissedPendingSync)}
            onClose={handleCloseAccount}
            onUpdateDisplayName={account.updateDisplayName}
            onReopenPendingSync={account.reopenPendingSync}
            onOpenAdmin={handleOpenAdmin}
            onSignOut={account.signOut}
          />
        </Suspense>
      )}
    </AppShell>
  );
}
export default App;
