import { useEffect, useId, useRef, useState } from 'react';
import {
  parsePriceRangeText,
  type ParsedPerfumePrice,
} from '../../../domain/services/perfumePriceUtils';

interface PriceTierBadgeProps {
  readonly priceRange?: string;
  readonly parsedPrice?: ParsedPerfumePrice;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly align?: 'left' | 'center' | 'right';
  readonly className?: string;
}

export function PriceTierBadge({
  priceRange,
  parsedPrice,
  size = 'md',
  align = 'left',
  className = '',
}: PriceTierBadgeProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  const price = parsedPrice ?? parsePriceRangeText(priceRange ?? '');
  const isOpen = hovered || pinned;

  useEffect(() => {
    if (!pinned) return;

    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    }

    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [pinned]);

  if (!price.hasNumericPrice) {
    return (
      <span
        className={`inline-flex items-center text-xs font-medium text-slate ${className}`.trim()}
      >
        {price.shortLabel || 'Sob consulta'}
      </span>
    );
  }

  const sizeClass =
    size === 'lg'
      ? 'min-h-[32px] px-2.5 py-1 text-sm tracking-[0.06em]'
      : size === 'sm'
        ? 'min-h-[26px] px-2 py-0.5 text-xs tracking-[0.05em]'
        : 'min-h-[28px] px-2.5 py-0.5 text-xs sm:text-[13px] tracking-[0.06em]';

  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  return (
    <span
      ref={containerRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative z-10 inline-flex items-center ${className}`.trim()}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={`Faixa de preço ${price.tier.symbol} (${price.tier.rangeLabel}). Ver valor médio de referência`}
        title={`${price.tier.symbol} (${price.tier.rangeLabel}) · ${price.formatted}`}
        onClick={(event) => {
          event.stopPropagation();
          setPinned((prev) => !prev);
        }}
        onBlur={(event) => {
          if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
            setHovered(false);
            setPinned(false);
          }
        }}
        className={`inline-flex items-center justify-center rounded-lg border font-bold tabular-nums transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage ${
          isOpen
            ? 'bg-sand border-gold text-charcoal'
            : 'bg-sand/85 border-gold/55 text-gold-ink hover:bg-sand hover:border-gold hover:text-charcoal'
        } ${sizeClass}`}
      >
        <span>{price.tier.symbol}</span>
      </button>

      {isOpen && (
        <span
          id={tooltipId}
          role="tooltip"
          onClick={(event) => event.stopPropagation()}
          className={`absolute bottom-full mb-2 w-56 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-hairline shadow-lg p-3 text-left z-40 atelier-fade-in ${alignClass}`}
        >
          <span className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-gold-ink">
            <span>Faixa {price.tier.symbol}</span>
            <span className="text-slate font-semibold normal-case tracking-normal">
              {price.tier.rangeLabel}
            </span>
          </span>
          <span className="mt-1.5 block text-xs font-semibold text-charcoal leading-snug">
            {price.formatted}
          </span>
          <span className="mt-1 block text-[11px] text-slate leading-relaxed">
            Referência média no Brasil, sujeita a variação nas lojas.
          </span>
        </span>
      )}
    </span>
  );
}
