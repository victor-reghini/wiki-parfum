import { useEffect } from 'react';
import type { Perfume } from '../../../domain/entities/Perfume';
import { CloseIcon } from '../icons/AtelierIcons';
import { ComparisonContent } from './ComparisonContent';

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
          <ComparisonContent
            perfumes={perfumes}
            onRemove={onRemove}
            onSelectPerfume={(id) => {
              onOpenDetail(id);
              onClose();
            }}
            emptyActionLabel="Voltar ao catálogo"
            onEmptyAction={onClose}
          />
        </div>
      </div>
    </div>
  );
}
