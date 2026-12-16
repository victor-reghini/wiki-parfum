import { useEffect } from 'react';
import type { Perfume } from '../../../domain/entities/Perfume';
import { resolvePerfumeOwnPriceRange } from '../../../domain/services/perfumePriceUtils';
import { ACCORD_PALETTE } from '../../../infrastructure/data/accordPalette';
import { PerfumeBottleMedia } from '../common/PerfumeBottleMedia';
import { CloseIcon } from '../icons/AtelierIcons';

interface ComparisonModalProps {
  readonly isOpen: boolean;
  readonly perfumes: readonly Perfume[];
  readonly onClose: () => void;
  readonly onRemove: (perfumeId: string) => void;
  readonly onClear: () => void;
  readonly onOpenDetail: (perfumeId: string) => void;
}

export function ComparisonModal({
  isOpen,
  perfumes,
  onClose,
  onRemove,
  onClear,
  onOpenDetail,
}: ComparisonModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-charcoal/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-comparador"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-alabaster w-full sm:max-w-5xl max-h-[88dvh] rounded-t-3xl sm:rounded-3xl border border-hairline shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-7 py-4 bg-white border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2 id="titulo-comparador" className="font-serif text-2xl font-semibold text-charcoal">
              Mesa Comparadora ({perfumes.length}/3)
            </h2>
            <p className="text-xs text-slate">
              Compare concentração, fixação, acordes, notas e faixa de referência lado a lado.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {perfumes.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-xs font-semibold text-slate hover:text-charcoal transition"
              >
                Limpar tudo
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar comparador"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl bg-sand hover:bg-hairline text-charcoal transition"
            >
              <CloseIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-7 overflow-y-auto flex-1">
          {perfumes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-hairline p-8 text-center space-y-3">
              <h3 className="font-serif text-xl font-semibold text-charcoal">
                Nenhuma fragrância selecionada ainda
              </h3>
              <p className="text-xs sm:text-sm text-slate max-w-md mx-auto leading-relaxed">
                Toque em "Comparar" nos cards do catálogo ou na ficha de qualquer perfume para analisar até três opções lado a lado (por exemplo, um Original contra seu Similar e seu Inspirado).
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-charcoal text-white text-xs font-semibold hover:bg-charcoal/90 transition"
              >
                Voltar ao catálogo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                          <span className="text-[11px] font-semibold text-sage">
                            {perfume.category}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemove(perfume.id)}
                        aria-label={`Remover ${perfume.name} do comparador`}
                        className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand shrink-0"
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
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate">Referência</dt>
                        <dd className="font-semibold text-charcoal text-right">
                          {resolvePerfumeOwnPriceRange(perfume)}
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
                    onClick={() => {
                      onOpenDetail(perfume.id);
                      onClose();
                    }}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                  >
                    Ver ficha completa
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
