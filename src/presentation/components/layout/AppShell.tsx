import type { ReactNode } from 'react';
import {
  BookGuideIcon,
  CatalogGridIcon,
  CompareScaleIcon,
  FlaconIcon,
  QuizCompassIcon,
} from '../icons/AtelierIcons';

export type AppPage = 'catalog' | 'quiz' | 'detail' | 'guide';

interface AppShellProps {
  readonly currentPage: AppPage;
  readonly onNavigate: (page: AppPage) => void;
  readonly comparisonCount: number;
  readonly onOpenComparison: () => void;
  readonly toastMessage: string | null;
  readonly children: ReactNode;
}

export function AppShell({
  currentPage,
  onNavigate,
  comparisonCount,
  onOpenComparison,
  toastMessage,
  children,
}: AppShellProps) {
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
              active={currentPage === 'detail'}
              label="Ficha Olfativa"
              onClick={() => onNavigate('detail')}
            />
            <DesktopNavButton
              active={currentPage === 'guide'}
              label="Guia da Perfumaria"
              onClick={() => onNavigate('guide')}
            />
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenComparison}
              aria-label={`Abrir comparador com ${comparisonCount} fragrâncias`}
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-sand text-charcoal text-xs font-semibold border border-hairline transition"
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

            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="hidden lg:inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
            >
              <QuizCompassIcon className="w-3.5 h-3.5" />
              <span>Fazer Quiz</span>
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
        <div className="max-w-6xl mx-auto px-6 lg:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate">
          <div>
            <span className="font-serif text-base font-semibold text-charcoal mr-2">Wiki Parfum</span>
            <span>Enciclopédia visual de notas, concentrações, frascos e curadoria de compra.</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigate('catalog')} className="hover:text-charcoal transition">
              Catálogo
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
          </div>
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
            active={currentPage === 'quiz'}
            label="Quiz"
            onClick={() => onNavigate('quiz')}
            icon={<QuizCompassIcon className="w-5 h-5" />}
          />
          <MobileNavButton
            active={currentPage === 'detail'}
            label="Ficha"
            onClick={() => onNavigate('detail')}
            icon={<FlaconIcon className="w-5 h-5" />}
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
      className={`min-h-[44px] py-4 border-b-2 transition ${
        active
          ? 'text-charcoal border-sage font-semibold'
          : 'text-slate hover:text-charcoal border-transparent'
      }`}
    >
      {label}
    </button>
  );
}

function MobileNavButton({
  active,
  label,
  onClick,
  icon,
}: {
  readonly active: boolean;
  readonly label: string;
  readonly onClick: () => void;
  readonly icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 transition ${
        active ? 'text-sage bg-sand font-semibold' : 'text-slate hover:text-charcoal'
      }`}
    >
      {icon}
      <span className="text-[11px] leading-tight">{label}</span>
    </button>
  );
}
