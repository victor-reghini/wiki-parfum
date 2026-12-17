import { useMemo, useState } from 'react';
import type { RankedPerfume } from '../../../application/useCases/RankPerfumesUseCase';
import type { Perfume } from '../../../domain/entities/Perfume';
import type { PerfumeRatingsMap, PerfumeRatingValue } from '../../../domain/entities/Rating';
import { getUniquePerfumeNotes, normalizeNoteText } from '../../../domain/services/noteFilterUtils';
import { PerfumeCard } from '../catalog/PerfumeCard';
import { EmptyState, LoadingState } from '../common/StateFeedback';
import { CloseIcon, HeartIcon, SearchIcon } from '../icons/AtelierIcons';

interface FavoritesViewProps {
  readonly favoritePerfumes: readonly Perfume[];
  readonly totalFavoriteIds: number;
  readonly isLoadingCatalog: boolean;
  readonly comparisonIds: readonly string[];
  readonly ratings: PerfumeRatingsMap;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume: (perfumeId: string, rating: PerfumeRatingValue) => void;
  readonly onClearFavorites: () => void;
  readonly onExploreCatalog: () => void;
}

const EMPTY_COMPATIBILITY = {
  score: 100,
  label: 'Favorito',
  tier: 'high' as const,
  matchedCount: 0,
  totalFilters: 0,
};

export function FavoritesView({
  favoritePerfumes,
  totalFavoriteIds,
  isLoadingCatalog,
  comparisonIds,
  ratings,
  onOpenDetail,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
  onClearFavorites,
  onExploreCatalog,
}: FavoritesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const normalizedQuery = normalizeNoteText(searchQuery);
  const filteredPerfumes = useMemo(() => {
    if (!normalizedQuery) return favoritePerfumes;

    return favoritePerfumes.filter((perfume) => {
      const searchable = [
        perfume.name,
        perfume.brand,
        perfume.line ?? '',
        perfume.olfactoryFamily,
        ...getUniquePerfumeNotes(perfume),
      ]
        .map(normalizeNoteText)
        .join(' ');
      return searchable.includes(normalizedQuery);
    });
  }, [favoritePerfumes, normalizedQuery]);

  const rankedItems: readonly RankedPerfume[] = useMemo(
    () =>
      filteredPerfumes.map((perfume) => ({
        perfume,
        compatibility: EMPTY_COMPATIBILITY,
      })),
    [filteredPerfumes],
  );

  return (
    <div className="atelier-fade-in space-y-6 sm:space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#B8685E]">
            <HeartIcon className="w-4 h-4" filled />
            <span>Sua Seleção Pessoal</span>
          </div>
          <h1 className="font-serif text-[clamp(2rem,4.5vw,2.85rem)] font-semibold text-charcoal leading-[1.08] tracking-tight">
            Perfumes Favoritos
          </h1>
          <p className="text-sm text-slate leading-relaxed">
            {totalFavoriteIds === 0
              ? 'Guarde aqui os perfumes que mais chamaram sua atenção para consultar notas, preços e comparações rapidamente.'
              : totalFavoriteIds === 1
                ? 'Você tem 1 fragrância salva na sua lista de favoritos neste dispositivo.'
                : `Você tem ${totalFavoriteIds} fragrâncias salvas na sua lista de favoritos neste dispositivo.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-end shrink-0">
          <button
            type="button"
            onClick={onExploreCatalog}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
          >
            Explorar catálogo
          </button>
          {totalFavoriteIds > 0 && (
            <button
              type="button"
              onClick={onClearFavorites}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition"
            >
              Limpar favoritos
            </button>
          )}
        </div>
      </section>

      {isLoadingCatalog && favoritePerfumes.length === 0 ? (
        <LoadingState message="Carregando seus perfumes favoritos..." />
      ) : totalFavoriteIds === 0 ? (
        <EmptyState
          title="Você ainda não salvou perfumes favoritos"
          description="Toque no ícone de coração em qualquer perfume do catálogo, ficha olfativa ou quiz para salvá-lo aqui e encontrar depois com facilidade."
          actionLabel="Explorar catálogo"
          onAction={onExploreCatalog}
        />
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {isLoadingCatalog && (
            <p className="text-xs text-slate bg-white border border-hairline rounded-2xl px-4 py-3">
              Sincronizando o catálogo completo para exibir todos os seus perfumes salvos...
            </p>
          )}

          {favoritePerfumes.length > 1 && (
            <div className="relative max-w-md">
              <SearchIcon className="w-4 h-4 text-slate absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Filtrar favoritos"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Filtrar seus favoritos por nome, marca ou nota..."
                className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl bg-white border border-hairline text-sm text-charcoal placeholder:text-slate focus:border-sage focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca nos favoritos"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand transition"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {rankedItems.length === 0 ? (
            <EmptyState
              title="Nenhum favorito corresponde à sua busca"
              description="Nenhum perfume salvo combinou com o termo digitado. Limpe o campo de filtro para ver todos os favoritos."
              actionLabel="Mostrar todos os favoritos"
              onAction={() => setSearchQuery('')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {rankedItems.map((item, index) => (
                <PerfumeCard
                  key={item.perfume.id}
                  item={item}
                  rankIndex={index}
                  hasActiveSliders={false}
                  activeAccordFilters={[]}
                  activeNoteFilters={[]}
                  isInComparison={comparisonIds.includes(item.perfume.id)}
                  isFavorite={true}
                  userRating={ratings[item.perfume.id] ?? null}
                  onOpenDetail={onOpenDetail}
                  onToggleCompare={onToggleCompare}
                  onToggleFavorite={onToggleFavorite}
                  onRatePerfume={onRatePerfume}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
