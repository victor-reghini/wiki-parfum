import { useEffect, useRef, useState } from 'react';
import type {
  CatalogSortOption,
  RankedPerfume,
} from '../../../application/useCases/RankPerfumesUseCase';
import type {
  AccordName,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../../domain/entities/Perfume';
import type { PerfumeRatingsMap, PerfumeRatingValue } from '../../../domain/entities/Rating';
import type { AccordFilter } from '../../../domain/services/CompatibilityScorer';
import type { AudienceFilter } from '../../../domain/services/audienceFilterUtils';
import type { NoteOption } from '../../../domain/services/noteFilterUtils';
import type { PriceRangeFilter } from '../../../domain/services/perfumePriceUtils';
import type { RatingTasteProfile } from '../../../domain/services/RatingRecommendationScorer';
import { ACCORD_PALETTE } from '../../../infrastructure/data/accordPalette';
import type { AsyncStatus } from '../../hooks/usePerfumeCatalog';
import type { RatingStats } from '../../hooks/usePerfumeRatings';
import { EmptyState, ErrorState } from '../common/StateFeedback';
import { DoubleThumbUpIcon } from '../icons/AtelierIcons';
import { AccordSliderPanel } from './AccordSliderPanel';
import { PerfumeCard } from './PerfumeCard';

const PAGE_SIZE = 24;

interface CatalogViewProps {
  readonly status: AsyncStatus;
  readonly errorMessage: string | null;
  readonly onRetry: () => void;
  readonly rankedPerfumes: readonly RankedPerfume[];
  readonly totalCatalogCount: number;
  readonly isCatalogComplete: boolean;
  readonly isLoadingFull: boolean;
  readonly onEnsureFullCatalog: () => Promise<readonly Perfume[]>;
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters: readonly string[];
  readonly availableNotes: readonly NoteOption[];
  readonly searchQuery: string;
  readonly categoryFilter: 'todos' | PerfumeCategory;
  readonly originFilter: 'todas' | PerfumeOrigin;
  readonly audienceFilter: AudienceFilter;
  readonly brandFilter: 'todas' | string;
  readonly availableBrands: readonly string[];
  readonly lineFilter: 'todas' | string;
  readonly availableLines: readonly string[];
  readonly concentrationFilter: 'todas' | ConcentrationType;
  readonly occasionFilter: 'todas' | string;
  readonly priceRangeFilter: PriceRangeFilter;
  readonly recommendationFilter: boolean;
  readonly sortBy: CatalogSortOption;
  readonly hasNonDefaultSort: boolean;
  readonly basedOnPerfumeLabel: string | null;
  readonly comparisonIds: readonly string[];
  readonly favoriteIdSet: ReadonlySet<string>;
  readonly ratings: PerfumeRatingsMap;
  readonly ratingStats: RatingStats;
  readonly tasteProfile: RatingTasteProfile | null;
  readonly onUpdateAccordIntensity: (name: AccordName, value: number) => void;
  readonly onAddAccord: (name: AccordName) => void;
  readonly onRemoveAccord: (name: AccordName) => void;
  readonly onToggleNote: (noteName: string) => void;
  readonly onRemoveNote: (noteName: string) => void;
  readonly onClearNotes: () => void;
  readonly onClearAll: () => void;
  readonly onSearchChange: (value: string) => void;
  readonly onCategoryChange: (value: 'todos' | PerfumeCategory) => void;
  readonly onOriginChange: (value: 'todas' | PerfumeOrigin) => void;
  readonly onAudienceChange: (value: AudienceFilter) => void;
  readonly onBrandChange: (value: 'todas' | string) => void;
  readonly onLineChange: (value: 'todas' | string) => void;
  readonly onConcentrationChange: (value: 'todas' | ConcentrationType) => void;
  readonly onOccasionChange: (value: 'todas' | string) => void;
  readonly onPriceRangeChange: (value: PriceRangeFilter) => void;
  readonly onToggleRecommendationFilter: () => void;
  readonly onSortChange: (value: CatalogSortOption) => void;
  readonly onClearBasedOnLabel: () => void;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume: (perfumeId: string, rating: PerfumeRatingValue) => void;
  readonly onClearRatings: () => void;
  readonly onOpenGuide: () => void;
  readonly onOpenQuiz: () => void;
  readonly onOpenPhotoIdentifier?: () => void;
}

function CatalogSkeleton() {
  return (
    <section aria-label="Carregando catálogo" className="space-y-4">
      <div className="h-8 w-56 rounded-xl bg-sand animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="bg-white rounded-3xl border border-hairline p-5 sm:p-6 min-h-[260px] flex flex-col justify-between gap-4"
          >
            <div className="flex items-start gap-4">
              <div className="w-24 sm:w-28 h-32 rounded-2xl bg-alabaster border border-hairline shrink-0 animate-pulse" />
              <div className="flex-1 space-y-2.5">
                <div className="h-3 w-24 rounded bg-sand animate-pulse" />
                <div className="h-7 w-4/5 rounded-lg bg-sand animate-pulse" />
                <div className="h-4 w-2/3 rounded bg-alabaster animate-pulse" />
                <div className="h-10 w-full rounded bg-alabaster animate-pulse" />
              </div>
            </div>
            <div className="pt-4 border-t border-hairline flex items-center justify-between">
              <div className="h-9 w-28 rounded-xl bg-alabaster animate-pulse" />
              <div className="h-9 w-28 rounded-xl bg-sand animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function CatalogView({
  status,
  errorMessage,
  onRetry,
  rankedPerfumes,
  totalCatalogCount,
  isCatalogComplete,
  isLoadingFull,
  onEnsureFullCatalog,
  accordFilters,
  noteFilters,
  availableNotes,
  searchQuery,
  categoryFilter,
  originFilter,
  audienceFilter,
  brandFilter,
  availableBrands,
  lineFilter,
  availableLines,
  concentrationFilter,
  occasionFilter,
  priceRangeFilter,
  recommendationFilter,
  sortBy,
  hasNonDefaultSort,
  basedOnPerfumeLabel,
  comparisonIds,
  favoriteIdSet,
  ratings,
  ratingStats,
  tasteProfile,
  onUpdateAccordIntensity,
  onAddAccord,
  onRemoveAccord,
  onToggleNote,
  onRemoveNote,
  onClearNotes,
  onClearAll,
  onSearchChange,
  onCategoryChange,
  onOriginChange,
  onAudienceChange,
  onBrandChange,
  onLineChange,
  onConcentrationChange,
  onOccasionChange,
  onPriceRangeChange,
  onToggleRecommendationFilter,
  onSortChange,
  onClearBasedOnLabel,
  onOpenDetail,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
  onClearRatings,
  onOpenGuide,
  onOpenQuiz,
  onOpenPhotoIdentifier,
}: CatalogViewProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showAllRequested, setShowAllRequested] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const resultsSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setShowAllRequested(false);
  }, [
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
  ]);

  useEffect(() => {
    if (showAllRequested && isCatalogComplete) {
      setVisibleCount(rankedPerfumes.length);
    }
  }, [isCatalogComplete, rankedPerfumes.length, showAllRequested]);

  useEffect(() => {
    if (status !== 'ready' || isCatalogComplete) return undefined;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void onEnsureFullCatalog();
          observer.disconnect();
        }
      },
      { rootMargin: '250px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isCatalogComplete, onEnsureFullCatalog, status]);

  const hasActiveSliders = accordFilters.length > 0;
  const visiblePerfumes = rankedPerfumes.slice(0, visibleCount);
  const effectiveTotalMatches = isCatalogComplete ? rankedPerfumes.length : totalCatalogCount;
  const remainingCount = Math.max(0, effectiveTotalMatches - visiblePerfumes.length);

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-serif text-[clamp(2rem,4.5vw,2.9rem)] font-semibold text-charcoal leading-[1.08] tracking-tight">
            Busque perfumes por acordes e notas olfativas.
          </h1>
          <p className="text-sm text-slate leading-relaxed">
            Ajuste os controles deslizantes de acordes, filtre por notas da pirâmide para ranquear originais, similares e contratipos do mais compatível ao menos próximo, ou consulte o guia de concentrações e frascos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-end shrink-0">
          <button
            type="button"
            onClick={onOpenQuiz}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
          >
            Fazer Quiz Olfativo
          </button>
          <button
            type="button"
            onClick={onOpenGuide}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition"
          >
            Entender pirâmide e fixação
          </button>
        </div>
      </section>

      <AccordSliderPanel
        accordFilters={accordFilters}
        noteFilters={noteFilters}
        availableNotes={availableNotes}
        searchQuery={searchQuery}
        categoryFilter={categoryFilter}
        originFilter={originFilter}
        audienceFilter={audienceFilter}
        brandFilter={brandFilter}
        availableBrands={availableBrands}
        lineFilter={lineFilter}
        availableLines={availableLines}
        concentrationFilter={concentrationFilter}
        occasionFilter={occasionFilter}
        priceRangeFilter={priceRangeFilter}
        recommendationFilter={recommendationFilter}
        ratingsCount={ratingStats.totalCount}
        hasNonDefaultSort={hasNonDefaultSort}
        basedOnPerfumeLabel={basedOnPerfumeLabel}
        onToggleRecommendationFilter={onToggleRecommendationFilter}
        onInteractFilters={() => {
          if (!isCatalogComplete) {
            void onEnsureFullCatalog();
          }
        }}
        onSearchSubmit={() => {
          if (!isCatalogComplete) {
            void onEnsureFullCatalog();
          }
          resultsSectionRef.current?.scrollIntoView?.({
            behavior: 'smooth',
            block: 'start',
          });
        }}
        onOpenPhotoIdentifier={onOpenPhotoIdentifier}
        onUpdateAccordIntensity={onUpdateAccordIntensity}
        onAddAccord={onAddAccord}
        onRemoveAccord={onRemoveAccord}
        onToggleNote={onToggleNote}
        onRemoveNote={onRemoveNote}
        onClearNotes={onClearNotes}
        onClearAll={onClearAll}
        onSearchChange={onSearchChange}
        onCategoryChange={onCategoryChange}
        onOriginChange={onOriginChange}
        onAudienceChange={onAudienceChange}
        onBrandChange={onBrandChange}
        onLineChange={onLineChange}
        onConcentrationChange={onConcentrationChange}
        onOccasionChange={onOccasionChange}
        onPriceRangeChange={onPriceRangeChange}
        onClearBasedOnLabel={onClearBasedOnLabel}
      />

      {status === 'loading' && <CatalogSkeleton />}

      {status === 'error' && (
        <ErrorState
          title="Falha ao carregar o catálogo"
          description={errorMessage ?? 'Ocorreu um erro inesperado ao ler as fragrâncias.'}
          onRetry={onRetry}
        />
      )}

      {status === 'ready' && (
        <section
          id="resultados-catalogo"
          ref={resultsSectionRef}
          aria-label="Resultados do catálogo"
          className="space-y-4 sm:space-y-5 scroll-mt-20"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal">
                {hasActiveSliders
                  ? 'Ranking de Compatibilidade Olfativa'
                  : recommendationFilter
                    ? 'Recomendados para Você'
                    : 'Catálogo'}
              </h2>
              <p className="text-xs sm:text-sm text-slate mt-0.5">
                {isLoadingFull && !isCatalogComplete
                  ? 'Carregando catálogo completo para aplicar sua busca...'
                  : remainingCount > 0
                    ? `Exibindo ${visiblePerfumes.length} de ${effectiveTotalMatches} fragrâncias encontradas (catálogo total: ${totalCatalogCount})`
                    : hasActiveSliders
                      ? `Mostrando ${rankedPerfumes.length} de ${totalCatalogCount} fragrâncias ordenadas pelos ${accordFilters.length} acordes ativos`
                      : recommendationFilter
                        ? `Mostrando ${rankedPerfumes.length} fragrâncias alinhadas às suas ${ratingStats.totalCount} avaliações`
                        : `${rankedPerfumes.length} fragrâncias disponíveis para consulta`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {hasActiveSliders && rankedPerfumes.length > 0 && (
                <span className="text-xs font-semibold text-sage-dark bg-sage/12 px-3 py-1.5 rounded-xl">
                  Maior afinidade no topo
                </span>
              )}

              <button
                type="button"
                aria-pressed={recommendationFilter}
                onClick={onToggleRecommendationFilter}
                className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                  recommendationFilter
                    ? 'bg-charcoal text-white border-charcoal'
                    : 'bg-white text-charcoal border-hairline hover:bg-sand'
                }`}
              >
                <DoubleThumbUpIcon className="w-4 h-4 shrink-0" filled={recommendationFilter} />
                <span>Recomendados para você</span>
                {ratingStats.totalCount > 0 && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                      recommendationFilter ? 'bg-white/20 text-white' : 'bg-sand text-charcoal'
                    }`}
                  >
                    {ratingStats.totalCount}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-2 bg-white border border-hairline rounded-xl px-3 py-1 min-h-[44px]">
                <label
                  htmlFor="ordenar-catalogo"
                  className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate whitespace-nowrap"
                >
                  Ordenar
                </label>
                <select
                  id="ordenar-catalogo"
                  aria-label="Ordenar catálogo por"
                  value={sortBy}
                  onChange={(event) => {
                    if (!isCatalogComplete) {
                      void onEnsureFullCatalog();
                    }
                    onSortChange(event.target.value as CatalogSortOption);
                  }}
                  className="bg-transparent text-xs font-semibold text-charcoal focus:outline-none py-1 pr-1"
                >
                  {ratingStats.totalCount > 0 && (
                    <option value="recomendacao">Recomendados para você</option>
                  )}
                  {hasActiveSliders && <option value="afinidade">Maior afinidade</option>}
                  <option value="nome-asc">Nome (A-Z)</option>
                  <option value="nome-desc">Nome (Z-A)</option>
                  <option value="marca-asc">Marca (A-Z)</option>
                  <option value="marca-desc">Marca (Z-A)</option>
                  <option value="preco-asc">Menor preço</option>
                  <option value="preco-desc">Maior preço</option>
                </select>
              </div>
            </div>
          </div>

          {recommendationFilter && tasteProfile && (
            <div
              role="region"
              aria-label="Resumo do seu perfil de avaliações"
              className="bg-white rounded-2xl border border-gold/60 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-gold-ink">
                    Perfil das suas avaliações
                  </span>
                  <span className="text-slate">
                    {ratingStats.loveCount} Amei · {ratingStats.likeCount} Gostei ·{' '}
                    {ratingStats.dislikeCount} Não gostei
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {tasteProfile.topPreferredAccords.length > 0 && (
                    <>
                      <span className="text-[11px] font-semibold text-slate mr-0.5">
                        Priorizando:
                      </span>
                      {tasteProfile.topPreferredAccords.map((accord) => {
                        const palette = ACCORD_PALETTE[accord];
                        return (
                          <span
                            key={accord}
                            style={{ backgroundColor: palette.bg, color: palette.text }}
                            className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md capitalize"
                          >
                            {accord}
                          </span>
                        );
                      })}
                    </>
                  )}
                  {tasteProfile.topAvoidedAccords.length > 0 && (
                    <>
                      <span className="text-[11px] font-semibold text-slate ml-1.5 mr-0.5">
                        Evitando:
                      </span>
                      {tasteProfile.topAvoidedAccords.map((accord) => (
                        <span
                          key={accord}
                          className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-[#F9EFEE] text-[#8C3B32] border border-[#C9857C]/40 capitalize"
                        >
                          {accord}
                        </span>
                      ))}
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onToggleRecommendationFilter}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
                >
                  Desativar filtro
                </button>
                <button
                  type="button"
                  onClick={onClearRatings}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition"
                >
                  Limpar avaliações
                </button>
              </div>
            </div>
          )}

          {rankedPerfumes.length === 0 ? (
            <EmptyState
              title="Nenhum perfume encontrado com esses filtros"
              description="A combinação atual de busca, notas, marca, categoria e ocasião não retornou fragrâncias. Limpe os filtros para visualizar todo o catálogo."
              actionLabel="Mostrar todos os perfumes"
              onAction={onClearAll}
            />
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {visiblePerfumes.map((item, index) => (
                  <PerfumeCard
                    key={item.perfume.id}
                    item={item}
                    rankIndex={index}
                    hasActiveSliders={hasActiveSliders}
                    showCompatibility={
                      hasActiveSliders || recommendationFilter || sortBy === 'recomendacao'
                    }
                    activeAccordFilters={accordFilters}
                    activeNoteFilters={noteFilters}
                    isInComparison={comparisonIds.includes(item.perfume.id)}
                    isFavorite={favoriteIdSet.has(item.perfume.id)}
                    userRating={ratings[item.perfume.id] ?? null}
                    onOpenDetail={onOpenDetail}
                    onToggleCompare={onToggleCompare}
                    onToggleFavorite={onToggleFavorite}
                    onRatePerfume={onRatePerfume}
                  />
                ))}
              </div>

              {!isCatalogComplete && <div ref={sentinelRef} aria-hidden="true" className="h-1" />}

              {remainingCount > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isCatalogComplete) {
                        void onEnsureFullCatalog();
                      }
                      setVisibleCount((prev) => prev + PAGE_SIZE);
                    }}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                  >
                    Mostrar mais fragrâncias (restam {remainingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllRequested(true);
                      if (!isCatalogComplete) {
                        void onEnsureFullCatalog();
                      } else {
                        setVisibleCount(rankedPerfumes.length);
                      }
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-sand hover:bg-hairline border border-hairline text-charcoal text-xs font-semibold transition"
                  >
                    Ver todas ({effectiveTotalMatches})
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
