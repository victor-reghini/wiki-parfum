import { useEffect, useState } from 'react';
import type { Perfume } from '../../../domain/entities/Perfume';
import { BottleIllustration } from './BottleIllustration';

export type PerfumeMediaProps = {
  readonly perfume: Pick<
    Perfume,
    'name' | 'brand' | 'imageUrl' | 'thumbUrl' | 'bottleLiquidHex' | 'bottleAccentHex' | 'bottleGlassStyle'
  >;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly priority?: boolean;
};

const SIZE_CLASSES = {
  sm: 'w-12 h-16',
  md: 'w-16 h-22 sm:w-20 sm:h-26',
  lg: 'w-40 h-52 sm:w-48 sm:h-60',
} as const;

const SIZE_DIMENSIONS = {
  sm: { width: 48, height: 64 },
  md: { width: 80, height: 104 },
  lg: { width: 192, height: 240 },
} as const;

export function PerfumeBottleMedia({
  perfume,
  size = 'md',
  priority = false,
}: PerfumeMediaProps) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
    setHasError(false);
  }, [perfume.imageUrl, perfume.thumbUrl]);

  const useThumb = size !== 'lg' && Boolean(perfume.thumbUrl) && !thumbFailed;
  const activeSrc = useThumb ? perfume.thumbUrl! : perfume.imageUrl;

  if (hasError || !activeSrc) {
    return (
      <BottleIllustration
        liquidHex={perfume.bottleLiquidHex}
        accentHex={perfume.bottleAccentHex}
        glassStyle={perfume.bottleGlassStyle}
        size={size}
        label={`Ilustração do frasco de ${perfume.name}`}
      />
    );
  }

  const dimensions = SIZE_DIMENSIONS[size];

  return (
    <img
      src={activeSrc}
      alt={`Frasco do perfume ${perfume.name} de ${perfume.brand}`}
      width={dimensions.width}
      height={dimensions.height}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={size === 'lg' && priority ? 'high' : 'auto'}
      decoding="async"
      onError={() => {
        if (useThumb && perfume.imageUrl && perfume.imageUrl !== perfume.thumbUrl) {
          setThumbFailed(true);
        } else {
          setHasError(true);
        }
      }}
      className={`${SIZE_CLASSES[size]} rounded-xl object-contain select-none shrink-0 drop-shadow-[0_8px_16px_rgba(31,36,33,0.12)]`}
    />
  );
}
