import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Perfume } from '../../../domain/entities/Perfume';
import type { PerfumeRatingValue } from '../../../domain/entities/Rating';
import {
  formatAudienceBadgeLabel,
  resolveEffectiveAudience,
} from '../../../domain/services/audienceFilterUtils';
import { getUniquePerfumeNotes } from '../../../domain/services/noteFilterUtils';
import {
  findCatalogPerfumeByNameAndBrand,
  findLinkedOriginalPerfume,
  isSameBrandName,
  parsePriceRangeText,
  resolvePerfumeOwnPriceRange,
} from '../../../domain/services/perfumePriceUtils';
import {
  resolveAlternativePurchaseLink,
  resolvePerfumePurchaseOptions,
} from '../../../domain/services/purchaseLinkResolver';
import { ACCORD_PALETTE, OCCASION_OPTIONS } from '../../../infrastructure/data/accordPalette';
import { BottleIllustration } from '../common/BottleIllustration';
import { PerfumeBottleMedia } from '../common/PerfumeBottleMedia';
import { PerfumeRatingControl } from '../common/PerfumeRatingControl';
import { PriceTierBadge } from '../common/PriceTierBadge';
import {
  CompareScaleIcon,
  ExternalLinkIcon,
  HeartIcon,
  SeasonIcon,
  ShoppingBagIcon,
  SlidersIcon,
} from '../icons/AtelierIcons';

