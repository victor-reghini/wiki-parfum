import type {
  AccordWeight,
  AlternativeRecommendation,
  AudienceProfile,
  BottleGlassStyle,
  ClimateProfile,
  ConcentrationType,
  OlfactoryPyramid,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../../domain/entities/Perfume';

export interface PerfumeBlueprint {
  readonly id: string;
  readonly name: string;
  readonly brand: string;
  readonly line: string;
  readonly origin: PerfumeOrigin;
  readonly country: string;
  readonly concentrationType: ConcentrationType;
  readonly audience: AudienceProfile;
  readonly olfactoryFamily: string;
  readonly accords: readonly AccordWeight[];
  readonly pyramid: OlfactoryPyramid;
  readonly summary: string;
  readonly occasions: readonly string[];
  readonly climateStats: ClimateProfile;
  readonly priceRange: string;
  readonly bottleLiquidHex: string;
  readonly bottleAccentHex: string;
  readonly category?: PerfumeCategory;
  readonly imageUrl?: string;
  readonly isPartialSheet?: boolean;
  readonly volumeOptions?: string;
  readonly perfumer?: string;
  readonly year?: number;
  readonly concentration?: string;
  readonly concentrationShort?: string;
  readonly longevityHours?: string;
  readonly projection?: string;
  readonly bottleColorType?: string;
  readonly bottleGlassStyle?: BottleGlassStyle;
  readonly bottleMeaning?: string;
  readonly stores?: string;
  readonly note?: string;
  readonly similares?: readonly AlternativeRecommendation[];
  readonly inspirados?: readonly AlternativeRecommendation[];
}

interface ConcentrationDefaults {
  readonly concentration: string;
  readonly concentrationShort: string;
  readonly volumeOptions: string;
  readonly longevityHours: string;
  readonly projection: string;
}

const CONCENTRATION_DEFAULTS: Record<ConcentrationType, ConcentrationDefaults> = {
  'Body Splash': {
    concentration: 'Body Splash / Bruma Perfumada',
    concentrationShort: 'Body Splash (2 a 5%)',
    volumeOptions: '200ml',
    longevityHours: '2h a 4h',
    projection: 'Suave e refrescante (45min)',
  },
  'Deo Colônia': {
    concentration: 'Desodorante Colônia',
    concentrationShort: 'Deo Colônia (6 a 12%)',
    volumeOptions: '100ml',
    longevityHours: '5h a 7h',
    projection: 'Moderada (1h30)',
  },
  EDT: {
    concentration: 'Eau de Toilette',
    concentrationShort: 'EDT (8 a 14%)',
    volumeOptions: '50ml, 100ml',
    longevityHours: '6h a 8h',
    projection: 'Moderada (1h45)',
  },
  EDP: {
    concentration: 'Eau de Parfum',
    concentrationShort: 'EDP (15 a 20%)',
    volumeOptions: '50ml, 100ml',
    longevityHours: '8h a 10h',
    projection: 'Moderada a alta (2h)',
  },
  Parfum: {
    concentration: 'Parfum / Extrait',
    concentrationShort: 'Parfum (20 a 30%)',
    volumeOptions: '50ml, 100ml',
    longevityHours: '10h a 14h',
    projection: 'Alta e envolvente (2h30)',
  },
};

function resolveDefaultStores(brand: string, origin: PerfumeOrigin): string {
  if (origin === 'Nacional') {
    return `Loja oficial ${brand} e perfumarias nacionais`;
  }
  return 'Sephora, Época Cosméticos, Beleza na Web';
}

function buildSearchQuery(brand: string, name: string): string {
  return `${brand} ${name} comprar`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPerfume(spec: PerfumeBlueprint): Perfume {
  const defaults = CONCENTRATION_DEFAULTS[spec.concentrationType];
  const primaryAccords = spec.accords
    .slice(0, 2)
    .map((accord) => accord.name)
    .join(' e ');

  return {
    id: spec.id,
    name: spec.name,
    brand: spec.brand,
    line: spec.line,
    ...(spec.isPartialSheet ? { isPartialSheet: true } : {}),
    imageUrl: spec.imageUrl ?? '',
    category: spec.category ?? 'Original',
    origin: spec.origin,
    country: spec.country,
    concentrationType: spec.concentrationType,
    volumeOptions: spec.volumeOptions ?? defaults.volumeOptions,
    audience: spec.audience,
    olfactoryFamily: spec.olfactoryFamily,
    perfumer: spec.perfumer ?? `Perfumaria ${spec.brand}`,
    ...(spec.year ? { year: spec.year } : {}),
    concentration: spec.concentration ?? defaults.concentration,
    concentrationShort: spec.concentrationShort ?? defaults.concentrationShort,
    longevityHours: spec.longevityHours ?? defaults.longevityHours,
    projection: spec.projection ?? defaults.projection,
    bottleColorType:
      spec.bottleColorType ?? `Frasco ${spec.line} (${spec.olfactoryFamily})`,
    bottleGlassStyle: spec.bottleGlassStyle ?? 'tinted',
    bottleLiquidHex: spec.bottleLiquidHex,
    bottleAccentHex: spec.bottleAccentHex,
    bottleMeaning:
      spec.bottleMeaning ??
      `Identidade visual da linha ${spec.line} com foco em acordes de ${primaryAccords}.`,
    summary: spec.summary,
    occasions: spec.occasions,
    climateStats: spec.climateStats,
    accords: spec.accords,
    pyramid: spec.pyramid,
    buyingGuide: {
      original: {
        name: `${spec.brand} ${spec.name} (${spec.volumeOptions ?? defaults.volumeOptions})`,
        brand: spec.brand,
        priceRange: spec.priceRange,
        stores: spec.stores ?? resolveDefaultStores(spec.brand, spec.origin),
        searchQuery: buildSearchQuery(spec.brand, spec.name),
        note:
          spec.note ??
          `Variação oficial ${spec.concentrationShort ?? defaults.concentrationShort} dentro da linha ${spec.line} de ${spec.brand}.`,
      },
      similares: spec.similares ?? [],
      inspirados: spec.inspirados ?? [],
    },
  };
}
