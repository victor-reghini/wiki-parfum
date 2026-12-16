import { useEffect, useRef, useState } from 'react';
import type {
  AccordName,
  ConcentrationType,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../../domain/entities/Perfume';
import type { AccordFilter } from '../../../domain/services/CompatibilityScorer';
import type { NoteOption } from '../../../domain/services/noteFilterUtils';
import {
  ACCORD_PALETTE,
  ALL_ACCORD_NAMES,
  CONCENTRATION_TYPE_OPTIONS,
  OCCASION_OPTIONS,
} from '../../../infrastructure/data/accordPalette';
import { CloseIcon, PlusIcon, SearchIcon, SlidersIcon } from '../icons/AtelierIcons';
import { AtelierFilterSelect } from './AtelierFilterSelect';
import { NoteFilterSection } from './NoteFilterSection';

interface AccordSliderPanelProps {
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
  readonly onInteractFilters?: () => void;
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
}

const CATEGORIES: readonly { value: 'todos' | PerfumeCategory; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'Original', label: 'Originais' },
  { value: 'Similar', label: 'Similares' },
  { value: 'Inspirado', label: 'Inspirados' },
];

const ORIGINS: readonly { value: 'todas' | PerfumeOrigin; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'Nacional', label: 'Nacionais' },
  { value: 'Internacional', label: 'Internacionais' },
];