interface PerfumeDetailViewProps {
  readonly perfume: Perfume;
  readonly allPerfumes: readonly Perfume[];
  readonly isInComparison: boolean;
  readonly isFavorite: boolean;
  readonly userRating: PerfumeRatingValue | null;
  readonly onBackToCatalog: () => void;
  readonly onFilterByBrand: (brand: string) => void;
  readonly onFilterByLine: (brand: string, line: string) => void;
  readonly onSelectPerfume: (perfumeId: string) => void;
  readonly onSearchByAccords: (perfume: Perfume) => void;
  readonly onSearchByNotes: (perfume: Perfume) => void;
  readonly onSearchBySingleNote: (note: string) => void;
  readonly onSearchByOccasion: (occasion: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume: (perfumeId: string, rating: PerfumeRatingValue) => void;
  readonly onOpenComparison: () => void;
}

function normalizeLookupText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function PerfumeDetailView({
  perfume,
  allPerfumes,
  isInComparison,
  isFavorite,
  userRating,
  onBackToCatalog,
  onFilterByBrand,
  onFilterByLine,
  onSelectPerfume,
  onSearchByAccords,
  onSearchByNotes,
  onSearchBySingleNote,
  onSearchByOccasion,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
  onOpenComparison,
}: PerfumeDetailViewProps) {
  const detailTopRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
    detailTopRef.current?.focus({ preventScroll: true });
  }, [perfume.id]);

  const perfumeById = useMemo(
    () => new Map(allPerfumes.map((item) => [item.id, item])),
    [allPerfumes],
  );

  const resolveSuggestedPerfume = (
    linkedId?: string,
    name?: string,
    brand?: string,
  ): Perfume | undefined =>
    findCatalogPerfumeByNameAndBrand(allPerfumes, perfumeById, {
      linkedId,
      name,
      brand,
      excludeId: perfume.id,
    });

  const hasExternalOriginal =
    perfume.category === 'Inspirado' &&
    !isSameBrandName(perfume.buyingGuide.original.brand, perfume.brand);

  const originalPerfume = hasExternalOriginal
    ? findLinkedOriginalPerfume(perfume, allPerfumes, perfumeById)
    : perfume;

  const originalTargetId = hasExternalOriginal
    ? (originalPerfume?.id ??
      (perfume.buyingGuide.original.linkedPerfumeId &&
      perfume.buyingGuide.original.linkedPerfumeId !== perfume.id
        ? perfume.buyingGuide.original.linkedPerfumeId
        : undefined))
    : undefined;

  const viewedPriceRange = resolvePerfumeOwnPriceRange(perfume);
  const parsedViewedPrice = useMemo(
    () => parsePriceRangeText(viewedPriceRange),
    [viewedPriceRange],
  );
  const uniquePerfumeNotes = useMemo(() => getUniquePerfumeNotes(perfume), [perfume]);
  const primaryFilterOccasion = useMemo(() => {
    const canonical = perfume.occasions.find((occ) => OCCASION_OPTIONS.includes(occ));
    return canonical ?? perfume.occasions[0] ?? null;
  }, [perfume.occasions]);
  const purchaseOptions = useMemo(() => resolvePerfumePurchaseOptions(perfume), [perfume]);
  const viewedStores = hasExternalOriginal
    ? `Loja oficial ${perfume.brand} e revendedores autorizados no Brasil`
    : perfume.buyingGuide.original.stores;
  const viewedNote = hasExternalOriginal
    ? `${perfume.concentration} (${perfume.concentrationShort}) · ${perfume.volumeOptions}. Contratipo da casa ${perfume.brand}.`
    : perfume.buyingGuide.original.note;

  const originalDisplayName = originalPerfume?.name ?? perfume.buyingGuide.original.name;
  const originalDisplayBrand = originalPerfume?.brand ?? perfume.buyingGuide.original.brand;
  const originalDisplayPrice = originalPerfume
    ? resolvePerfumeOwnPriceRange(originalPerfume)
    : perfume.buyingGuide.original.priceRange;

  const normalizedPerfumeBrand = normalizeLookupText(perfume.brand);
  const normalizedPerfumeLine = perfume.line ? normalizeLookupText(perfume.line) : '';
  const lineSiblings = useMemo(
    () =>
      normalizedPerfumeLine
        ? allPerfumes.filter(
            (item) =>
              item.id !== perfume.id &&
              normalizeLookupText(item.brand) === normalizedPerfumeBrand &&
              Boolean(item.line) &&
              normalizeLookupText(item.line!) === normalizedPerfumeLine,
          )
        : [],
    [allPerfumes, normalizedPerfumeBrand, normalizedPerfumeLine, perfume.id],
  );

  const climateEntries: readonly {
    key: 'primavera' | 'verao' | 'outono' | 'inverno' | 'dia' | 'noite';
    label: string;
    value: number;
  }[] = [
    { key: 'primavera', label: 'Primavera', value: perfume.climateStats.primavera },
    { key: 'verao', label: 'Verão', value: perfume.climateStats.verao },
    { key: 'outono', label: 'Outono', value: perfume.climateStats.outono },
    { key: 'inverno', label: 'Inverno', value: perfume.climateStats.inverno },
    { key: 'dia', label: 'Uso Diurno', value: perfume.climateStats.dia },
    { key: 'noite', label: 'Uso Noturno', value: perfume.climateStats.noite },
  ];

  return (
    <div
      ref={detailTopRef}
      tabIndex={-1}
      className="atelier-fade-in space-y-6 sm:space-y-8 outline-none"
    >
      <nav aria-label="Navegação estrutural" className="text-xs text-slate">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <button
              type="button"
              onClick={onBackToCatalog}
              className="min-h-[36px] inline-flex items-center px-1.5 -ml-1.5 rounded-lg hover:text-charcoal hover:underline underline-offset-4 cursor-pointer transition"
            >
              Catálogo
            </button>
          </li>
          <li aria-hidden="true" className="text-hairline select-none px-0.5">
            &gt;
          </li>
          <li>
            <button
              type="button"
              onClick={() => onFilterByBrand(perfume.brand)}
              className="min-h-[36px] inline-flex items-center px-1.5 rounded-lg hover:text-charcoal hover:underline underline-offset-4 cursor-pointer transition"
            >
              {perfume.brand}
            </button>
          </li>
          {perfume.line && (
            <>
              <li aria-hidden="true" className="text-hairline select-none px-0.5">
                &gt;
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onFilterByLine(perfume.brand, perfume.line!)}
                  className="min-h-[36px] inline-flex items-center px-1.5 rounded-lg hover:text-charcoal hover:underline underline-offset-4 cursor-pointer transition"
                >
                  {perfume.line}
                </button>
              </li>
            </>
          )}
          <li aria-hidden="true" className="text-hairline select-none px-0.5">
            &gt;
          </li>
          <li>
            <span aria-current="page" className="font-semibold text-charcoal px-1.5">
              {perfume.name}
            </span>
          </li>
        </ol>
      </nav>

      <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 lg:p-9">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
          <div className="lg:col-span-5 flex flex-col items-center text-center bg-alabaster rounded-3xl p-6 border border-hairline space-y-4">
            <PerfumeBottleMedia perfume={perfume} size="lg" priority />

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-hairline text-xs text-charcoal font-medium">
              <span
                className="w-3.5 h-3.5 rounded-full border border-charcoal/20 shrink-0"
                style={{ backgroundColor: perfume.bottleLiquidHex }}
                aria-hidden="true"
              />
              <span>{perfume.bottleColorType}</span>
            </div>

            <div className="space-y-1 max-w-xs">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-gold-ink">
                Leitura do Frasco e do Líquido
              </p>
              <p className="text-xs text-slate leading-relaxed">{perfume.bottleMeaning}</p>
            </div>

            <div className="w-full pt-3 border-t border-hairline grid grid-cols-2 gap-3 text-left text-xs">
              <div>
                <span className="text-[11px] text-slate block">Perfumista</span>
                <strong className="text-charcoal font-semibold">{perfume.perfumer}</strong>
              </div>
              <div>
                <span className="text-[11px] text-slate block">Perfil e Ano</span>
                <strong className="text-charcoal font-semibold">
                  {(() => {
                    const effectiveAudience = formatAudienceBadgeLabel(
                      resolveEffectiveAudience(perfume),
                    );
                    return perfume.year
                      ? `${effectiveAudience}, ${perfume.year}`
                      : effectiveAudience;
                  })()}
                </strong>
              </div>
              <div>
                <span className="text-[11px] text-slate block">Origem</span>
                <strong className="text-charcoal font-semibold">
                  {perfume.origin}, {perfume.country}
                </strong>
              </div>
              <div>
                <span className="text-[11px] text-slate block">Volumes</span>
                <strong className="text-charcoal font-semibold">{perfume.volumeOptions}</strong>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="uppercase tracking-[0.14em] text-sage font-bold">{perfume.brand}</span>
                <span className="text-slate" aria-hidden="true">/</span>
                <span className="text-slate font-medium">{perfume.olfactoryFamily}</span>
                <span className="px-2.5 py-0.5 rounded-md bg-sand text-charcoal font-semibold">
                  {perfume.category}
                </span>
                {perfume.line && (
                  <span className="px-2.5 py-0.5 rounded-md bg-sage/12 text-sage-dark font-semibold">
                    Linha {perfume.line}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-md bg-alabaster border border-hairline text-slate font-semibold">
                  {perfume.concentration}
                </span>
              </div>

              <h1 className="font-serif text-[clamp(2rem,4vw,2.75rem)] font-semibold text-charcoal leading-tight">
                {perfume.name}
              </h1>

              <p className="text-sm text-slate leading-relaxed">{perfume.summary}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-alabaster rounded-2xl p-3.5 border border-hairline">
                <span className="text-[11px] uppercase tracking-wider text-slate block">Concentração</span>
                <strong className="text-xs sm:text-sm font-semibold text-charcoal mt-0.5 block">
                  {perfume.concentrationShort}
                </strong>
              </div>
              <div className="bg-alabaster rounded-2xl p-3.5 border border-hairline">
                <span className="text-[11px] uppercase tracking-wider text-slate block">Fixação Média</span>
                <strong className="text-xs sm:text-sm font-semibold text-charcoal mt-0.5 block">
                  {perfume.longevityHours}
                </strong>
              </div>
              <div className="bg-alabaster rounded-2xl p-3.5 border border-hairline">
                <span className="text-[11px] uppercase tracking-wider text-slate block">Projeção</span>
                <strong className="text-xs sm:text-sm font-semibold text-charcoal mt-0.5 block">
                  {perfume.projection}
                </strong>
              </div>
              <div className="bg-alabaster rounded-2xl p-3.5 border border-hairline">
                <span className="text-[11px] uppercase tracking-wider text-slate block">Faixa de Preço</span>
                <strong
                  title={viewedPriceRange}
                  className="text-xs sm:text-sm font-semibold text-charcoal mt-0.5 block tabular-nums"
                >
                  {parsedViewedPrice.shortLabel}
                </strong>
              </div>
            </div>

            <div
              aria-label="Links de compra do perfume"
              className="rounded-2xl bg-alabaster border border-gold/55 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gold-ink block">
                  Onde comprar
                </span>
                <p className="text-xs text-slate leading-snug">
                  {purchaseOptions.primary.reasonHint ??
                    (purchaseOptions.primary.isAffiliate
                      ? 'Link de afiliado Amazon Brasil'
                      : `Disponível em ${purchaseOptions.primary.storeName}`)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={purchaseOptions.primary.url}
                  target="_blank"
                  rel={
                    purchaseOptions.primary.isAffiliate
                      ? 'noopener noreferrer sponsored'
                      : 'noopener noreferrer'
                  }
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                >
                  <ShoppingBagIcon className="w-4 h-4 shrink-0" />
                  <span>{purchaseOptions.primary.label}</span>
                  <ExternalLinkIcon className="w-3.5 h-3.5 shrink-0" />
                </a>
                {purchaseOptions.secondary.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel={link.isAffiliate ? 'noopener noreferrer sponsored' : 'noopener noreferrer'}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-sand border border-hairline text-charcoal text-xs font-semibold transition"
                  >
                    <span>{link.label}</span>
                    <ExternalLinkIcon className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>

            <div
              aria-label="Avaliação, favoritos e comparação"
              className="flex flex-wrap items-center gap-2 pt-1"
            >
              <PerfumeRatingControl
                perfumeId={perfume.id}
                perfumeName={perfume.name}
                rating={userRating}
                onRate={onRatePerfume}
                variant="responsive"
              />
              <span className="w-px h-6 bg-hairline mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={() => onToggleFavorite(perfume.id)}
                aria-pressed={isFavorite}
                aria-label={isFavorite ? 'Nos favoritos' : 'Favoritar'}
                title={isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
                className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                  isFavorite
                    ? 'bg-[#F9EFEE] text-[#8C3B32] border-[#C9857C]/60'
                    : 'bg-alabaster text-slate border-hairline hover:text-[#B8685E] hover:bg-sand'
                }`}
              >
                <HeartIcon className="w-4 h-4 shrink-0" filled={isFavorite} />
                <span className="hidden sm:inline">
                  {isFavorite ? 'Nos favoritos' : 'Favoritar'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onToggleCompare(perfume.id)}
                aria-pressed={isInComparison}
                aria-label={isInComparison ? 'Salvo no comparador' : 'Comparar'}
                title={isInComparison ? 'Remover do comparador' : 'Comparar'}
                className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                  isInComparison
                    ? 'bg-sand text-sage-dark border-sage'
                    : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
                }`}
              >
                <CompareScaleIcon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">
                  {isInComparison ? 'Salvo no comparador' : 'Comparar'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label="Principais Acordes"
        className="bg-white rounded-3xl border border-hairline p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-sage font-bold">
              Perfil Olfativo
            </p>
            <h2 className="font-serif text-2xl font-semibold text-charcoal mt-0.5">
              Principais Acordes
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onSearchByAccords(perfume)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition shrink-0"
          >
            <SlidersIcon className="w-3.5 h-3.5" />
            <span>Buscar por estes acordes</span>
          </button>
        </div>

        <div className="space-y-2">
          {perfume.accords.map((accord) => {
            const palette = ACCORD_PALETTE[accord.name];
            return (
              <div
                key={accord.name}
                className="w-full bg-alabaster rounded-lg overflow-hidden h-8 flex items-center"
              >
                <div
                  style={{
                    width: `${accord.pct}%`,
                    backgroundColor: palette.bg,
                    color: palette.text,
                  }}
                  className="h-full rounded-r-lg px-3 flex items-center justify-between gap-2 text-xs font-semibold capitalize transition-all duration-300"
                >
                  <span className="truncate">{accord.name}</span>
                  <span className="text-[11px] tabular-nums shrink-0">{accord.pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <section className="lg:col-span-6 bg-white rounded-3xl border border-hairline p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-sage font-bold">Estrutura Olfativa</p>
              <h2 className="font-serif text-2xl font-semibold text-charcoal mt-0.5">Pirâmide de Notas</h2>
            </div>
            {uniquePerfumeNotes.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchByNotes(perfume)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition shrink-0"
              >
                <SlidersIcon className="w-3.5 h-3.5" />
                <span>Buscar por estas notas</span>
              </button>
            )}
          </div>
          {perfume.isPartialSheet && (
            <p className="text-xs text-slate bg-alabaster border border-hairline rounded-xl px-3 py-2">
              Ficha resumida: as notas abaixo refletem apenas o que é divulgado oficialmente pela marca, sem preenchimento estimado.
            </p>
          )}

          <div className="space-y-3.5">
            <PyramidCard
              title="1. Notas de Topo (Saída)"
              duration="5 a 20 min"
              notes={perfume.pyramid.topo}
              onSelectNote={onSearchBySingleNote}
            />
            <PyramidCard
              title="2. Notas de Coração (Corpo)"
              duration="20 min a 4h"
              notes={perfume.pyramid.coracao}
              onSelectNote={onSearchBySingleNote}
            />
            <PyramidCard
              title="3. Notas de Fundo (Base)"
              duration="4h a 12h+"
              notes={perfume.pyramid.fundo}
              onSelectNote={onSearchBySingleNote}
            />
          </div>
        </section>

        <section className="lg:col-span-6 bg-white rounded-3xl border border-hairline p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-sage font-bold">Clima e Momento</p>
                <h2 className="font-serif text-2xl font-semibold text-charcoal mt-0.5">Quando Usar</h2>
              </div>
              {primaryFilterOccasion && (
                <button
                  type="button"
                  onClick={() => onSearchByOccasion(primaryFilterOccasion)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition shrink-0"
                >
                  <SlidersIcon className="w-3.5 h-3.5" />
                  <span>Buscar por {primaryFilterOccasion}</span>
                </button>
              )}
            </div>
            <p className="text-xs text-slate">
              Adequação estimada pela volatilidade das notas e pela concentração de essência.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {climateEntries.map((entry) => (
              <div key={entry.key} className="bg-alabaster rounded-2xl p-3.5 border border-hairline">
                <div className="flex items-center justify-between gap-1 text-xs mb-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-charcoal">
                    <SeasonIcon kind={entry.key} className="w-3.5 h-3.5 text-sage shrink-0" />
                    <span>{entry.label}</span>
                  </span>
                  <span className="text-slate font-semibold tabular-nums">{entry.value}%</span>
                </div>
                <div className="w-full h-2 bg-hairline rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sage rounded-full transition-all duration-300"
                    style={{ width: `${entry.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-hairline space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate mr-1">Ocasiões recomendadas:</span>
              {perfume.occasions.map((occasion) => (
                <button
                  key={occasion}
                  type="button"
                  onClick={() => onSearchByOccasion(occasion)}
                  title={`Filtrar catálogo por ${occasion}`}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-sand hover:bg-sage hover:text-white text-charcoal text-xs font-medium transition cursor-pointer"
                >
                  {occasion}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate">
              Clique em uma ocasião para filtrar o catálogo por este momento de uso.
            </p>
          </div>
        </section>
      </div>

      {lineSiblings.length > 0 && (
        <section
          aria-label={`Outros perfumes da linha ${perfume.line}`}
          className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 space-y-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-sage font-bold">
                Coleção e Variações
              </p>
              <h2 className="font-serif text-2xl font-semibold text-charcoal mt-0.5">
                Outros perfumes da linha {perfume.line}
              </h2>
            </div>
            <span className="text-xs font-medium text-slate">
              {lineSiblings.length}{' '}
              {lineSiblings.length === 1 ? 'variação catalogada' : 'variações catalogadas'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {lineSiblings.map((sibling) => (
              <button
                key={sibling.id}
                type="button"
                onClick={() => onSelectPerfume(sibling.id)}
                className="min-h-[44px] text-left bg-alabaster hover:bg-sand rounded-2xl p-3.5 border border-hairline cursor-pointer transition flex items-center gap-3"
              >
                <div className="w-12 h-16 shrink-0 flex items-center justify-center bg-white rounded-xl border border-hairline p-1">
                  <PerfumeBottleMedia perfume={sibling} size="sm" />
                </div>
                <div className="min-w-0 flex-1">
                  <strong className="text-sm font-semibold text-charcoal block truncate">
                    {sibling.name}
                  </strong>
                  <span className="text-[11px] text-slate block truncate">
                    {sibling.olfactoryFamily}
                  </span>
                  <span className="text-[11px] font-semibold text-sage block mt-0.5">
                    {sibling.concentrationShort}
                    {sibling.year ? ` (${sibling.year})` : ''}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-gold-ink font-bold">
              Recomendações de Compra
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal mt-0.5">
              Original, Similares e Inspirados
            </h2>
            {perfume.isDetailHydrated === false ? (
              <p className="text-xs sm:text-sm text-sage font-medium mt-1">
                Carregando similares, contratipos e significado do frasco...
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-slate mt-1">
                Compare a versão original com alternativas da mesma família olfativa e contratipos nacionais. Clique ou passe o mouse nos cifrões para ver os valores de referência no Brasil.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenComparison}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition"
          >
            <CompareScaleIcon className="w-4 h-4 text-sage" />
            <span>Abrir mesa comparadora</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {hasExternalOriginal ? (
            <div className="rounded-2xl bg-alabaster border border-gold/70 p-5 flex flex-col justify-between gap-4">
              <div className="bg-white rounded-xl p-4 border border-hairline space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-md bg-sage/15 text-sage-dark border border-sage/30">
                    Perfume Visualizado
                  </span>
                  <PriceTierBadge priceRange={viewedPriceRange} size="sm" align="right" />
                </div>

                <div className="flex items-start gap-3">
                  <SuggestionBottleThumb
                    linkedPerfume={perfume}
                    name={perfume.name}
                    fallbackLiquidHex={perfume.bottleLiquidHex}
                    fallbackAccentHex={perfume.bottleAccentHex}
                  />
                  <div className="min-w-0">
                    <h3 className="font-serif text-xl font-semibold text-charcoal leading-snug">
                      {perfume.name}
                    </h3>
                    <p className="text-xs text-sage font-semibold mt-0.5">
                      {perfume.brand}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate leading-relaxed">{viewedNote}</p>
                <p className="text-[11px] text-slate">
                  <strong className="text-charcoal">Onde encontrar:</strong>{' '}
                  {viewedStores}
                </p>

                <div className="space-y-2">
                  <a
                    href={purchaseOptions.primary.url}
                    target="_blank"
                    rel={
                      purchaseOptions.primary.isAffiliate
                        ? 'noopener noreferrer sponsored'
                        : 'noopener noreferrer'
                    }
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                  >
                    <ShoppingBagIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{purchaseOptions.primary.label}</span>
                    <ExternalLinkIcon className="w-3.5 h-3.5 shrink-0" />
                  </a>
                  {purchaseOptions.secondary.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel={
                        link.isAffiliate ? 'noopener noreferrer sponsored' : 'noopener noreferrer'
                      }
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-charcoal text-xs font-semibold transition"
                    >
                      <span>{link.label}</span>
                      <ExternalLinkIcon className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>

              <div
                className={`bg-white rounded-xl p-4 border border-gold/60 space-y-3 ${
                  originalTargetId
                    ? 'relative group cursor-pointer hover:border-gold hover:shadow-sm transition'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-md bg-sand text-gold-ink border border-gold/50">
                    Versão Original
                  </span>
                  <PriceTierBadge priceRange={originalDisplayPrice} size="sm" align="right" />
                </div>

                <div className="flex items-start gap-3">
                  <SuggestionBottleThumb
                    linkedPerfume={originalPerfume}
                    name={originalDisplayName}
                    fallbackLiquidHex={perfume.bottleLiquidHex}
                    fallbackAccentHex={perfume.bottleAccentHex}
                  />
                  <div className="min-w-0">
                    {originalTargetId ? (
                      <button
                        type="button"
                        onClick={() => onSelectPerfume(originalTargetId)}
                        className="text-left font-serif text-lg font-semibold text-charcoal leading-snug break-words group-hover:text-sage transition block cursor-pointer before:content-[''] before:absolute before:inset-0 before:z-0"
                      >
                        {originalDisplayName}
                      </button>
                    ) : (
                      <strong className="font-serif text-lg font-semibold text-charcoal leading-snug break-words block">
                        {originalDisplayName}
                      </strong>
                    )}
                    <p className="text-xs text-sage font-semibold mt-0.5">
                      {originalDisplayBrand}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate leading-relaxed">{perfume.buyingGuide.original.note}</p>

                {originalTargetId ? (
                  <button
                    type="button"
                    onClick={() => onSelectPerfume(originalTargetId)}
                    className="relative z-10 w-full min-h-[40px] px-3 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-charcoal text-xs font-semibold cursor-pointer transition"
                  >
                    Ver ficha da versão original
                  </button>
                ) : (
                  <p className="text-[11px] text-slate italic">
                    Original ainda não catalogado individualmente no Wiki Parfum.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-alabaster border border-gold/70 p-5 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-md bg-sand text-gold-ink border border-gold/50">
                    {perfume.category === 'Inspirado' ? 'Perfume Visualizado' : 'Versão Original'}
                  </span>
                  <PriceTierBadge priceRange={viewedPriceRange} size="sm" align="right" />
                </div>

                <div className="flex items-start gap-3">
                  <SuggestionBottleThumb
                    linkedPerfume={perfume}
                    name={perfume.buyingGuide.original.name}
                    fallbackLiquidHex={perfume.bottleLiquidHex}
                    fallbackAccentHex={perfume.bottleAccentHex}
                  />
                  <div className="min-w-0">
                    <h3 className="font-serif text-xl font-semibold text-charcoal leading-snug">
                      {perfume.buyingGuide.original.name}
                    </h3>
                    <p className="text-xs text-sage font-semibold mt-0.5">
                      {perfume.brand}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate leading-relaxed">{viewedNote}</p>
                <p className="text-[11px] text-slate">
                  <strong className="text-charcoal">Onde encontrar:</strong>{' '}
                  {viewedStores}
                </p>
              </div>

              <div className="space-y-2">
                <a
                  href={purchaseOptions.primary.url}
                  target="_blank"
                  rel={
                    purchaseOptions.primary.isAffiliate
                      ? 'noopener noreferrer sponsored'
                      : 'noopener noreferrer'
                  }
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                >
                  <ShoppingBagIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{purchaseOptions.primary.label}</span>
                  <ExternalLinkIcon className="w-3.5 h-3.5 shrink-0" />
                </a>
                {purchaseOptions.secondary.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel={link.isAffiliate ? 'noopener noreferrer sponsored' : 'noopener noreferrer'}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-sand border border-hairline text-charcoal text-xs font-semibold transition"
                  >
                    <span>{link.label}</span>
                    <ExternalLinkIcon className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-alabaster border border-hairline p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <span className="inline-block text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-md bg-sage/15 text-sage-dark">
                Similares (Mesma Proposta)
              </span>

              {perfume.buyingGuide.similares.length === 0 ? (
                <p className="text-xs text-slate leading-relaxed bg-white rounded-xl p-4 border border-hairline">
                  Nenhum similar direto catalogado ainda para esta fragrância.
                </p>
              ) : (
                perfume.buyingGuide.similares.map((similar) => {
                  const linked = resolveSuggestedPerfume(
                    similar.linkedPerfumeId,
                    similar.name,
                    similar.brand,
                  );
                  const targetId = similar.linkedPerfumeId ?? linked?.id;
                  const similarBuyLink = resolveAlternativePurchaseLink(similar, linked);

                  return (
                    <div
                      key={`${similar.brand}-${similar.name}`}
                      className={`bg-white rounded-xl p-4 border border-hairline space-y-2.5 ${
                        targetId
                          ? 'relative group cursor-pointer hover:border-sage/70 hover:shadow-sm transition'
                          : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <SuggestionBottleThumb
                          linkedPerfume={linked}
                          name={similar.name}
                          fallbackLiquidHex={perfume.bottleLiquidHex}
                          fallbackAccentHex="#5E716A"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div>
                            {targetId ? (
                              <button
                                type="button"
                                onClick={() => onSelectPerfume(targetId)}
                                className="text-left text-sm font-semibold text-charcoal leading-snug break-words group-hover:text-sage transition block cursor-pointer before:content-[''] before:absolute before:inset-0 before:z-0"
                              >
                                {similar.name}
                              </button>
                            ) : (
                              <strong className="text-sm font-semibold text-charcoal leading-snug break-words block">
                                {similar.name}
                              </strong>
                            )}
                            <span className="text-xs text-slate block mt-0.5">{similar.brand}</span>
                          </div>
                          <div>
                            <PriceTierBadge
                              priceRange={linked ? resolvePerfumeOwnPriceRange(linked) : similar.priceRange}
                              size="sm"
                            />
                          </div>
                          <span className="inline-block text-[11px] font-semibold text-sage">
                            {similar.similarityLabel}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate leading-relaxed">{similar.description}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {targetId && (
                          <button
                            type="button"
                            onClick={() => onSelectPerfume(targetId)}
                            className="relative z-10 cursor-pointer min-h-[40px] px-3 py-1.5 rounded-lg bg-sand hover:bg-hairline text-charcoal text-xs font-semibold transition"
                          >
                            Abrir ficha
                          </button>
                        )}
                        <a
                          href={similarBuyLink.url}
                          target="_blank"
                          rel={
                            similarBuyLink.isAffiliate
                              ? 'noopener noreferrer sponsored'
                              : 'noopener noreferrer'
                          }
                          className="relative z-10 cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-alabaster hover:bg-sand text-charcoal text-xs font-semibold transition"
                        >
                          <span>{similarBuyLink.label}</span>
                          <ExternalLinkIcon className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-alabaster border border-hairline p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <span className="inline-block text-[11px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-md bg-sand text-charcoal border border-hairline">
                Inspirados / Contratipos
              </span>

              {perfume.buyingGuide.inspirados.length === 0 ? (
                <p className="text-xs text-slate leading-relaxed bg-white rounded-xl p-4 border border-hairline">
                  Sem contratipos diretos catalogados (fragrância autoral ou já acessível).
                </p>
              ) : (
                perfume.buyingGuide.inspirados.map((inspired) => {
                  const linked = resolveSuggestedPerfume(
                    inspired.linkedPerfumeId,
                    inspired.name,
                    inspired.brand,
                  );
                  const targetId = inspired.linkedPerfumeId ?? linked?.id;
                  const inspiredBuyLink = resolveAlternativePurchaseLink(inspired, linked);

                  return (
                    <div
                      key={`${inspired.brand}-${inspired.name}`}
                      className={`bg-white rounded-xl p-4 border border-hairline space-y-2.5 ${
                        targetId
                          ? 'relative group cursor-pointer hover:border-gold/80 hover:shadow-sm transition'
                          : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <SuggestionBottleThumb
                          linkedPerfume={linked}
                          name={inspired.name}
                          fallbackLiquidHex={perfume.bottleLiquidHex}
                          fallbackAccentHex="#B89B72"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div>
                            {targetId ? (
                              <button
                                type="button"
                                onClick={() => onSelectPerfume(targetId)}
                                className="text-left text-sm font-semibold text-charcoal leading-snug break-words group-hover:text-sage transition block cursor-pointer before:content-[''] before:absolute before:inset-0 before:z-0"
                              >
                                {inspired.name}
                              </button>
                            ) : (
                              <strong className="text-sm font-semibold text-charcoal leading-snug break-words block">
                                {inspired.name}
                              </strong>
                            )}
                            <span className="text-xs text-slate block mt-0.5">{inspired.brand}</span>
                          </div>
                          <div>
                            <PriceTierBadge
                              priceRange={linked ? resolvePerfumeOwnPriceRange(linked) : inspired.priceRange}
                              size="sm"
                            />
                          </div>
                          <span className="inline-block text-[11px] font-semibold text-gold-ink">
                            {inspired.similarityLabel}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate leading-relaxed">{inspired.description}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {targetId && (
                          <button
                            type="button"
                            onClick={() => onSelectPerfume(targetId)}
                            className="relative z-10 cursor-pointer min-h-[40px] px-3 py-1.5 rounded-lg bg-sand hover:bg-hairline text-charcoal text-xs font-semibold transition"
                          >
                            Abrir ficha
                          </button>
                        )}
                        <a
                          href={inspiredBuyLink.url}
                          target="_blank"
                          rel={
                            inspiredBuyLink.isAffiliate
                              ? 'noopener noreferrer sponsored'
                              : 'noopener noreferrer'
                          }
                          className="relative z-10 cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
                        >
                          <span>{inspiredBuyLink.label}</span>
                          <ExternalLinkIcon className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function SuggestionBottleThumb({
  linkedPerfume,
  name,
  fallbackLiquidHex,
  fallbackAccentHex,
}: {
  readonly linkedPerfume?: Perfume;
  readonly name: string;
  readonly fallbackLiquidHex: string;
  readonly fallbackAccentHex: string;
}) {
  return (
    <div className="w-14 h-[4.5rem] rounded-2xl bg-alabaster border border-hairline flex items-center justify-center p-1.5 shrink-0 group-hover:border-gold/60 transition">
      {linkedPerfume ? (
        <PerfumeBottleMedia perfume={linkedPerfume} size="sm" />
      ) : (
        <BottleIllustration
          liquidHex={fallbackLiquidHex}
          accentHex={fallbackAccentHex}
          glassStyle="clear"
          size="sm"
          label={`Ilustração do frasco de ${name}`}
        />
      )}
    </div>
  );
}

function PyramidCard({
  title,
  duration,
  notes,
  onSelectNote,
}: {
  readonly title: string;
  readonly duration: string;
  readonly notes: readonly string[];
  readonly onSelectNote: (note: string) => void;
}) {
  return (
    <div className="bg-alabaster rounded-2xl p-4 border border-hairline space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-charcoal">{title}</h3>
        <span className="text-[11px] font-medium text-slate">{duration}</span>
      </div>
      {notes.length === 0 ? (
        <p className="text-xs text-slate italic">Não detalhado oficialmente pela marca.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {notes.map((note) => (
            <button
              key={note}
              type="button"
              onClick={() => onSelectNote(note)}
              title={`Filtrar catálogo pela nota ${note}`}
              className="min-h-[32px] px-3 py-1 rounded-full bg-white hover:bg-sage hover:text-white hover:border-sage border border-hairline text-xs text-charcoal font-medium transition cursor-pointer"
            >
              {note}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
