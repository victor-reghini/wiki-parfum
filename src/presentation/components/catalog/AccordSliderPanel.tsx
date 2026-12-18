import { useEffect, useRef, useState } from 'react';
import type {
  AccordName,
  ConcentrationType,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../../domain/entities/Perfume';
import type { AccordFilter } from '../../../domain/services/CompatibilityScorer';
import {
  AUDIENCE_FILTER_OPTIONS,
  formatAudienceFilterLabel,
  type AudienceFilter,
} from '../../../domain/services/audienceFilterUtils';
import type { NoteOption } from '../../../domain/services/noteFilterUtils';
import {
  formatPriceRangeFilterLabel,
  PRICE_RANGE_FILTER_OPTIONS,
  type PriceRangeFilter,
} from '../../../domain/services/perfumePriceUtils';
import {
  ACCORD_PALETTE,
  ALL_ACCORD_NAMES,
  CONCENTRATION_TYPE_OPTIONS,
  OCCASION_OPTIONS,
} from '../../../infrastructure/data/accordPalette';
import {
  CameraIcon,
  ChevronDownIcon,
  CloseIcon,
  DoubleThumbUpIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
} from '../icons/AtelierIcons';
import { AtelierFilterSelect } from './AtelierFilterSelect';
import { NoteFilterSection } from './NoteFilterSection';

interface AccordSliderPanelProps {
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters: readonly string[];
  readonly availableNotes: readonly NoteOption[];
  readonly searchQuery: string;
  readonly categoryFilter: 'todos' | PerfumeCategory;
  readonly originFilter: 'todas' | PerfumeOrigin;
  readonly audienceFilter: AudienceFilter;
  readonly brandFilter: 'todas' | string;
  readonly availableBrands: readonly string[];
  readonly lineFilter: 'todas' | string;
  readonly availableLines: readonly string[];
  readonly concentrationFilter: 'todas' | ConcentrationType;
  readonly occasionFilter: 'todas' | string;
  readonly priceRangeFilter: PriceRangeFilter;
  readonly recommendationFilter: boolean;
  readonly ratingsCount: number;
  readonly hasNonDefaultSort?: boolean;
  readonly basedOnPerfumeLabel: string | null;
  readonly onInteractFilters?: () => void;
  readonly onSearchSubmit?: () => void;
  readonly onOpenPhotoIdentifier?: () => void;
  readonly onToggleRecommendationFilter: () => void;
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
  readonly onAudienceChange: (value: AudienceFilter) => void;
  readonly onBrandChange: (value: 'todas' | string) => void;
  readonly onLineChange: (value: 'todas' | string) => void;
  readonly onConcentrationChange: (value: 'todas' | ConcentrationType) => void;
  readonly onOccasionChange: (value: 'todas' | string) => void;
  readonly onPriceRangeChange: (value: PriceRangeFilter) => void;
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
  audienceFilter,
  brandFilter,
  availableBrands,
  lineFilter,
  availableLines,
  concentrationFilter,
  occasionFilter,
  priceRangeFilter,
  recommendationFilter,
  ratingsCount,
  hasNonDefaultSort = false,
  basedOnPerfumeLabel,
  onInteractFilters,
  onSearchSubmit,
  onOpenPhotoIdentifier,
  onToggleRecommendationFilter,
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
  onAudienceChange,
  onBrandChange,
  onLineChange,
  onConcentrationChange,
  onOccasionChange,
  onPriceRangeChange,
  onClearBasedOnLabel,
}: AccordSliderPanelProps) {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const availableAccords = ALL_ACCORD_NAMES.filter(
    (name) => !accordFilters.some((filter) => filter.name === name),
  );

  const activeSecondaryFiltersCount =
    accordFilters.length +
    noteFilters.length +
    (categoryFilter !== 'todos' ? 1 : 0) +
    (originFilter !== 'todas' ? 1 : 0) +
    (audienceFilter !== 'todos' ? 1 : 0) +
    (brandFilter !== 'todas' ? 1 : 0) +
    (lineFilter !== 'todas' ? 1 : 0) +
    (concentrationFilter !== 'todas' ? 1 : 0) +
    (occasionFilter !== 'todas' ? 1 : 0) +
    (priceRangeFilter !== 'todos' ? 1 : 0) +
    (recommendationFilter ? 1 : 0);

  const hasAnyFilter =
    searchQuery.trim().length > 0 || activeSecondaryFiltersCount > 0 || hasNonDefaultSort;

  const minimizedSummaryChips: string[] = [];
  if (recommendationFilter) minimizedSummaryChips.push('Recomendados para você');
  if (originFilter !== 'todas') minimizedSummaryChips.push(`Origem: ${originFilter}`);
  if (categoryFilter !== 'todos') minimizedSummaryChips.push(`Categoria: ${categoryFilter}`);
  if (audienceFilter !== 'todos') minimizedSummaryChips.push(`Público: ${audienceFilter}`);
  if (brandFilter !== 'todas') minimizedSummaryChips.push(`Marca: ${brandFilter}`);
  if (lineFilter !== 'todas') minimizedSummaryChips.push(`Linha: ${lineFilter}`);
  if (concentrationFilter !== 'todas') {
    minimizedSummaryChips.push(`Concentração: ${concentrationFilter}`);
  }
  if (occasionFilter !== 'todas') minimizedSummaryChips.push(`Ocasião: ${occasionFilter}`);
  if (priceRangeFilter !== 'todos') minimizedSummaryChips.push(`Preço: ${priceRangeFilter}`);
  if (accordFilters.length > 0) {
    minimizedSummaryChips.push(
      `${accordFilters.length} ${accordFilters.length === 1 ? 'acorde' : 'acordes'}`,
    );
  }
  if (noteFilters.length > 0) {
    minimizedSummaryChips.push(
      `${noteFilters.length} ${noteFilters.length === 1 ? 'nota' : 'notas'}`,
    );
  }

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

  function handleSearchFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onInteractFilters?.();
    onSearchSubmit?.();
  }

  return (
    <section
      aria-label="Filtros de afinidade olfativa"
      className="bg-white rounded-3xl border border-hairline p-4 sm:p-5 lg:p-6 space-y-4"
    >
      {/* Top Search & Action Toolbar */}
      <form
        onSubmit={handleSearchFormSubmit}
        role="search"
        aria-label="Buscar fragrâncias no catálogo"
        className="flex flex-col sm:flex-row sm:items-center gap-2.5"
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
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
              className={`w-full min-h-[44px] pl-10 py-2 rounded-xl bg-alabaster border border-hairline text-base sm:text-sm text-charcoal placeholder:text-slate focus:border-sage transition [&::-webkit-search-cancel-button]:hidden ${
                searchQuery.length > 0 ? 'pr-10' : 'pr-4'
              }`}
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Limpar texto da busca"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand transition"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {onOpenPhotoIdentifier && (
            <button
              type="button"
              onClick={onOpenPhotoIdentifier}
              aria-label="Identificar perfume por foto"
              title="Identificar perfume por foto do frasco"
              className="min-w-[44px] min-h-[44px] px-3 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-charcoal text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition"
            >
              <CameraIcon className="w-4 h-4 text-sage shrink-0" />
              <span className="hidden md:inline">Foto</span>
            </button>
          )}

          <button
            type="submit"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition"
          >
            <SearchIcon className="w-3.5 h-3.5" />
            <span>Buscar</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              onInteractFilters?.();
              setIsExpanded((prev) => !prev);
            }}
            aria-expanded={isExpanded}
            aria-controls="painel-filtros-avancados"
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
              isExpanded
                ? 'bg-sand/80 border-sage/45 text-charcoal hover:bg-sand'
                : 'bg-alabaster border-hairline text-charcoal hover:bg-sand'
            }`}
          >
            <SlidersIcon className="w-3.5 h-3.5 text-sage shrink-0" />
            <span>{isExpanded ? 'Recolher filtros' : 'Filtros'}</span>
            {activeSecondaryFiltersCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-sage text-white text-[11px] font-bold tabular-nums">
                {activeSecondaryFiltersCount}
              </span>
            )}
            <ChevronDownIcon
              className={`w-3.5 h-3.5 text-slate transition-transform duration-150 shrink-0 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={!hasAnyFilter}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
              hasAnyFilter
                ? 'bg-alabaster hover:bg-sand text-charcoal border-hairline'
                : 'bg-alabaster/60 text-slate/60 border-hairline/70 cursor-not-allowed opacity-70'
            }`}
          >
            <CloseIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Limpar filtros</span>
          </button>
        </div>
      </form>

      {!isExpanded && minimizedSummaryChips.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-hairline">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate mr-0.5">
              Ativos:
            </span>
            {minimizedSummaryChips.map((chip) => (
              <span
                key={chip}
                className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-sand text-charcoal"
              >
                {chip}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onInteractFilters?.();
              setIsExpanded(true);
            }}
            className="text-xs font-semibold text-sage-dark hover:text-charcoal underline underline-offset-4 transition"
          >
            Ajustar filtros
          </button>
        </div>
      )}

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

      {isExpanded && (
        <div id="painel-filtros-avancados" className="space-y-4 pt-4 border-t border-hairline">
          {/* Personalized recommendation banner inside expanded panel */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-alabaster border border-hairline p-3.5">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-charcoal block">
                Curadoria pelas suas avaliações
              </span>
              <span className="text-[11px] text-slate block">
                {ratingsCount > 0
                  ? `Baseado em ${ratingsCount} ${ratingsCount === 1 ? 'avaliação salva' : 'avaliações salvas'} neste dispositivo.`
                  : 'Avalie perfumes nos cards ou na ficha para desbloquear recomendações personalizadas.'}
              </span>
            </div>
            <button
              type="button"
              aria-pressed={recommendationFilter}
              onClick={() => {
                onInteractFilters?.();
                onToggleRecommendationFilter();
              }}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold shrink-0 transition ${
                recommendationFilter
                  ? 'bg-charcoal text-white border-charcoal'
                  : 'bg-white text-charcoal border-hairline hover:bg-sand'
              }`}
            >
              <DoubleThumbUpIcon className="w-4 h-4" filled={recommendationFilter} />
              <span>
                {recommendationFilter ? 'Filtro de recomendações ativo' : 'Filtrar por minhas avaliações'}
              </span>
            </button>
          </div>

          {/* Zone 1: Standardized Segmented Controls (Origem + Categoria) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate mb-1.5 block">
                Origem
              </span>
              <div
                className="grid grid-cols-3 sm:inline-grid p-1 rounded-2xl bg-alabaster border border-hairline gap-1 w-full sm:w-auto"
                role="group"
                aria-label="Filtrar por origem"
              >
                {ORIGINS.map((origin) => {
                  const active = originFilter === origin.value;
                  return (
                    <button
                      key={origin.value}
                      type="button"
                      onClick={() => onOriginChange(origin.value)}
                      aria-pressed={active}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition text-center ${
                        active
                          ? 'bg-charcoal text-white shadow-xs'
                          : 'text-slate hover:text-charcoal hover:bg-sand/70'
                      }`}
                    >
                      {origin.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate mb-1.5 block">
                Categoria
              </span>
              <div
                className="grid grid-cols-2 sm:inline-grid sm:grid-cols-4 p-1 rounded-2xl bg-alabaster border border-hairline gap-1 w-full sm:w-auto"
                role="group"
                aria-label="Filtrar por categoria"
              >
                {CATEGORIES.map((category) => {
                  const active = categoryFilter === category.value;
                  return (
                    <button
                      key={category.value}
                      type="button"
                      onClick={() => onCategoryChange(category.value)}
                      aria-pressed={active}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition text-center ${
                        active
                          ? 'bg-charcoal text-white shadow-xs'
                          : 'text-slate hover:text-charcoal hover:bg-sand/70'
                      }`}
                    >
                      {category.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Zone 2: Standardized 3x2 Attribute Selects */}
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 w-full"
            onClick={() => onInteractFilters?.()}
          >
            <AtelierFilterSelect
              id="filtro-publico"
              label="Público"
              ariaLabel="Filtrar por público"
              value={audienceFilter}
              allValue="todos"
              allLabel="Todos"
              options={AUDIENCE_FILTER_OPTIONS}
              formatOptionLabel={formatAudienceFilterLabel}
              onChange={(value) => onAudienceChange(value as AudienceFilter)}
            />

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

            <AtelierFilterSelect
              id="filtro-preco"
              label="Faixa de preço"
              ariaLabel="Filtrar por faixa de preço"
              value={priceRangeFilter}
              allValue="todos"
              allLabel="Todas as faixas"
              options={PRICE_RANGE_FILTER_OPTIONS}
              formatOptionLabel={formatPriceRangeFilterLabel}
              onChange={(value) => onPriceRangeChange(value as PriceRangeFilter)}
            />
          </div>

          {/* Zone 3: Standardized Olfactory Profile Cards (Acordes + Notas) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-hairline">
            <div className="bg-alabaster/70 rounded-2xl border border-hairline p-4 space-y-3 min-w-0">
              <div
                ref={menuContainerRef}
                className="relative flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <SlidersIcon className="w-4 h-4 text-sage shrink-0" />
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-charcoal">
                    Acordes e Intensidade
                  </h2>
                  {accordFilters.length > 0 && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sand text-charcoal tabular-nums">
                      {accordFilters.length} {accordFilters.length === 1 ? 'ativo' : 'ativos'}
                    </span>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => {
                      onInteractFilters?.();
                      setShowAddMenu((prev) => !prev);
                    }}
                    aria-expanded={showAddMenu}
                    aria-haspopup="true"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-sand text-charcoal border border-hairline hover:border-sage/60 text-xs font-semibold transition"
                  >
                    <PlusIcon className="w-3.5 h-3.5 text-sage" />
                    <span>Adicionar acorde</span>
                  </button>

                  {showAddMenu && (
                    <div
                      role="dialog"
                      aria-label="Escolher acorde para adicionar"
                      className="absolute left-0 right-0 sm:left-auto sm:right-0 top-full mt-2 w-full sm:w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-hairline shadow-lg p-3.5 z-30 atelier-fade-in"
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
              </div>

              {accordFilters.length > 0 ? (
                <div className="space-y-2">
                  {accordFilters.map((filter) => {
                    const palette = ACCORD_PALETTE[filter.name];
                    return (
                      <div
                        key={filter.name}
                        className="flex items-center gap-2.5 bg-white rounded-xl px-3 py-1.5 border border-hairline"
                      >
                        <span
                          style={{ backgroundColor: palette.bg, color: palette.text }}
                          className="w-24 sm:w-28 shrink-0 text-center py-1 px-2 rounded-lg text-xs font-semibold capitalize truncate"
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
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand transition shrink-0"
                        >
                          <CloseIcon className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate leading-relaxed">
                  Nenhum acorde ativo. Adicione acordes acima para ranquear o catálogo por afinidade olfativa.
                </p>
              )}
            </div>

            <div
              className="bg-alabaster/70 rounded-2xl border border-hairline p-4 min-w-0"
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
          </div>
        </div>
      )}
    </section>
  );
}
