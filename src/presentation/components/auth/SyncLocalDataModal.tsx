import { useState } from 'react';
import type { PendingLocalSyncState } from '../../hooks/useUserAccount';
import { CloseIcon } from '../icons/AtelierIcons';

interface SyncLocalDataModalProps {
  readonly pendingSync: PendingLocalSyncState | null;
  readonly isOpen: boolean;
  readonly onConfirmSync: () => Promise<void>;
  readonly onDeclineUseCloud: () => Promise<void>;
  readonly onDismiss: () => void;
}

export function SyncLocalDataModal({
  pendingSync,
  isOpen,
  onConfirmSync,
  onDeclineUseCloud,
  onDismiss,
}: SyncLocalDataModalProps) {
  const [isBusy, setIsBusy] = useState(false);

  if (!isOpen || !pendingSync) {
    return null;
  }

  const { user, summary, remoteProfile } = pendingSync;
  const items: string[] = [];
  if (summary.favoritesCount > 0) {
    items.push(
      `${summary.favoritesCount} ${summary.favoritesCount === 1 ? 'perfume favorito' : 'perfumes favoritos'}`,
    );
  }
  if (summary.ratingsCount > 0) {
    items.push(
      `${summary.ratingsCount} ${summary.ratingsCount === 1 ? 'avaliação de gosto' : 'avaliações de gosto'}`,
    );
  }
  if (summary.comparisonCount > 0) {
    items.push(
      `${summary.comparisonCount} ${summary.comparisonCount === 1 ? 'item no comparador' : 'itens no comparador'}`,
    );
  }
  if (summary.hasQuiz) {
    items.push('respostas e resultado do Quiz Olfativo');
  }

  async function handleConfirm() {
    setIsBusy(true);
    try {
      await onConfirmSync();
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDecline() {
    setIsBusy(true);
    try {
      await onDeclineUseCloud();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-charcoal/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-local-data-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg bg-white rounded-3xl border border-hairline shadow-xl p-5 sm:p-7 space-y-5 atelier-fade-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-ink block">
              Dados locais encontrados neste navegador
            </span>
            <h2 id="sync-local-data-title" className="font-serif text-2xl font-semibold text-charcoal">
              Deseja sincronizar com sua conta?
            </h2>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Decidir depois"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate hover:text-charcoal hover:bg-sand transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-slate leading-relaxed">
          <p>
            Olá, <strong className="text-charcoal">{user.displayName}</strong>! Antes de entrar,
            este navegador já tinha dados salvos sem nenhuma conta vinculada:
          </p>

          <ul className="rounded-2xl bg-alabaster border border-hairline p-4 space-y-1.5 text-xs font-medium text-charcoal list-disc list-inside">
            {items.map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
          </ul>

          <p className="text-xs text-slate">
            {remoteProfile
              ? 'Se você confirmar, esses itens serão combinados com o histórico já salvo na sua conta.'
              : 'Se você confirmar, esses itens serão salvos nesta nova conta para acesso em qualquer dispositivo.'}
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleConfirm()}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-sage hover:bg-sage-dark disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition"
          >
            {isBusy ? 'Sincronizando...' : 'Sim, sincronizar com minha conta'}
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleDecline()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-sand hover:bg-hairline border border-hairline disabled:opacity-60 text-charcoal text-xs font-semibold transition"
          >
            Não, usar apenas dados da conta
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onDismiss}
            className="w-full min-h-[40px] px-4 py-2 text-xs font-medium text-slate hover:text-charcoal transition"
          >
            Decidir depois (manter no navegador por enquanto)
          </button>
        </div>
      </div>
    </div>
  );
}
