import { memo } from 'react';
import type { PerfumeRatingValue } from '../../../domain/entities/Rating';
import { DoubleThumbUpIcon, ThumbDownIcon, ThumbUpIcon } from '../icons/AtelierIcons';

interface PerfumeRatingControlProps {
  readonly perfumeId: string;
  readonly perfumeName: string;
  readonly rating: PerfumeRatingValue | null;
  readonly onRate: (perfumeId: string, rating: PerfumeRatingValue) => void;
  readonly variant?: 'compact' | 'labeled' | 'responsive';
}

const RATING_OPTIONS: readonly {
  readonly value: PerfumeRatingValue;
  readonly shortLabel: string;
  readonly title: string;
  readonly activeClasses: string;
}[] = [
  {
    value: 'dislike',
    shortLabel: 'Não gostei',
    title: 'Não gostei',
    activeClasses: 'bg-[#F9EFEE] text-[#8C3B32] border-[#C9857C]/70',
  },
  {
    value: 'like',
    shortLabel: 'Gostei',
    title: 'Gostei',
    activeClasses: 'bg-sage/15 text-sage-dark border-sage/55',
  },
  {
    value: 'love',
    shortLabel: 'Amei',
    title: 'Amei!',
    activeClasses: 'bg-[#FBF3E4] text-gold-ink border-gold',
  },
];

export const PerfumeRatingControl = memo(function PerfumeRatingControl({
  perfumeId,
  perfumeName,
  rating,
  onRate,
  variant = 'compact',
}: PerfumeRatingControlProps) {
  return (
    <div
      role="group"
      aria-label={`Avaliar ${perfumeName}`}
      className="inline-flex items-center gap-1.5 flex-wrap"
    >
      {RATING_OPTIONS.map((option) => {
        const active = rating === option.value;
        const ariaLabel = active
          ? `Remover ${option.shortLabel.toLowerCase()} de ${perfumeName}`
          : option.value === 'love'
            ? `Amei ${perfumeName}`
            : `${option.shortLabel} de ${perfumeName}`;

        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onRate(perfumeId, option.value)}
            aria-pressed={active}
            aria-label={ariaLabel}
            title={option.title}
            className={`relative z-10 cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition ${
              variant === 'labeled'
                ? 'px-3 py-2'
                : variant === 'responsive'
                  ? 'min-w-[44px] px-2.5 sm:px-3.5 py-2'
                  : 'min-w-[44px] px-2.5 py-2'
            } ${
              active
                ? option.activeClasses
                : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
            }`}
          >
            {option.value === 'dislike' && <ThumbDownIcon className="w-4 h-4 shrink-0" filled={active} />}
            {option.value === 'like' && <ThumbUpIcon className="w-4 h-4 shrink-0" filled={active} />}
            {option.value === 'love' && <DoubleThumbUpIcon className="w-4 h-4 shrink-0" filled={active} />}
            {variant === 'labeled' && <span>{option.shortLabel}</span>}
            {variant === 'responsive' && <span className="hidden sm:inline">{option.shortLabel}</span>}
          </button>
        );
      })}
    </div>
  );
});