export function AccordSliderPanel({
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
  onInteractFilters,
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
}: AccordSliderPanelProps) {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const availableAccords = ALL_ACCORD_NAMES.filter(
    (name) => !accordFilters.some((filter) => filter.name === name),
  );

  const activeSecondaryFiltersCount =
    accordFilters.length +
    noteFilters.length +
    (categoryFilter !== 'todos' ? 1 : 0) +
    (originFilter !== 'todas' ? 1 : 0) +
    (brandFilter !== 'todas' ? 1 : 0) +
    (lineFilter !== 'todas' ? 1 : 0) +
    (concentrationFilter !== 'todas' ? 1 : 0) +
    (occasionFilter !== 'todas' ? 1 : 0);

  const hasAnyFilter = searchQuery.trim().length > 0 || activeSecondaryFiltersCount > 0;

  useEffect(() => {
    if (!showAddMenu) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setShowAddMenu(false);
      }
    }

    function handleOutsideClick(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setShowAddMenu(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [showAddMenu]);

  return (
    <section
      aria-label="Filtros de afinidade olfativa"
      className="bg-white rounded-3xl border border-hairline p-4 sm:p-6 lg:p-7 space-y-4 sm:space-y-5"
    >
      <div
        ref={menuContainerRef}
        className="relative flex flex-wrap items-center justify-between gap-2.5 sm:gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <SlidersIcon className="w-4 h-4 text-sage shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-charcoal">
            Buscar por Acordes e Intensidade
          </h2>
          {accordFilters.length > 0 && (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sand text-charcoal">
              {accordFilters.length} {accordFilters.length === 1 ? 'ativo' : 'ativos'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div>
            <button
              type="button"
              onClick={() => {
                onInteractFilters?.();
                setShowAddMenu((prev) => !prev);
              }}
              aria-expanded={showAddMenu}
              aria-haspopup="true"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>Adicionar acorde</span>
            </button>

            {showAddMenu && (
              <div
                role="dialog"
                aria-label="Escolher acorde para adicionar"
                className="absolute left-0 right-0 sm:left-auto sm:right-0 top-full mt-2 w-full sm:w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-hairline shadow-lg p-3.5 z-30"
              >
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-hairline">
                  <span className="text-xs font-semibold text-charcoal">Escolha um acorde</span>
                  <button
                    type="button"
                    onClick={() => setShowAddMenu(false)}
                    aria-label="Fechar lista de acordes"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand transition"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                {availableAccords.length > 0 ? (
                  <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
                    {availableAccords.map((name) => {
                      const palette = ACCORD_PALETTE[name];
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => {
                            onAddAccord(name);
                            setShowAddMenu(false);
                          }}
                          style={{ backgroundColor: palette.bg, color: palette.text }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold capitalize hover:opacity-85 transition"
                        >
                          + {name}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate">Todos os acordes disponíveis já estão ativos.</p>
                )}
              </div>
            )}
          </div>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster hover:bg-sand text-slate hover:text-charcoal border border-hairline text-xs font-semibold transition"
            >
              Limpar filtros
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onInteractFilters?.();
              setMobileExpanded((prev) => !prev);
            }}
            aria-expanded={mobileExpanded}
            className="sm:hidden min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-alabaster border border-hairline text-xs font-semibold text-charcoal"
          >
            <span>{mobileExpanded ? 'Recolher filtros' : 'Mais filtros'}</span>
            {activeSecondaryFiltersCount > 0 && !mobileExpanded && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-sage text-white text-[11px] font-bold">
                {activeSecondaryFiltersCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Always-visible search bar on mobile and desktop */}
      <div className="relative min-w-0">
        <label htmlFor="busca-catalogo" className="sr-only">
          Buscar por perfume, linha, marca, país, perfumista ou nota
        </label>
        <SearchIcon className="w-4 h-4 text-slate absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="busca-catalogo"
          type="search"
          value={searchQuery}
          onFocus={() => onInteractFilters?.()}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Buscar por perfume, linha, marca, nota ou perfumista..."
          className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-alabaster border border-hairline text-base sm:text-sm text-charcoal placeholder:text-slate focus:border-sage transition"
        />
      </div>

      {basedOnPerfumeLabel && (
        <div className="flex items-center justify-between gap-3 bg-alabaster border border-gold/60 rounded-2xl px-4 py-2.5">
          <p className="text-xs text-slate">
            Perfil carregado de:{' '}
            <strong className="text-charcoal font-semibold">{basedOnPerfumeLabel}</strong>
          </p>
          <button
            type="button"
            onClick={onClearBasedOnLabel}
            aria-label="Dispensar aviso de perfil carregado"
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className={`${mobileExpanded ? 'block' : 'hidden sm:block'} space-y-4`}>
        {accordFilters.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {accordFilters.map((filter) => {
              const palette = ACCORD_PALETTE[filter.name];
              return (
                <div
                  key={filter.name}
                  className="flex items-center gap-2.5 sm:gap-3 bg-alabaster rounded-2xl px-3 sm:px-3.5 py-2 border border-hairline"
                >
                  <span
                    style={{ backgroundColor: palette.bg, color: palette.text }}
                    className="w-24 sm:w-28 shrink-0 text-center py-1.5 px-2 rounded-lg text-xs font-semibold capitalize truncate"
                  >
                    {filter.name}
                  </span>

                  <div className="flex-1 flex items-center gap-2 min-w-0">
                    <div className="relative flex-1 flex items-center min-h-[44px]">
                      <div className="w-full h-2.5 rounded-full overflow-hidden bg-hairline pointer-events-none">
                        <div
                          className="h-full rounded-full transition-all duration-150"
                          style={{ width: `${filter.intensity}%`, backgroundColor: palette.fill }}
                        />
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={filter.intensity}
                        onChange={(event) =>
                          onUpdateAccordIntensity(filter.name, Number(event.target.value))
                        }
                        aria-label={`Intensidade desejada de ${filter.name}`}
                        className="accord-range absolute inset-0 w-full cursor-pointer"
                      />
                    </div>
                    <span className="w-10 text-right text-xs font-bold text-charcoal tabular-nums shrink-0">
                      {filter.intensity}%
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveAccord(filter.name)}
                    aria-label={`Remover filtro de ${filter.name}`}
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand transition shrink-0"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-5 px-4 bg-alabaster rounded-2xl border border-dashed border-hairline">
            <p className="text-xs text-slate">
              Nenhum acorde ativo nos controles deslizantes. Use &quot;Adicionar acorde&quot; acima para ordenar o catálogo por afinidade olfativa.
            </p>
          </div>
        )}

        <div
          className="pt-4 border-t border-hairline"
          onClick={() => onInteractFilters?.()}
        >
          <NoteFilterSection
            selectedNotes={noteFilters}
            availableNotes={availableNotes}
            onToggleNote={onToggleNote}
            onRemoveNote={onRemoveNote}
            onClearNotes={onClearNotes}
          />
        </div>

        <div className="pt-4 border-t border-hairline space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrar por categoria">
              {CATEGORIES.map((category) => {
                const active = categoryFilter === category.value;
                return (
                  <button
                    key={category.value}
                    type="button"
                    onClick={() => onCategoryChange(category.value)}
                    aria-pressed={active}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
                      active
                        ? 'bg-charcoal text-white border-charcoal'
                        : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
                    }`}
                  >
                    {category.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrar por origem">
              {ORIGINS.map((origin) => {
                const active = originFilter === origin.value;
                return (
                  <button
                    key={origin.value}
                    type="button"
                    onClick={() => onOriginChange(origin.value)}
                    aria-pressed={active}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
                      active
                        ? 'bg-sage text-white border-sage'
                        : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
                    }`}
                  >
                    {origin.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 w-full"
            onClick={() => onInteractFilters?.()}
          >
            <AtelierFilterSelect
              id="filtro-marca"
              label="Marca"
              ariaLabel="Filtrar por marca"
              badgeText={`${availableBrands.length}`}
              value={brandFilter}
              allLabel="Todas as marcas"
              options={availableBrands}
              searchable
              searchPlaceholder="Buscar marca..."
              onChange={onBrandChange}
            />

            <AtelierFilterSelect
              id="filtro-linha"
              label="Linha / Pilar"
              ariaLabel="Filtrar por linha ou pilar"
              badgeText={brandFilter === 'todas' ? `${availableLines.length}` : brandFilter}
              value={lineFilter}
              allLabel={brandFilter === 'todas' ? 'Todas as linhas' : `Todas de ${brandFilter}`}
              options={availableLines}
              searchable
              searchPlaceholder="Buscar linha..."
              onChange={onLineChange}
            />

            <AtelierFilterSelect
              id="filtro-concentracao"
              label="Concentração"
              ariaLabel="Filtrar por concentração"
              value={concentrationFilter}
              allLabel="Todas"
              options={CONCENTRATION_TYPE_OPTIONS}
              onChange={(value) => onConcentrationChange(value as 'todas' | ConcentrationType)}
            />

            <AtelierFilterSelect
              id="filtro-ocasiao"
              label="Ocasião"
              ariaLabel="Filtrar por ocasião ou estação"
              value={occasionFilter}
              allLabel="Todas"
              options={OCCASION_OPTIONS}
              onChange={onOccasionChange}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
