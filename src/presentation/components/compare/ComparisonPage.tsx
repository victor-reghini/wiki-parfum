import type { Perfume } from '../../../domain/entities/Perfume';
import { LoadingState } from '../common/StateFeedback';
import { CompareScaleIcon } from '../icons/AtelierIcons';
import { ComparisonContent } from './ComparisonContent';

interface ComparisonPageProps {
  readonly perfumes: readonly Perfume[];
  readonly isLoadingCatalog?: boolean;
  readonly onRemove: (perfumeId: string) => void;
  readonly onClear: () => void;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onExploreCatalog: () => void;
}

export function ComparisonPage({
  perfumes,
  isLoadingCatalog = false,
  onRemove,
  onClear,
  onOpenDetail,
  onExploreCatalog,
}: ComparisonPageProps) {
  return (
    <div className="atelier-fade-in space-y-6 sm:space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-sage">
            <CompareScaleIcon className="w-4 h-4" />
            <span>Curadoria lado a lado</span>
          </div>
          <h1 className="font-serif text-[clamp(2rem,4.5vw,2.85rem)] font-semibold text-charcoal leading-[1.08] tracking-tight">
            Mesa Comparadora ({perfumes.length}/3)
          </h1>
          <p className="text-sm text-slate leading-relaxed">
            Compare concentração, fixação, acordes, pirâmide olfativa e faixa de preço.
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
          {perfumes.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-sand border border-hairline text-xs font-semibold text-slate hover:text-charcoal transition"
            >
              Limpar tudo
            </button>
          )}
        </div>
      </section>

      {isLoadingCatalog && perfumes.length === 0 ? (
        <LoadingState message="Carregando perfumes para comparação..." />
      ) : (
        <ComparisonContent
          perfumes={perfumes}
          onRemove={onRemove}
          onSelectPerfume={onOpenDetail}
          emptyActionLabel="Explorar catálogo"
          onEmptyAction={onExploreCatalog}
        />
      )}
    </div>
  );
}
