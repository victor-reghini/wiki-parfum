import type { Perfume } from '../entities/Perfume';

/**
 * Normalizes a brand string for forgiving comparisons across diacritics,
 * casing, and punctuation variants.
 */
export function normalizeBrandForComparison(brand: string): string {
  return brand
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Returns true when two brand labels refer to the same fragrance house.
 */
export function isSameBrandName(left: string, right: string): boolean {
  const a = normalizeBrandForComparison(left);
  const b = normalizeBrandForComparison(right);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4) {
    return a.includes(b) || b.includes(a);
  }
  return false;
}

/**
 * Ensures consistent formatting (single whitespace and `(ref. BR)` suffix on
 * BRL price ranges).
 */
export function formatReferencePriceRange(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return 'R$ 135 a R$ 185 (ref. BR)';
  if (/\(ref\.\s*BR\)/i.test(collapsed)) {
    return collapsed.replace(/\(ref\.\s*BR\)/i, '(ref. BR)');
  }
  if (/R\$\s*\d/.test(collapsed)) {
    return `${collapsed} (ref. BR)`;
  }
  return collapsed;
}

/**
 * Single source of truth for a perfume's own reference price range in BRL.
 *
 * Legacy `Inspirado` entries often store the *referenced designer* perfume in
 * `buyingGuide.original` (with `original.brand !== perfume.brand`), embedding
 * the contratipo's own price inside `buyingGuide.original.note`. This helper
 * resolves the perfume's own price deterministically so the Comparator, Quiz,
 * Recommendations, and Detail view always agree.
 */
export function resolvePerfumeOwnPriceRange(perfume: Perfume): string {
  const original = perfume.buyingGuide.original;
  const originalPointsToExternalRef =
    perfume.category === 'Inspirado' && !isSameBrandName(original.brand, perfume.brand);

  if (!originalPointsToExternalRef) {
    return formatReferencePriceRange(original.priceRange);
  }

  const notePriceMatch = original.note.match(
    /R\$\s*\d+(?:\.\d{3})*(?:\s*a\s*R\$\s*\d+(?:\.\d{3})*)?/i,
  );
  if (notePriceMatch) {
    return formatReferencePriceRange(notePriceMatch[0]);
  }

  return perfume.origin === 'Nacional'
    ? 'R$ 135 a R$ 185 (ref. BR)'
    : 'R$ 190 a R$ 280 (ref. BR)';
}

export type PriceTierSymbol = '$' | '$$' | '$$$' | '$$$$' | '$$$$$';

export interface PriceTierMeta {
  readonly symbol: PriceTierSymbol;
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly rangeLabel: string;
  readonly filterLabel: string;
}

export const PRICE_TIER_DEFINITIONS: Record<PriceTierSymbol, PriceTierMeta> = {
  $: {
    symbol: '$',
    level: 1,
    rangeLabel: 'Até R$ 100',
    filterLabel: '$ (Até R$ 100)',
  },
  $$: {
    symbol: '$$',
    level: 2,
    rangeLabel: 'R$ 101 a R$ 300',
    filterLabel: '$$ (R$ 101 a R$ 300)',
  },
  $$$: {
    symbol: '$$$',
    level: 3,
    rangeLabel: 'R$ 301 a R$ 800',
    filterLabel: '$$$ (R$ 301 a R$ 800)',
  },
  $$$$: {
    symbol: '$$$$',
    level: 4,
    rangeLabel: 'R$ 801 a R$ 1.200',
    filterLabel: '$$$$ (R$ 801 a R$ 1.200)',
  },
  $$$$$: {
    symbol: '$$$$$',
    level: 5,
    rangeLabel: 'Acima de R$ 1.200',
    filterLabel: '$$$$$ (Acima de R$ 1.200)',
  },
};

export type PriceRangeFilter = 'todos' | PriceTierSymbol;

export const PRICE_RANGE_FILTER_OPTIONS: readonly PriceTierSymbol[] = [
  '$',
  '$$',
  '$$$',
  '$$$$',
  '$$$$$',
];

export function formatPriceRangeFilterLabel(value: string): string {
  if (value in PRICE_TIER_DEFINITIONS) {
    return PRICE_TIER_DEFINITIONS[value as PriceTierSymbol].filterLabel;
  }
  return value;
}

export function resolvePriceTierFromAmount(referenceAmount: number): PriceTierMeta {
  if (referenceAmount <= 100) return PRICE_TIER_DEFINITIONS.$;
  if (referenceAmount <= 300) return PRICE_TIER_DEFINITIONS.$$;
  if (referenceAmount <= 800) return PRICE_TIER_DEFINITIONS.$$$;
  if (referenceAmount <= 1200) return PRICE_TIER_DEFINITIONS.$$$$;
  return PRICE_TIER_DEFINITIONS.$$$$$;
}

export interface ParsedPerfumePrice {
  readonly min: number;
  readonly max: number;
  readonly midpoint: number;
  readonly hasNumericPrice: boolean;
  readonly formatted: string;
  readonly shortLabel: string;
  readonly tier: PriceTierMeta;
}

const PARSED_PRICE_CACHE = new WeakMap<Perfume, ParsedPerfumePrice>();
const BRL_AMOUNT_RE = /R\$\s*([\d.]+)/g;

