import type { Perfume } from '../../../domain/entities/Perfume';
import { resolvePerfumeOwnPriceRange } from '../../../domain/services/perfumePriceUtils';
import { ACCORD_PALETTE } from '../../../infrastructure/data/accordPalette';
import { PerfumeBottleMedia } from '../common/PerfumeBottleMedia';
import { PriceTierBadge } from '../common/PriceTierBadge';
import { CloseIcon } from '../icons/AtelierIcons';

interface ComparisonContentProps {
  readonly perfumes: readonly Perfume[];
  readonly onRemove: (perfumeId: string) => void;
  readonly onSelectPerfume: (perfumeId: string) => void;
  readonly emptyActionLabel: string;
  readonly onEmptyAction: () => void;
}

export function ComparisonContent({
  perfumes,
  onRemove,
  onSelectPerfume,
  emptyActionLabel,
  onEmptyAction,
}: ComparisonContentProps) {
  if (perfumes.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-hairline p-8 text-center space-y-3">
        <h3 className="font-serif text-xl font-semibold text-charcoal">
          Nenhuma fragrância selecionada ainda
        </h3>
        <p className="text-xs sm:text-sm text-slate max-w-md mx-auto leading-relaxed">
          Toque em &quot;Comparar&quot; nos cards do catálogo ou na ficha de qualquer perfume para
          analisar até três opções lado a lado (por exemplo, um Original contra seu Similar e seu
          Inspirado).
        </p>
        <button
          type="button"
          onClick={onEmptyAction}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-charcoal text-white text-xs font-semibold hover:bg-charcoal/90 transition"
        >
          {emptyActionLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      {perfumes.map((perfume) => (
        <article
          key={perfume.id}
          className="bg-white rounded-2xl border border-hairline p-4 sm:p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <PerfumeBottleMedia perfume={perfume} size="sm" />
                <div className="min-w-0">
                  <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block truncate">
                    {perfume.brand}
                  </span>
                  <h3 className="font-serif text-xl font-semibold text-charcoal leading-tight">
                    {perfume.name}
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-sage">
                      {perfume.category}
                    </span>
                    <span className="text-[11px] text-slate">· {perfume.origin}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onRemove(perfume.id)}
                aria-label={`Remover ${perfume.name} do comparador`}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate hover:text-charcoal hover:bg-sand shrink-0 transition"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <dl className="space-y-2 text-xs border-t border-hairline pt-3">
              <div className="flex justify-between gap-2">
                <dt className="text-slate">Origem</dt>
                <dd className="font-semibold text-charcoal text-right">
                  {perfume.origin} ({perfume.country})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate">Concentração</dt>
                <dd className="font-semibold text-charcoal text-right">
                  {perfume.concentrationShort}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate">Volumes</dt>
                <dd className="font-semibold text-charcoal text-right">
                  {perfume.volumeOptions}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate">Fixação média</dt>
                <dd className="font-semibold text-charcoal text-right">
                  {perfume.longevityHours}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate">Projeção</dt>
                <dd className="font-semibold text-charcoal text-right">{perfume.projection}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate">Faixa de preço</dt>
                <dd className="text-right">
                  <PriceTierBadge
                    priceRange={resolvePerfumeOwnPriceRange(perfume)}
                    size="sm"
                    align="right"
                  />
                </dd>
              </div>
            </dl>

            <div className="space-y-1.5 border-t border-hairline pt-3">
              <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block">
                Acordes
              </span>
              <div className="flex flex-wrap gap-1.5">
                {perfume.accords.map((accord) => {
                  const palette = ACCORD_PALETTE[accord.name];
                  return (
                    <span
                      key={accord.name}
                      style={{ backgroundColor: palette.bg, color: palette.text }}
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-md capitalize"
                    >
                      {accord.name} {accord.pct}%
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-hairline pt-3">
              <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block">
                Notas
              </span>
              {(
                [
                  { label: 'Topo', notes: perfume.pyramid.topo },
                  { label: 'Coração', notes: perfume.pyramid.coracao },
                  { label: 'Fundo', notes: perfume.pyramid.fundo },
                ] as const
              ).map((layer) => (
                <div key={layer.label} className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-sage block">
                    {layer.label}
                  </span>
                  {layer.notes.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {layer.notes.map((note) => (
                        <span
                          key={note}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-alabaster border border-hairline text-charcoal"
                        >
                          {note}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] italic text-slate">Não detalhado</p>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-1 border-t border-hairline pt-3 text-xs">
              <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block">
                Ocasiões
              </span>
              <p className="text-charcoal font-medium">{perfume.occasions.join(', ')}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectPerfume(perfume.id)}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
          >
            Ver ficha completa
          </button>
        </article>
      ))}
    </div>
  );
}
