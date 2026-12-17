import { useEffect, useState, type FormEvent } from 'react';
import type { AuthUser } from '../../../domain/entities/UserAccount';
import { CloseIcon, ShieldAdminIcon, UserIcon } from '../icons/AtelierIcons';

interface AccountModalProps {
  readonly isOpen: boolean;
  readonly user: AuthUser | null;
  readonly favoritesCount: number;
  readonly ratingsCount: number;
  readonly hasQuiz: boolean;
  readonly isSyncing: boolean;
  readonly hasPendingSync: boolean;
  readonly onClose: () => void;
  readonly onUpdateDisplayName: (name: string) => Promise<AuthUser>;
  readonly onReopenPendingSync: () => void;
  readonly onOpenAdmin: () => void;
  readonly onSignOut: () => Promise<void>;
}

export function AccountModal({
  isOpen,
  user,
  favoritesCount,
  ratingsCount,
  hasQuiz,
  isSyncing,
  hasPendingSync,
  onClose,
  onUpdateDisplayName,
  onReopenPendingSync,
  onOpenAdmin,
  onSignOut,
}: AccountModalProps) {
  const [nameInput, setNameInput] = useState(user?.displayName ?? '');
  const [isSavingName, setIsSavingName] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(user?.displayName ?? '');
    setErrorMessage(null);
  }, [isOpen, user?.displayName]);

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

  if (!isOpen || !user) {
    return null;
  }

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setErrorMessage('Informe um nome válido.');
      return;
    }
    setErrorMessage(null);
    setIsSavingName(true);
    try {
      await onUpdateDisplayName(trimmed);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Não foi possível atualizar o nome.',
      );
    } finally {
      setIsSavingName(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-charcoal/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl border border-hairline shadow-xl p-5 sm:p-7 space-y-5 atelier-fade-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-sage">
              <UserIcon className="w-3.5 h-3.5" />
              <span>Sua Conta Conectada</span>
            </div>
            <h2 id="account-modal-title" className="font-serif text-2xl font-semibold text-charcoal">
              {user.displayName}
            </h2>
            <p className="text-xs text-slate">{user.email}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes da conta"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate hover:text-charcoal hover:bg-sand transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-alabaster border border-hairline p-3">
            <span className="text-lg font-bold text-charcoal tabular-nums block">
              {favoritesCount}
            </span>
            <span className="text-[11px] text-slate">Favoritos</span>
          </div>
          <div className="rounded-2xl bg-alabaster border border-hairline p-3">
            <span className="text-lg font-bold text-charcoal tabular-nums block">
              {ratingsCount}
            </span>
            <span className="text-[11px] text-slate">Avaliações</span>
          </div>
          <div className="rounded-2xl bg-alabaster border border-hairline p-3">
            <span className="text-lg font-bold text-charcoal block">
              {hasQuiz ? 'Sim' : 'Não'}
            </span>
            <span className="text-[11px] text-slate">Quiz salvo</span>
          </div>
        </div>

        {hasPendingSync ? (
          <div className="rounded-2xl bg-[#FBF3E4] border border-gold p-3.5 space-y-2">
            <p className="text-xs text-charcoal font-medium">
              Existem dados locais deste navegador aguardando sua decisão de sincronização.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onReopenPendingSync();
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-charcoal text-white text-xs font-semibold transition"
            >
              Escolher como sincronizar
            </button>
          </div>
        ) : (
          <p className="text-xs text-sage-dark bg-sage/12 border border-sage/30 rounded-xl px-3.5 py-2.5">
            {isSyncing
              ? 'Sincronizando suas alterações com a nuvem...'
              : 'Sincronização automática ativada entre dispositivos.'}
          </p>
        )}

        <form onSubmit={(event) => void handleSaveName(event)} className="space-y-2">
          <label htmlFor="account-display-name" className="text-xs font-semibold text-charcoal block">
            Nome exibido
          </label>
          <div className="flex items-center gap-2">
            <input
              id="account-display-name"
              type="text"
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSavingName || nameInput.trim() === user.displayName}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline disabled:opacity-50 text-xs font-semibold text-charcoal transition"
            >
              Salvar
            </button>
          </div>
          {errorMessage && (
            <p role="alert" className="text-xs text-[#8C3B32]">
              {errorMessage}
            </p>
          )}
        </form>

        <div className="pt-2 border-t border-hairline flex flex-col gap-2">
          {user.isAdmin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdmin();
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
            >
              <ShieldAdminIcon className="w-4 h-4" />
              <span>Abrir Painel Administrativo</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              void onSignOut();
            }}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
          >
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
}
