import { memo } from 'react';
import type { RankedPerfume } from '../../../application/useCases/RankPerfumesUseCase';
import type { PerfumeRatingValue } from '../../../domain/entities/Rating';
import type { AccordFilter } from '../../../domain/services/CompatibilityScorer';
import {
  formatAudienceBadgeLabel,
  resolveEffectiveAudience,
} from '../../../domain/services/audienceFilterUtils';
import {
  getUniquePerfumeNotes,
  normalizeNoteText,
} from '../../../domain/services/noteFilterUtils';
import { parsePerfumePriceBounds } from '../../../domain/services/perfumePriceUtils';
import { ACCORD_PALETTE } from '../../../infrastructure/data/accordPalette';
import { PerfumeBottleMedia } from '../common/PerfumeBottleMedia';
import { PerfumeRatingControl } from '../common/PerfumeRatingControl';
import { PriceTierBadge } from '../common/PriceTierBadge';
import { CheckIcon, CompareScaleIcon, HeartIcon } from '../icons/AtelierIcons';

const MAX_CARD_NOTES = 8;

interface PerfumeCardProps {
  readonly item: RankedPerfume;
  readonly rankIndex: number;
  readonly hasActiveSliders: boolean;
  readonly showCompatibility?: boolean;
  readonly activeAccordFilters: readonly AccordFilter[];
  readonly activeNoteFilters: readonly string[];
  readonly isInComparison: boolean;
  readonly isFavorite: boolean;
  readonly userRating?: PerfumeRatingValue | null;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume?: (perfumeId: string, rating: PerfumeRatingValue) => void;
}