export function parsePriceRangeText(raw: string): ParsedPerfumePrice {
  const formatted = formatReferencePriceRange(raw);
  const amounts: number[] = [];
  BRL_AMOUNT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = BRL_AMOUNT_RE.exec(formatted)) !== null) {
    const parsed = Number.parseInt(match[1].replace(/\./g, ''), 10);
    if (Number.isFinite(parsed)) {
      amounts.push(parsed);
    }
  }

  const hasNumericPrice = amounts.length > 0;
  const min = amounts[0] ?? 0;
  const max = amounts[1] ?? min;
  const midpoint = hasNumericPrice ? Math.round((min + max) / 2) : 0;
  const shortLabel = formatted.replace(/\s*\(ref\.\s*BR\)\s*$/i, '').trim();
  const tier = resolvePriceTierFromAmount(midpoint);

  return { min, max, midpoint, hasNumericPrice, formatted, shortLabel, tier };
}

export function parsePerfumePriceBounds(perfume: Perfume): ParsedPerfumePrice {
  const cached = PARSED_PRICE_CACHE.get(perfume);
  if (cached) {
    return cached;
  }

  const formatted = resolvePerfumeOwnPriceRange(perfume);
  const result = parsePriceRangeText(formatted);
  PARSED_PRICE_CACHE.set(perfume, result);
  return result;
}

export function matchesPriceRangeFilter(perfume: Perfume, filter: PriceRangeFilter): boolean {
  if (filter === 'todos') {
    return true;
  }

  const parsed = parsePerfumePriceBounds(perfume);
  if (!parsed.hasNumericPrice) {
    return false;
  }

  return parsed.tier.symbol === filter;
}

const CONCENTRATION_SUFFIX_RE =
  /\b(eau de parfum|eau de toilette|eau de cologne|deo parfum|deo colonia|desodorante colonia|extrait de parfum|body splash|extrait|parfum|cologne|edp|edt)\b/g;

function normalizeLookupName(brand: string, name: string): string {
  let clean = normalizeBrandForComparison(name);
  const normBrand = normalizeBrandForComparison(brand);
  if (normBrand) {
    while (clean.startsWith(`${normBrand} `) && clean.length > normBrand.length + 1) {
      clean = clean.slice(normBrand.length).trim();
    }
  }
  return clean.replace(/\b\d+\s*ml\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripConcentrationForLookup(normalizedName: string): string {
  return normalizedName.replace(CONCENTRATION_SUFFIX_RE, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Resolves a catalog perfume reference by explicit ID or fallback brand + name
 * matching, preferring exact name matches over containment matches.
 */
export function findCatalogPerfumeByNameAndBrand(
  perfumes: readonly Perfume[],
  byId: ReadonlyMap<string, Perfume>,
  options: {
    readonly linkedId?: string;
    readonly name?: string;
    readonly brand?: string;
    readonly excludeId?: string;
    readonly excludeInspirado?: boolean;
  },
): Perfume | undefined {
  const { linkedId, name, brand, excludeId, excludeInspirado } = options;

  if (linkedId) {
    const direct = byId.get(linkedId);
    if (
      direct &&
      direct.id !== excludeId &&
      (!excludeInspirado || direct.category !== 'Inspirado')
    ) {
      return direct;
    }
  }

  if (!name) return undefined;

  const targetBrand = brand ?? '';
  const cleanTarget = normalizeLookupName(targetBrand, name);
  if (!cleanTarget) return undefined;
  const noConcTarget = stripConcentrationForLookup(cleanTarget);

  const candidates = perfumes.filter((item) => {
    if (item.id === excludeId) return false;
    if (excludeInspirado && item.category === 'Inspirado') return false;
    return !targetBrand || isSameBrandName(item.brand, targetBrand);
  });

  const exactMatch = candidates.find(
    (item) => normalizeLookupName(item.brand, item.name) === cleanTarget,
  );
  if (exactMatch) return exactMatch;

  if (noConcTarget.length >= 2) {
    const noConcMatch = candidates.find(
      (item) => stripConcentrationForLookup(normalizeLookupName(item.brand, item.name)) === noConcTarget,
    );
    if (noConcMatch) return noConcMatch;
  }

  if (noConcTarget.length < 3) return undefined;

  const containmentMatches = candidates
    .map((item) => {
      const candClean = normalizeLookupName(item.brand, item.name);
      return { item, candClean };
    })
    .filter(
      ({ candClean }) =>
        candClean.length >= 3 &&
        (candClean.includes(noConcTarget) || noConcTarget.includes(candClean)),
    )
    .sort(
      (left, right) =>
        Math.abs(left.candClean.length - noConcTarget.length) -
        Math.abs(right.candClean.length - noConcTarget.length),
    );

  return containmentMatches[0]?.item;
}

/**
 * Resolves the external original catalog entry referenced by an `Inspirado`
 * perfume, if present in the catalog.
 */
export function findLinkedOriginalPerfume(
  source: Perfume,
  perfumes: readonly Perfume[],
  byId: ReadonlyMap<string, Perfume>,
): Perfume | undefined {
  if (source.category !== 'Inspirado') return undefined;
  if (isSameBrandName(source.buyingGuide.original.brand, source.brand)) return undefined;

  return findCatalogPerfumeByNameAndBrand(perfumes, byId, {
    linkedId: source.buyingGuide.original.linkedPerfumeId,
    name: source.buyingGuide.original.name,
    brand: source.buyingGuide.original.brand,
    excludeId: source.id,
    excludeInspirado: true,
  });
}
