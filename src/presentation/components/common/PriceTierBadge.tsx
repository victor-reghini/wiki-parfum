import { memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

interface PopoverCoords {
  readonly left: number;
  readonly top?: number;
  readonly bottom?: number;
}

const POPOVER_WIDTH = 224;
const VIEWPORT_MARGIN = 12;
const VERTICAL_GAP = 8;
const MIN_SPACE_ABOVE = 116;

function PriceTierPopover({
  tooltipId,
  price,
  align,
  pinned,
  anchorRef,
  onMouseEnter,
  onMouseLeave,
  onClose,
}: {
  readonly tooltipId: string;
  readonly price: ParsedPerfumePrice;
  readonly align: 'left' | 'center' | 'right';
  readonly pinned: boolean;
  readonly anchorRef: React.RefObject<HTMLButtonElement | null>;
  readonly onMouseEnter: () => void;
  readonly onMouseLeave: () => void;
  readonly onClose: () => void;
}) {
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  useLayoutEffect(() => {
    function updateCoords() {
      if (typeof window === 'undefined' || !anchorRef.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth || 1024;
      const viewportHeight = window.innerHeight || 768;
      const measuredWidth = tooltipRef.current?.offsetWidth || POPOVER_WIDTH;
      const effectiveWidth = Math.min(measuredWidth, viewportWidth - VIEWPORT_MARGIN * 2);

      let idealLeft = rect.left;
      if (align === 'right') {
        idealLeft = rect.right - effectiveWidth;
      } else if (align === 'center') {
        idealLeft = rect.left + rect.width / 2 - effectiveWidth / 2;
      }

      const left = Math.max(
        VIEWPORT_MARGIN,
        Math.min(idealLeft, viewportWidth - effectiveWidth - VIEWPORT_MARGIN),
      );

      const placeAbove = rect.top >= MIN_SPACE_ABOVE || rect.top > viewportHeight - rect.bottom;
      if (placeAbove) {
        setCoords({
          left,
          bottom: Math.max(VIEWPORT_MARGIN, viewportHeight - rect.top + VERTICAL_GAP),
        });
      } else {
        setCoords({
          left,
          top: Math.max(VIEWPORT_MARGIN, rect.bottom + VERTICAL_GAP),
        });
      }
    }

    updateCoords();
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, true);
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
    };
  }, [align, anchorRef]);

  useEffect(() => {
    if (!pinned) return;

    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || tooltipRef.current?.contains(target)) {
        return;
      }
      onClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [anchorRef, onClose, pinned]);

  const node = (
    <span
      ref={tooltipRef}
      id={tooltipId}
      role="tooltip"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={(event) => event.stopPropagation()}
      style={{
        position: 'fixed',
        left: `${coords?.left ?? VIEWPORT_MARGIN}px`,
        ...(coords?.top !== undefined ? { top: `${coords.top}px` } : {}),
        ...(coords?.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
      }}
      className="w-56 max-w-[calc(100vw-24px)] rounded-2xl bg-white border border-hairline shadow-lg p-3 text-left z-[70] atelier-fade-in"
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
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}

export const PriceTierBadge = memo(function PriceTierBadge({
  priceRange,
  parsedPrice,
  size = 'md',
  align = 'left',
  className = '',
}: PriceTierBadgeProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const price = parsedPrice ?? parsePriceRangeText(priceRange ?? '');
  const isOpen = hovered || pinned;

  if (!price.hasNumericPrice) {
    return (
      <span
        className={`inline-flex items-center text-xs font-medium text-slate ${className}`.trim()}
      >
        {price.shortLabel || 'Sob consulta'}
      </span>
    );
  }

  const cancelScheduledClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    cancelScheduledClose();
    closeTimerRef.current = window.setTimeout(() => {
      setHovered(false);
      closeTimerRef.current = null;
    }, 90);
  };

  const closeAll = () => {
    cancelScheduledClose();
    setPinned(false);
    setHovered(false);
  };

  const sizeClass =
    size === 'lg'
      ? 'min-h-[32px] px-2.5 py-1 text-sm tracking-[0.06em]'
      : size === 'sm'
        ? 'min-h-[26px] px-2 py-0.5 text-xs tracking-[0.05em]'
        : 'min-h-[28px] px-2.5 py-0.5 text-xs sm:text-[13px] tracking-[0.06em]';

  return (
    <span className={`relative z-10 inline-flex items-center ${className}`.trim()}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-label={`Faixa de preço ${price.tier.symbol} (${price.tier.rangeLabel}). Ver valor médio de referência`}
        title={`${price.tier.symbol} (${price.tier.rangeLabel}) · ${price.formatted}`}
        onMouseEnter={() => {
          cancelScheduledClose();
          setHovered(true);
        }}
        onMouseLeave={scheduleHoverClose}
        onClick={(event) => {
          event.stopPropagation();
          setPinned((prev) => !prev);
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
        <PriceTierPopover
          tooltipId={tooltipId}
          price={price}
          align={align}
          pinned={pinned}
          anchorRef={buttonRef}
          onMouseEnter={() => {
            cancelScheduledClose();
            setHovered(true);
          }}
          onMouseLeave={scheduleHoverClose}
          onClose={closeAll}
        />
      )}
    </span>
  );
});