export const PerfumeCard = memo(function PerfumeCard({
  item,
  rankIndex,
  hasActiveSliders,
  showCompatibility = hasActiveSliders,
  activeAccordFilters,
  activeNoteFilters,
  isInComparison,
  isFavorite,
  userRating = null,
  onOpenDetail,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
}: PerfumeCardProps) {
  const { perfume, compatibility } = item;
  const topAccords = perfume.accords.slice(0, 4);
  const priceInfo = parsePerfumePriceBounds(perfume);

  const activeNoteSet =
    activeNoteFilters.length > 0
      ? new Set(activeNoteFilters.map(normalizeNoteText).filter(Boolean))
      : null;
  const allNotes = getUniquePerfumeNotes(perfume);
  const orderedNotes =
    activeNoteSet && activeNoteSet.size > 0
      ? [
          ...allNotes.filter((note) => activeNoteSet.has(normalizeNoteText(note))),
          ...allNotes.filter((note) => !activeNoteSet.has(normalizeNoteText(note))),
        ]
      : allNotes;
  const visibleNotes = orderedNotes.slice(0, MAX_CARD_NOTES);
  const hiddenNotesCount = Math.max(0, orderedNotes.length - visibleNotes.length);

  const badgeStyle =
    compatibility.tier === 'high'
      ? 'bg-sage/15 text-sage-dark border-sage/35'
      : compatibility.tier === 'medium'
        ? 'bg-sand text-gold-ink border-gold/60'
        : 'bg-sand text-slate border-hairline';

  const barColor =
    compatibility.tier === 'high'
      ? '#5E716A'
      : compatibility.tier === 'medium'
        ? '#B89B72'
        : '#9A968D';

  return (
    <article
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button, a')) return;
        onOpenDetail(perfume.id);
      }}
      className="perfume-card relative group cursor-pointer bg-white rounded-3xl border border-hairline hover:border-gold/80 hover:shadow-[0_10px_28px_rgba(31,36,33,0.06)] p-5 sm:p-6 transition flex flex-col justify-between"
    >
      <div>
        {showCompatibility && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-hairline">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-alabaster border border-hairline text-[11px] font-bold text-charcoal inline-flex items-center justify-center tabular-nums">
                #{rankIndex + 1}
              </span>
              <span className="text-xs font-medium text-slate">{compatibility.label}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-14 h-1.5 bg-hairline rounded-full overflow-hidden hidden sm:block">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${compatibility.score}%`, backgroundColor: barColor }}
                />
              </div>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${badgeStyle}`}>
                {compatibility.score}% afim
              </span>
            </div>
          </div>
        )}

        <div className="flex items-start gap-4 sm:gap-5">
          <div className="w-24 sm:w-28 shrink-0 bg-alabaster rounded-2xl py-3.5 px-2 border border-hairline group-hover:border-gold/50 flex flex-col items-center justify-center transition">
            <div className="transition-transform duration-200 group-hover:scale-[1.03]">
              <PerfumeBottleMedia perfume={perfume} size="md" priority={rankIndex === 0} />
            </div>
            <span className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-slate">
              {perfume.category}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] uppercase tracking-wider text-slate font-semibold truncate">
                {perfume.brand}
              </span>
              <span className="text-[11px] font-medium text-slate bg-sand px-2.5 py-0.5 rounded-md shrink-0">
                {perfume.year ?? perfume.line ?? perfume.origin}
              </span>
            </div>

            <h3 className="font-serif text-2xl font-semibold text-charcoal mt-1 leading-tight">
              <button
                type="button"
                onClick={() => onOpenDetail(perfume.id)}
                className="text-left hover:text-sage group-hover:text-sage transition rounded-md cursor-pointer before:content-[''] before:absolute before:inset-0 before:z-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage"
              >
                {perfume.name}
              </button>
            </h3>

            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sand text-charcoal">
                {perfume.origin}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-alabaster border border-hairline text-charcoal">
                {formatAudienceBadgeLabel(resolveEffectiveAudience(perfume))}
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-sage/12 text-sage-dark">
                {perfume.concentrationShort}
              </span>
              {perfume.isPartialSheet && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-alabaster border border-hairline text-slate">
                  Ficha resumida
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-slate">
              <span>
                Fixação: <strong className="text-charcoal font-semibold">{perfume.longevityHours}</strong>
              </span>
              <span aria-hidden="true" className="text-hairline">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span>Faixa de preço:</span>
                <PriceTierBadge parsedPrice={priceInfo} size="sm" align="right" />
              </span>
            </div>

            <p className="mt-2.5 text-xs sm:text-[13px] text-slate line-clamp-2 leading-relaxed">
              {perfume.summary}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-hairline space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {topAccords.map((accord) => {
            const palette = ACCORD_PALETTE[accord.name];
            const isFiltered = activeAccordFilters.some((f) => f.name === accord.name);
            return (
              <span
                key={accord.name}
                style={{ backgroundColor: palette.bg, color: palette.text }}
                className={`text-[11px] font-medium px-2.5 py-1 rounded-md capitalize ${
                  isFiltered ? 'ring-1 ring-charcoal/50 font-semibold' : ''
                }`}
              >
                {accord.name} {accord.pct}%
              </span>
            );
          })}
        </div>

        {visibleNotes.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate block">
                Notas
              </span>
              {item.totalNoteFilters && item.totalNoteFilters > 1 && item.matchedNotesCount ? (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sage/12 text-sage-dark tabular-nums">
                  {item.matchedNotesCount}/{item.totalNoteFilters} em comum
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleNotes.map((note) => {
                const isFiltered = Boolean(
                  activeNoteSet && activeNoteSet.has(normalizeNoteText(note)),
                );
                return (
                  <span
                    key={note}
                    className={`text-[11px] px-2.5 py-0.5 rounded-full border ${
                      isFiltered
                        ? 'bg-sage/12 border-sage/40 text-charcoal font-semibold'
                        : 'bg-alabaster border-hairline text-slate font-medium'
                    }`}
                  >
                    {note}
                  </span>
                );
              })}
              {hiddenNotesCount > 0 && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-sand text-slate">
                  +{hiddenNotesCount}
                </span>
              )}
            </div>
          </div>
        )}

        {onRatePerfume && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate">
              {userRating === 'love'
                ? 'Você amou'
                : userRating === 'like'
                  ? 'Você gostou'
                  : userRating === 'dislike'
                    ? 'Não gostei'
                    : 'Avalie este perfume'}
            </span>
            <PerfumeRatingControl
              perfumeId={perfume.id}
              perfumeName={perfume.name}
              rating={userRating}
              onRate={onRatePerfume}
              variant="compact"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(perfume.id)}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? `Remover ${perfume.name} dos favoritos`
                  : `Adicionar ${perfume.name} aos favoritos`
              }
              title={isFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
              className={`relative z-10 cursor-pointer min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border transition ${
                isFavorite
                  ? 'bg-[#F9EFEE] text-[#B8685E] border-[#C9857C]/60'
                  : 'bg-alabaster text-slate border-hairline hover:text-[#B8685E] hover:bg-sand'
              }`}
            >
              <HeartIcon className="w-4 h-4" filled={isFavorite} />
            </button>

            <button
              type="button"
              onClick={() => onToggleCompare(perfume.id)}
              aria-pressed={isInComparison}
              className={`relative z-10 cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                isInComparison
                  ? 'bg-sand text-charcoal border-sage'
                  : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
              }`}
            >
              {isInComparison ? (
                <>
                  <CheckIcon className="w-3.5 h-3.5 text-sage" />
                  <span>No comparador</span>
                </>
              ) : (
                <>
                  <CompareScaleIcon className="w-3.5 h-3.5" />
                  <span>Comparar</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(perfume.id)}
            className="relative z-10 cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
          >
            <span>Abrir ficha</span>
          </button>
        </div>
      </div>
    </article>
  );
});
