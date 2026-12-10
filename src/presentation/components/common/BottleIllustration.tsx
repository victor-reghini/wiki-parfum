import type { BottleGlassStyle } from '../../../domain/entities/Perfume';

interface BottleIllustrationProps {
  readonly liquidHex: string;
  readonly accentHex: string;
  readonly glassStyle?: BottleGlassStyle;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly label?: string;
}

const DIMENSIONS = {
  sm: { width: 44, height: 62 },
  md: { width: 58, height: 82 },
  lg: { width: 96, height: 134 },
} as const;

export function BottleIllustration({
  liquidHex,
  accentHex,
  glassStyle = 'clear',
  size = 'md',
  label,
}: BottleIllustrationProps) {
  const { width, height } = DIMENSIONS[size];
  const bodyFill = glassStyle === 'opaque' ? liquidHex : '#FFFFFF';
  const bodyStroke = glassStyle === 'opaque' ? '#1F2421' : '#D4CFC3';
  const liquidOpacity = glassStyle === 'opaque' ? 1 : glassStyle === 'smoked' ? 0.92 : 0.86;
  const labelFill = glassStyle === 'opaque' ? '#FAF9F6' : '#FAF9F6';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 80 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="shrink-0"
    >
      <rect x="29" y="6" width="22" height="14" rx="3" fill={accentHex} />
      <rect x="33" y="20" width="14" height="7" rx="1.5" fill="#CFC9BE" />
      <rect x="16" y="27" width="48" height="78" rx="11" fill={bodyFill} stroke={bodyStroke} strokeWidth="2" />
      <rect
        x="20"
        y={glassStyle === 'opaque' ? 30 : 36}
        width="40"
        height={glassStyle === 'opaque' ? 71 : 65}
        rx="8"
        fill={liquidHex}
        fillOpacity={liquidOpacity}
      />
      {glassStyle === 'smoked' && (
        <rect x="20" y="36" width="40" height="24" rx="6" fill="#FFFFFF" fillOpacity="0.16" />
      )}
      <rect x="25" y="48" width="30" height="36" rx="4" fill={labelFill} fillOpacity="0.94" />
      <line x1="31" y1="60" x2="49" y2="60" stroke="#1F2421" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="34" y1="66" x2="46" y2="66" stroke={accentHex} strokeWidth="1.6" strokeLinecap="round" />
      <line x1="36" y1="72" x2="44" y2="72" stroke="#646B67" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
