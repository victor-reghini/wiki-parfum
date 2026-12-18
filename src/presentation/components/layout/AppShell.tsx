import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AuthUser } from '../../../domain/entities/UserAccount';
import {
  BookGuideIcon,
  CatalogGridIcon,
  ChevronDownIcon,
  CompareScaleIcon,
  FlaconIcon,
  HeartIcon,
  QuizCompassIcon,
  ShieldAdminIcon,
  UserIcon,
} from '../icons/AtelierIcons';

export type AppPage = 'catalog' | 'favorites' | 'compare' | 'quiz' | 'detail' | 'guide' | 'admin';

interface AppShellProps {
  readonly currentPage: AppPage;
  readonly onNavigate: (page: AppPage) => void;
  readonly comparisonCount: number;
  readonly favoritesCount: number;
  readonly currentUser: AuthUser | null;
  readonly isSyncingAccount: boolean;
  readonly hasPendingLocalSync: boolean;
  readonly onOpenComparison: () => void;
  readonly onOpenAuth: () => void;
  readonly onOpenAccount: () => void;
  readonly onSignOut: () => Promise<void>;
  readonly toastMessage: string | null;
  readonly children: ReactNode;
}

export function AppShell({
  currentPage,
  onNavigate,
  comparisonCount,
  favoritesCount,
  currentUser,
  isSyncingAccount,
  hasPendingLocalSync,
  onOpenComparison,
  onOpenAuth,
  onOpenAccount,
  onSignOut,
  toastMessage,
  children,
}: AppShellProps) {
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const shortUserName =
    currentUser?.displayName.split(/\s+/)[0] ||
    currentUser?.email.split('@')[0] ||
    'Conta';

  useEffect(() => {
    if (!isProfileMenuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsProfileMenuOpen(false);
      }
    }

    function handleOutsideClick(event: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setIsProfileMenuOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isProfileMenuOpen]);
  return (
    <div className="min-h-dvh flex flex-col bg-alabaster text-charcoal">
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-charcoal focus:text-white focus:text-sm focus:font-medium"
      >
        Ir para o conteúdo principal
      </a>

      <header className="sticky top-0 z-30 bg-alabaster/92 backdrop-blur-md border-b border-hairline">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="min-h-[44px] flex items-center gap-2.5 text-left group rounded-xl pr-2"
          >
            <span className="w-9 h-9 rounded-full bg-sand border border-hairline flex items-center justify-center text-sage group-hover:border-gold transition">
              <FlaconIcon className="w-4 h-4" />
            </span>
            <span>
              <span className="font-serif text-xl font-semibold tracking-tight text-charcoal block leading-none">
                Wiki Parfum
              </span>
              <span className="text-[11px] uppercase tracking-[0.14em] text-slate block mt-0.5">
                Enciclopédia e Curadoria
              </span>
            </span>
          </button>

          <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <DesktopNavButton
              active={currentPage === 'catalog'}
              label="Catálogo"
              onClick={() => onNavigate('catalog')}
            />
            <DesktopNavButton
              active={currentPage === 'quiz'}
              label="Quiz Olfativo"
              onClick={() => onNavigate('quiz')}
            />
            <DesktopNavButton
              active={currentPage === 'guide'}
              label="Guia da Perfumaria"
              onClick={() => onNavigate('guide')}
            />
            {currentUser?.isAdmin && (
              <DesktopNavButton
                active={currentPage === 'admin'}
                label="Admin"
                onClick={() => onNavigate('admin')}
              />
            )}
          </nav>

          <div className="flex items-center gap-2">
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen((prev) => !prev)}
                aria-expanded={isProfileMenuOpen}
                aria-haspopup="menu"
                aria-label="Abrir menu do perfil"
                className={`relative min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                  isProfileMenuOpen || currentPage === 'favorites'
                    ? 'bg-sand text-charcoal border-sage/50'
                    : 'bg-white hover:bg-sand text-charcoal border-hairline'
                }`}
              >
                <UserIcon className="w-4 h-4 text-sage shrink-0" />
                <span className="max-w-[96px] truncate">
                  {currentUser ? shortUserName : 'Perfil'}
                </span>
                {isSyncingAccount && (
                  <span className="sr-only">Sincronizando dados</span>
                )}
                {hasPendingLocalSync && (
                  <span
                    aria-label="Sincronização pendente"
                    className="w-2 h-2 rounded-full bg-gold shrink-0"
                  />
                )}
                <ChevronDownIcon
                  className={`w-3.5 h-3.5 text-slate transition-transform duration-150 shrink-0 ${
                    isProfileMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isProfileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu do perfil"
                  className="absolute right-0 top-full mt-2 w-60 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-hairline shadow-lg p-1.5 z-40 atelier-fade-in"
                >
                  {currentUser && (
                    <div className="px-3 py-2 mb-1 border-b border-hairline">
                      <p className="text-xs font-semibold text-charcoal truncate">
                        {currentUser.displayName}
                      </p>
                      <p className="text-[11px] text-slate truncate">{currentUser.email}</p>
                    </div>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      onNavigate('favorites');
                    }}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold transition ${
                      currentPage === 'favorites'
                        ? 'bg-sand text-charcoal'
                        : 'text-charcoal hover:bg-alabaster'
                    }`}
                  >
                    <HeartIcon
                      className="w-4 h-4 text-[#B8685E]"
                      filled={currentPage === 'favorites' || favoritesCount > 0}
                    />
                    <span>Favoritos</span>
                  </button>

                  {currentUser ? (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          onOpenAccount();
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-charcoal hover:bg-alabaster transition"
                      >
                        <span className="inline-flex items-center gap-2">
                          <UserIcon className="w-4 h-4 text-sage" />
                          <span>Minha conta</span>
                        </span>
                        {hasPendingLocalSync && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FBF3E4] text-gold-ink border border-gold">
                            Sincronizar
                          </span>
                        )}
                      </button>

                      {currentUser.isAdmin && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            onNavigate('admin');
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-charcoal hover:bg-alabaster transition"
                        >
                          <ShieldAdminIcon className="w-4 h-4 text-sage" />
                          <span>Painel Admin</span>
                        </button>
                      )}

                      <div className="my-1 border-t border-hairline" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          void onSignOut();
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-slate hover:text-charcoal hover:bg-alabaster transition"
                      >
                        <span>Sair da conta</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="my-1 border-t border-hairline" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          onOpenAuth();
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-sage-dark hover:bg-alabaster transition"
                      >
                        <UserIcon className="w-4 h-4 text-sage" />
                        <span>Entrar / Criar conta</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenComparison}
              aria-label={`Abrir comparador com ${comparisonCount} fragrâncias`}
              className="hidden md:inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-sand text-charcoal text-xs font-semibold border border-hairline transition"
            >
              <CompareScaleIcon className="w-4 h-4 text-sage" />
              <span className="hidden sm:inline">Comparar</span>
              <span
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                  comparisonCount > 0 ? 'bg-sage text-white' : 'bg-sand text-slate'
                }`}
              >
                {comparisonCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="conteudo-principal"
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-28 md:pb-16"
      >
        {children}
      </main>

      <footer className="hidden md:block border-t border-hairline bg-sand/50">
        <div className="max-w-6xl mx-auto px-6 lg:px-8 py-6 space-y-4 text-xs text-slate">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="font-serif text-base font-semibold text-charcoal mr-2">Wiki Parfum</span>
              <span>Enciclopédia visual de notas, concentrações, frascos e curadoria de compra.</span>
            </div>
            <div className="flex items-center gap-5">
              <button type="button" onClick={() => onNavigate('catalog')} className="hover:text-charcoal transition">
                Catálogo
              </button>
              <button type="button" onClick={() => onNavigate('favorites')} className="hover:text-charcoal transition">
                Favoritos ({favoritesCount})
              </button>
              <button type="button" onClick={() => onNavigate('quiz')} className="hover:text-charcoal transition">
                Quiz Olfativo
              </button>
              <button type="button" onClick={() => onNavigate('guide')} className="hover:text-charcoal transition">
                Guia da Perfumaria
              </button>
              <button type="button" onClick={onOpenComparison} className="hover:text-charcoal transition">
                Comparador ({comparisonCount})
              </button>
              {currentUser?.isAdmin && (
                <button type="button" onClick={() => onNavigate('admin')} className="hover:text-charcoal transition">
                  Admin
                </button>
              )}
            </div>
          </div>

          <nav
            aria-label="Guias e diretórios"
            className="pt-3 border-t border-hairline/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]"
          >
            <span className="font-semibold text-charcoal uppercase tracking-[0.08em]">
              Explorar guias:
            </span>
            <a href="/explorar/" className="hover:text-charcoal hover:underline transition">
              Diretório completo
            </a>
            <a href="/notas/baunilha/" className="hover:text-charcoal hover:underline transition">
              Notas de Baunilha
            </a>
            <a href="/notas/oud/" className="hover:text-charcoal hover:underline transition">
              Notas de Oud
            </a>
            <a href="/notas/lavanda/" className="hover:text-charcoal hover:underline transition">
              Notas de Lavanda
            </a>
            <a href="/notas/bergamota/" className="hover:text-charcoal hover:underline transition">
              Notas de Bergamota
            </a>
            <a href="/marcas/o-boticario/" className="hover:text-charcoal hover:underline transition">
              O Boticário
            </a>
            <a href="/marcas/natura/" className="hover:text-charcoal hover:underline transition">
              Natura
            </a>
            <a href="/marcas/dior/" className="hover:text-charcoal hover:underline transition">
              Dior
            </a>
          </nav>
        </div>
      </footer>

      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-hairline px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          <MobileNavButton
            active={currentPage === 'catalog'}
            label="Catálogo"
            onClick={() => onNavigate('catalog')}
            icon={<CatalogGridIcon className="w-5 h-5" />}
          />
          <MobileNavButton
            active={currentPage === 'compare'}
            label="Comparar"
            ariaLabel="Comparar fragrâncias"
            onClick={() => onNavigate('compare')}
            icon={<CompareScaleIcon className="w-5 h-5" />}
          />
          <MobileNavButton
            active={currentPage === 'quiz'}
            label="Quiz"
            onClick={() => onNavigate('quiz')}
            icon={<QuizCompassIcon className="w-5 h-5" />}
          />
          <MobileNavButton
            active={currentPage === 'guide'}
            label="Guia"
            onClick={() => onNavigate('guide')}
            icon={<BookGuideIcon className="w-5 h-5" />}
          />
        </div>
      </nav>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-50 px-4 max-w-[92vw]"
        >
          <div className="bg-charcoal text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg border border-white/10">
            {toastMessage}
          </div>
        </div>
      )}
    </div>
  );
}

function DesktopNavButton({
  active,
  label,
  onClick,
}: {
  readonly active: boolean;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`min-h-[44px] py-4 border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap transition ${
        active
          ? 'text-charcoal border-sage font-semibold'
          : 'text-slate hover:text-charcoal border-transparent'
      }`}
    >
      <span>{label}</span>
    </button>
  );
}

function MobileNavButton({
  active,
  label,
  ariaLabel,
  onClick,
  icon,
}: {
  readonly active: boolean;
  readonly label: string;
  readonly ariaLabel?: string;
  readonly onClick: () => void;
  readonly icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-current={active ? 'page' : undefined}
      className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 transition ${
        active ? 'text-sage bg-sand font-semibold' : 'text-slate hover:text-charcoal'
      }`}
    >
      <span className="relative inline-flex">{icon}</span>
      <span className="text-[11px] leading-tight truncate max-w-full">{label}</span>
    </button>
  );
}
