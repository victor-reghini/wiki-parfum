import { useEffect, useState } from 'react';
import type { RankedPerfume } from '../../../application/useCases/RankPerfumesUseCase';
import type {
  AccordName,
  ConcentrationType,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../../domain/entities/Perfume';
import type { AccordFilter } from '../../../domain/services/CompatibilityScorer';
import type { NoteOption } from '../../../domain/services/noteFilterUtils';
import type { AsyncStatus } from '../../hooks/usePerfumeCatalog';
import { EmptyState, ErrorState, LoadingState } from '../common/StateFeedback';
import { AccordSliderPanel } from './AccordSliderPanel';
import { PerfumeCard } from './PerfumeCard';

const PAGE_SIZE = 24;

interface CatalogViewProps {
  readonly status: AsyncStatus;
  readonly errorMessage: string | null;
  readonly onRetry: () => void;
  readonly rankedPerfumes: readonly RankedPerfume[];
  readonly totalCatalogCount: number;
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters: readonly string[];
  readonly availableNotes: readonly NoteOption[];
  readonly searchQuery: string;
  readonly categoryFilter: 'todos' | PerfumeCategory;
  readonly originFilter: 'todas' | PerfumeOrigin;
  readonly brandFilter: 'todas' | string;
  readonly availableBrands: readonly string[];
  readonly lineFilter: 'todas' | string;
  readonly availableLines: readonly string[];
  readonly concentrationFilter: 'todas' | ConcentrationType;
  readonly occasionFilter: 'todas' | string;
  readonly basedOnPerfumeLabel: string | null;
  readonly comparisonIds: readonly string[];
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
  readonly onBrandChange: (value: 'todas' | string) => void;
  readonly onLineChange: (value: 'todas' | string) => void;
  readonly onConcentrationChange: (value: 'todas' | ConcentrationType) => void;
  readonly onOccasionChange: (value: 'todas' | string) => void;
  readonly onClearBasedOnLabel: () => void;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onOpenGuide: () => void;
  readonly onOpenQuiz: () => void;
}

export function CatalogView({
  status,
  errorMessage,
  onRetry,
  rankedPerfumes,
  totalCatalogCount,
  accordFilters,
  noteFilters,
  availableNotes,
  searchQuery,
  categoryFilter,
  originFilter,
  brandFilter,
  availableBrands,
  lineFilter,
  availableLines,
  concentrationFilter,
  occasionFilter,
  basedOnPerfumeLabel,
  comparisonIds,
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
  onBrandChange,
  onLineChange,
  onConcentrationChange,
  onOccasionChange,
  onClearBasedOnLabel,
  onOpenDetail,
  onToggleCompare,
  onOpenGuide,
  onOpenQuiz,
}: CatalogViewProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    searchQuery,
    categoryFilter,
    originFilter,
    brandFilter,
    lineFilter,
    concentrationFilter,
    occasionFilter,
    accordFilters,
    noteFilters,
  ]);

  const hasActiveSliders = accordFilters.length > 0;
  const visiblePerfumes = rankedPerfumes.slice(0, visibleCount);
  const remainingCount = Math.max(0, rankedPerfumes.length - visiblePerfumes.length);

  return (
    <div className="atelier-fade-in space-y-6 sm:space-y-8">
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
        brandFilter={brandFilter}
        availableBrands={availableBrands}
        lineFilter={lineFilter}
        availableLines={availableLines}
        concentrationFilter={concentrationFilter}
        occasionFilter={occasionFilter}
        basedOnPerfumeLabel={basedOnPerfumeLabel}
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
        onBrandChange={onBrandChange}
        onLineChange={onLineChange}
        onConcentrationChange={onConcentrationChange}
        onOccasionChange={onOccasionChange}
        onClearBasedOnLabel={onClearBasedOnLabel}
      />

      {status === 'loading' && <LoadingState message="Carregando catálogo de fragrâncias..." />}

      {status === 'error' && (
        <ErrorState
          title="Falha ao carregar o catálogo"
          description={errorMessage ?? 'Ocorreu um erro inesperado ao ler as fragrâncias.'}
          onRetry={onRetry}
        />
      )}

      {status === 'ready' && (
        <section aria-label="Resultados do catálogo" className="space-y-4 sm:space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal">
                {hasActiveSliders ? 'Ranking de Compatibilidade Olfativa' : 'Catálogo Curado'}
              </h2>
              <p className="text-xs sm:text-sm text-slate mt-0.5">
                {remainingCount > 0
                  ? `Exibindo ${visiblePerfumes.length} de ${rankedPerfumes.length} fragrâncias encontradas (catálogo total: ${totalCatalogCount})`
                  : hasActiveSliders
                    ? `Mostrando ${rankedPerfumes.length} de ${totalCatalogCount} fragrâncias ordenadas pelos ${accordFilters.length} acordes ativos`
                    : `${rankedPerfumes.length} fragrâncias disponíveis para consulta`}
              </p>
            </div>

            {hasActiveSliders && rankedPerfumes.length > 0 && (
              <span className="text-xs font-semibold text-sage-dark bg-sage/12 px-3 py-1 rounded-lg">
                Maior afinidade no topo
              </span>
            )}
          </div>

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
                    activeAccordFilters={accordFilters}
                    activeNoteFilters={noteFilters}
                    isInComparison={comparisonIds.includes(item.perfume.id)}
                    onOpenDetail={onOpenDetail}
                    onToggleCompare={onToggleCompare}
                  />
                ))}
              </div>

              {remainingCount > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                  >
                    Mostrar mais fragrâncias (restam {remainingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(rankedPerfumes.length)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-sand hover:bg-hairline border border-hairline text-charcoal text-xs font-semibold transition"
                  >
                    Ver todas ({rankedPerfumes.length})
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
