import type {
  AccordName,
  AccordWeight,
  AudienceProfile,
  BottleGlassStyle,
  ClimateProfile,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../src/domain/entities/Perfume';

export interface PerfumeSeed {
  readonly id: string;
  readonly name: string;
  readonly brand: string;
  readonly line?: string;
  readonly origin: PerfumeOrigin;
  readonly country: string;
  readonly concentrationType: ConcentrationType;
  readonly audience: AudienceProfile;
  readonly olfactoryFamily: string;
  readonly accords: readonly [AccordName, number][];
  readonly topo: readonly string[];
  readonly coracao: readonly string[];
  readonly fundo: readonly string[];
  readonly occasions: readonly string[];
  readonly priceRange: string;
  readonly liquidHex: string;
  readonly accentHex: string;
  readonly glassStyle?: BottleGlassStyle;
  readonly category?: PerfumeCategory;
  readonly year?: number;
  readonly perfumer?: string;
  readonly volumeOptions?: string;
  readonly concentration?: string;
  readonly concentrationShort?: string;
  readonly summary?: string;
  readonly inspiredById?: string;
  readonly inspiredByName?: string;
  readonly inspiredByBrand?: string;
  readonly inspiredByPrice?: string;
}

interface ConcentrationDefaults {
  readonly concentration: string;
  readonly concentrationShort: string;
  readonly volumeOptions: string;
  readonly longevityHours: string;
  readonly projection: string;
}

const DEFAULTS_BY_CONCENTRATION: Record<ConcentrationType, ConcentrationDefaults> = {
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

function normalizeSearchQuery(brand: string, name: string): string {
  return `${brand} ${name} comprar`
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function deriveClimate(occasions: readonly string[], accords: readonly [AccordName, number][]): ClimateProfile {
  const occSet = new Set(occasions.map((o) => o.toLowerCase()));
  const warmAccords = new Set<AccordName>(['baunilha', 'doce', 'âmbar', 'especiado', 'amadeirado']);
  const freshAccords = new Set<AccordName>(['cítrico', 'aquático', 'fresco', 'aromático', 'lavanda']);

  let warmScore = 0;
  let freshScore = 0;
  for (const [name, pct] of accords) {
    if (warmAccords.has(name)) warmScore += pct;
    if (freshAccords.has(name)) freshScore += pct;
  }

  const isNoite = occSet.has('noite') || occSet.has('encontros') || occSet.has('inverno');
  const isDia = occSet.has('dia') || occSet.has('verão') || occSet.has('trabalho') || occSet.has('lazer');

  const biasWarm = warmScore >= freshScore;

  return {
    inverno: isNoite ? 86 : biasWarm ? 72 : 42,
    primavera: isDia ? 86 : 64,
    verao: occSet.has('verão') ? 92 : biasWarm && !isDia ? 32 : 70,
    outono: biasWarm ? 84 : 68,
    dia: isDia ? 88 : 54,
    noite: isNoite ? 90 : 58,
  };
}

function formatHighlights(seed: PerfumeSeed): string {
  const notes = [...seed.topo.slice(0, 2), ...seed.coracao.slice(0, 1), ...seed.fundo.slice(0, 1)];
  return notes.join(', ');
}

export function materializeSeed(
  seed: PerfumeSeed,
  existingById: ReadonlyMap<string, Perfume>,
): Perfume {
  const defaults = DEFAULTS_BY_CONCENTRATION[seed.concentrationType];
  const accords: AccordWeight[] = seed.accords.map(([name, pct]) => ({ name, pct }));
  const line = seed.line ?? seed.brand;
  const volumeOptions = seed.volumeOptions ?? defaults.volumeOptions;
  const concentration = seed.concentration ?? defaults.concentration;
  const concentrationShort = seed.concentrationShort ?? defaults.concentrationShort;

  const originalRef = seed.inspiredById ? existingById.get(seed.inspiredById) : undefined;
  const isContratipo = Boolean(seed.category === 'Inspirado' || seed.inspiredById || seed.inspiredByName);

  const originalName = originalRef
    ? originalRef.buyingGuide.original.name
    : seed.inspiredByName && seed.inspiredByBrand
      ? `${seed.inspiredByBrand} ${seed.inspiredByName}`
      : `${seed.brand} ${seed.name} (${volumeOptions})`;

  const originalBrand = originalRef
    ? originalRef.brand
    : seed.inspiredByBrand ?? seed.brand;

  const originalPriceRange = originalRef
    ? originalRef.buyingGuide.original.priceRange
    : seed.inspiredByPrice ?? seed.priceRange;

  const originalStores = originalRef
    ? originalRef.buyingGuide.original.stores
    : seed.origin === 'Nacional'
      ? `Loja oficial ${seed.brand} e perfumarias nacionais`
      : 'Sephora, Época Cosméticos, Beleza na Web';

  const originalSearchQuery = originalRef
    ? originalRef.buyingGuide.original.searchQuery
    : normalizeSearchQuery(originalBrand, seed.inspiredByName ?? seed.name);

  const originalNote = isContratipo
    ? `Referência olfativa para ${seed.name} (${seed.brand}, faixa de ${seed.priceRange}).`
    : `Versão oficial ${concentrationShort} dentro da linha ${line} de ${seed.brand}.`;

  const defaultSummary = isContratipo && (originalRef || seed.inspiredByName)
    ? `${seed.name} de ${seed.brand} é uma fragrância ${seed.olfactoryFamily.toLowerCase()} inspirada em ${originalRef?.name ?? seed.inspiredByName} (${originalBrand}), com destaque para ${formatHighlights(seed)}.`
    : `${seed.name} de ${seed.brand} traz perfil ${seed.olfactoryFamily.toLowerCase()} com notas de ${formatHighlights(seed)}.`;

  return {
    id: seed.id,
    name: seed.name,
    brand: seed.brand,
    line,
    imageUrl: '',
    category: seed.category ?? (isContratipo ? 'Inspirado' : 'Original'),
    origin: seed.origin,
    country: seed.country,
    concentrationType: seed.concentrationType,
    volumeOptions,
    audience: seed.audience,
    olfactoryFamily: seed.olfactoryFamily,
    perfumer: seed.perfumer ?? `Perfumaria ${seed.brand}`,
    ...(seed.year ? { year: seed.year } : {}),
    concentration,
    concentrationShort,
    longevityHours: defaults.longevityHours,
    projection: defaults.projection,
    bottleColorType: `Frasco ${line} (${seed.olfactoryFamily})`,
    bottleGlassStyle: seed.glassStyle ?? 'tinted',
    bottleLiquidHex: seed.liquidHex,
    bottleAccentHex: seed.accentHex,
    bottleMeaning: `Identidade visual da linha ${line} com foco em ${seed.accords.slice(0, 2).map(([a]) => a).join(' e ')}.`,
    summary: seed.summary ?? defaultSummary,
    occasions: seed.occasions,
    climateStats: deriveClimate(seed.occasions, seed.accords),
    accords,
    pyramid: {
      topo: seed.topo,
      coracao: seed.coracao,
      fundo: seed.fundo,
    },
    buyingGuide: {
      original: {
        name: originalName,
        brand: originalBrand,
        priceRange: originalPriceRange,
        stores: originalStores,
        searchQuery: originalSearchQuery,
        note: originalNote,
        ...(originalRef ? { linkedPerfumeId: originalRef.id } : {}),
      },
      similares: [],
      inspirados: [],
    },
  };
}
