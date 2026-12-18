import type {
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../domain/entities/Perfume';
import type { PerfumeRatingsMap } from '../../domain/entities/Rating';
import type {
  AccordFilter,
  CompatibilityResult,
  ICompatibilityScorer,
} from '../../domain/services/CompatibilityScorer';
import {
  matchesAudienceFilter,
  type AudienceFilter,
} from '../../domain/services/audienceFilterUtils';
import {
  countMatchingPerfumeNotes,
  normalizeSelectedNoteFilters,
} from '../../domain/services/noteFilterUtils';
import {
  matchesPriceRangeFilter,
  parsePerfumePriceBounds,
  type PriceRangeFilter,
} from '../../domain/services/perfumePriceUtils';
import {
  scorePerfumeByTasteProfile,
  type RatingTasteProfile,
} from '../../domain/services/RatingRecommendationScorer';

export type CatalogSortOption =
  | 'recomendacao'
  | 'afinidade'
  | 'nome-asc'
  | 'nome-desc'
  | 'marca-asc'
  | 'marca-desc'
  | 'preco-asc'
  | 'preco-desc';

export interface CatalogFilterCriteria {
  readonly searchQuery: string;
  readonly category: 'todos' | PerfumeCategory;
  readonly origin: 'todas' | PerfumeOrigin;
  readonly audience?: AudienceFilter;
  readonly brand: 'todas' | string;
  readonly line: 'todas' | string;
  readonly concentrationType: 'todas' | ConcentrationType;
  readonly occasion: 'todas' | string;
  readonly priceRange?: PriceRangeFilter;
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters?: readonly string[];
  readonly recommendationFilter?: boolean;
  readonly userRatings?: PerfumeRatingsMap;
  readonly tasteProfile?: RatingTasteProfile | null;
  readonly sortBy?: CatalogSortOption;
}

export interface RankedPerfume {
  readonly perfume: Perfume;
  readonly compatibility: CompatibilityResult;
  readonly matchedNotesCount?: number;
  readonly totalNoteFilters?: number;
  readonly searchRank?: number;
}

interface NormalizedPerfumeSearchIndex {
  readonly name: string;
  readonly brand: string;
  readonly line: string;
  readonly brandAndName: string;
  readonly notesAndAccords: readonly string[];
  readonly notesAndAccordsText: string;
  readonly otherFieldsText: string;
  readonly fullHaystack: string;
}

const PT_BR_COLLATOR = new Intl.Collator('pt-BR');
const SEARCH_INDEX_CACHE = new WeakMap<Perfume, NormalizedPerfumeSearchIndex>();

function normalizeText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function getNormalizedSearchIndex(perfume: Perfume): NormalizedPerfumeSearchIndex {
  const cached = SEARCH_INDEX_CACHE.get(perfume);
  if (cached !== undefined) {
    return cached;
  }

  const name = normalizeText(perfume.name);
  const brand = normalizeText(perfume.brand);
  const line = perfume.line ? normalizeText(perfume.line) : '';
  const brandAndName = `${brand} ${name}`.trim();

  const notesAndAccords: string[] = [];
  for (let i = 0; i < perfume.pyramid.topo.length; i += 1) {
    const n = normalizeText(perfume.pyramid.topo[i]);
    if (n) notesAndAccords.push(n);
  }
  for (let i = 0; i < perfume.pyramid.coracao.length; i += 1) {
    const n = normalizeText(perfume.pyramid.coracao[i]);
    if (n) notesAndAccords.push(n);
  }
  for (let i = 0; i < perfume.pyramid.fundo.length; i += 1) {
    const n = normalizeText(perfume.pyramid.fundo[i]);
    if (n) notesAndAccords.push(n);
  }
  for (let i = 0; i < perfume.accords.length; i += 1) {
    const a = normalizeText(perfume.accords[i].name);
    if (a) notesAndAccords.push(a);
  }
  const notesAndAccordsText = notesAndAccords.join('\n');

  const otherParts: string[] = [
    perfume.olfactoryFamily,
    perfume.perfumer,
    perfume.country,
    perfume.origin,
    perfume.audience,
    perfume.category,
    perfume.concentration,
    perfume.concentrationShort,
    perfume.concentrationType,
    ...perfume.occasions,
  ];
  const otherFieldsText = normalizeText(otherParts.join('\n'));
  const fullHaystack = `${name}\n${brand}\n${line}\n${notesAndAccordsText}\n${otherFieldsText}`;

  const index: NormalizedPerfumeSearchIndex = {
    name,
    brand,
    line,
    brandAndName,
    notesAndAccords,
    notesAndAccordsText,
    otherFieldsText,
    fullHaystack,
  };
  SEARCH_INDEX_CACHE.set(perfume, index);
  return index;
}

/**
 * Evaluates a perfume against a normalized search query in strict priority order:
 * 1. Nome do perfume (exact > startsWith > includes > brand+name)
 * 2. Marca (exact > startsWith > includes)
 * 3. Coleção / Linha (exact > startsWith > includes)
 * 4. Notas e Acordes (exact > includes)
 * 5. Demais campos (família, perfumista, país, origem, público, concentração, ocasiões, multi-token)
 *
 * Returns `null` when the perfume does not match the query.
 */
export function getSearchMatchRank(
  perfume: Perfume,
  normalizedQuery: string,
  queryTokens: readonly string[],
): number | null {
  if (!normalizedQuery) return 0;

  const idx = getNormalizedSearchIndex(perfume);

  // 1. Nome do perfume
  if (idx.name === normalizedQuery) return 10;
  if (idx.name.startsWith(normalizedQuery)) return 11;
  if (idx.name.includes(normalizedQuery)) return 12;
  if (queryTokens.length > 1 && idx.brandAndName.includes(normalizedQuery)) return 13;

  // 2. Marca
  if (idx.brand === normalizedQuery) return 20;
  if (idx.brand.startsWith(normalizedQuery)) return 21;
  if (idx.brand.includes(normalizedQuery)) return 22;

  // 3. Coleção / Linha
  if (idx.line) {
    if (idx.line === normalizedQuery) return 30;
    if (idx.line.startsWith(normalizedQuery)) return 31;
    if (idx.line.includes(normalizedQuery)) return 32;
  }

  // 4. Notas e Acordes
  if (idx.notesAndAccordsText.includes(normalizedQuery)) {
    for (let i = 0; i < idx.notesAndAccords.length; i += 1) {
      if (idx.notesAndAccords[i] === normalizedQuery) {
        return 40;
      }
    }
    return 41;
  }

  // 5. Demais campos
  if (idx.otherFieldsText.includes(normalizedQuery)) return 50;

  // Multi-word query fallback (e.g. "dior baunilha" or "boticario malbec")
  if (queryTokens.length > 1) {
    let allTokensMatch = true;
    for (let i = 0; i < queryTokens.length; i += 1) {
      if (!idx.fullHaystack.includes(queryTokens[i])) {
        allTokensMatch = false;
        break;
      }
    }
    if (allTokensMatch) {
      let nameHits = 0;
      let brandHits = 0;
      let lineHits = 0;
      for (let i = 0; i < queryTokens.length; i += 1) {
        const token = queryTokens[i];
        if (idx.name.includes(token)) nameHits += 1;
        if (idx.brand.includes(token)) brandHits += 1;
        if (idx.line && idx.line.includes(token)) lineHits += 1;
      }
      if (nameHits === queryTokens.length) return 12;
      if (nameHits > 0 && brandHits > 0) return 14;
      if (nameHits > 0) return 15;
      if (brandHits > 0) return 23;
      if (lineHits > 0) return 33;
      return 51;
    }
  }

  return null;
}

export class RankPerfumesUseCase {
  constructor(private readonly scorer: ICompatibilityScorer) {}

  execute(perfumes: readonly Perfume[], criteria: CatalogFilterCriteria): readonly RankedPerfume[] {
    const normalizedQuery = criteria.searchQuery
      ? normalizeText(criteria.searchQuery).replace(/\s+/g, ' ')
      : '';
    const queryTokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
    const hasSearchQuery = normalizedQuery.length > 0;
    const normalizedNoteFilters = normalizeSelectedNoteFilters(criteria.noteFilters ?? []);
    const hasNoteFilters = normalizedNoteFilters.length > 0;
    const hasAccordFilters = criteria.accordFilters.length > 0;
    const tasteProfile = criteria.tasteProfile ?? null;
    const hasTasteProfile = Boolean(tasteProfile);
    const useRecommendationFilter = Boolean(criteria.recommendationFilter && hasTasteProfile);

    let effectiveSort: CatalogSortOption;
    if (criteria.sortBy) {
      if (criteria.sortBy === 'recomendacao' && !hasTasteProfile) {
        effectiveSort = hasAccordFilters ? 'afinidade' : 'nome-asc';
      } else if (criteria.sortBy === 'afinidade' && !hasAccordFilters) {
        effectiveSort = useRecommendationFilter ? 'recomendacao' : 'nome-asc';
      } else {
        effectiveSort = criteria.sortBy;
      }
    } else if (useRecommendationFilter) {
      effectiveSort = 'recomendacao';
    } else if (hasAccordFilters) {
      effectiveSort = 'afinidade';
    } else {
      effectiveSort = 'nome-asc';
    }

    const useRatingScoring =
      hasTasteProfile && (useRecommendationFilter || effectiveSort === 'recomendacao');
    const results: RankedPerfume[] = [];

    for (let i = 0; i < perfumes.length; i += 1) {
      const perfume = perfumes[i];
      if (useRecommendationFilter && criteria.userRatings?.[perfume.id] === 'dislike') {
        continue;
      }
      if (!matchesNonSearchCriteria(perfume, criteria)) {
        continue;
      }

      const searchRank = hasSearchQuery
        ? getSearchMatchRank(perfume, normalizedQuery, queryTokens)
        : 0;
      if (searchRank === null) {
        continue;
      }

      const matchedNotesCount = hasNoteFilters
        ? countMatchingPerfumeNotes(perfume, normalizedNoteFilters)
        : 0;
      if (hasNoteFilters && matchedNotesCount === 0) {
        continue;
      }

      let compatibility: CompatibilityResult;
      if (useRatingScoring && tasteProfile) {
        const ratingCompat = scorePerfumeByTasteProfile(perfume, tasteProfile);
        if (hasAccordFilters) {
          const accordCompat = this.scorer.score(perfume, criteria.accordFilters);
          const blendedScore = Math.round(0.5 * accordCompat.score + 0.5 * ratingCompat.score);
          compatibility = {
            score: blendedScore,
            matchedCount: accordCompat.matchedCount,
            totalFilters: accordCompat.totalFilters,
            label:
              blendedScore >= 80
                ? 'Altamente recomendado'
                : blendedScore >= 62
                  ? 'Boa afinidade'
                  : 'Menor afinidade',
            tier: blendedScore >= 80 ? 'high' : blendedScore >= 62 ? 'medium' : 'low',
          };
        } else {
          compatibility = ratingCompat;
        }
      } else {
        compatibility = this.scorer.score(perfume, criteria.accordFilters);
      }

      results.push({
        perfume,
        compatibility,
        ...(hasNoteFilters
          ? {
              matchedNotesCount,
              totalNoteFilters: normalizedNoteFilters.length,
            }
          : {}),
        ...(hasSearchQuery ? { searchRank } : {}),
      });
    }

    let finalResults = results;
    if (useRecommendationFilter && tasteProfile) {
      const minScore = tasteProfile.positiveCount > 0 ? 52 : 60;
      const qualified = results.filter((item) => item.compatibility.score >= minScore);
      if (qualified.length > 0) {
        finalResults = qualified;
      }
    }

    if (
      !hasSearchQuery &&
      !hasNoteFilters &&
      effectiveSort === 'nome-asc' &&
      isAlreadySortedByName(finalResults)
    ) {
      return finalResults;
    }

    return finalResults.sort((a, b) =>
      compareRankedPerfumes(
        a,
        b,
        effectiveSort,
        hasSearchQuery,
        hasNoteFilters,
        criteria.userRatings,
      ),
    );
  }
}

function compareRankedPerfumes(
  a: RankedPerfume,
  b: RankedPerfume,
  sortBy: CatalogSortOption,
  hasSearchQuery: boolean,
  hasNoteFilters: boolean,
  userRatings?: PerfumeRatingsMap,
): number {
  if (hasSearchQuery && sortBy === 'nome-asc') {
    const aRank = a.searchRank ?? 99;
    const bRank = b.searchRank ?? 99;
    if (aRank !== bRank) {
      return aRank - bRank;
    }
  }

  if (
    hasNoteFilters &&
    (sortBy === 'nome-asc' || sortBy === 'afinidade')
  ) {
    const aNotes = a.matchedNotesCount ?? 0;
    const bNotes = b.matchedNotesCount ?? 0;
    if (bNotes !== aNotes) {
      return bNotes - aNotes;
    }
  }

  switch (sortBy) {
    case 'recomendacao': {
      if (b.compatibility.score !== a.compatibility.score) {
        return b.compatibility.score - a.compatibility.score;
      }
      const aRated = Boolean(userRatings?.[a.perfume.id]);
      const bRated = Boolean(userRatings?.[b.perfume.id]);
      if (aRated !== bRated) {
        return aRated ? 1 : -1;
      }
      return PT_BR_COLLATOR.compare(a.perfume.name, b.perfume.name);
    }
    case 'afinidade': {
      if (b.compatibility.score !== a.compatibility.score) {
        return b.compatibility.score - a.compatibility.score;
      }
      return PT_BR_COLLATOR.compare(a.perfume.name, b.perfume.name);
    }
    case 'nome-asc':
      return PT_BR_COLLATOR.compare(a.perfume.name, b.perfume.name);
    case 'nome-desc':
      return PT_BR_COLLATOR.compare(b.perfume.name, a.perfume.name);
    case 'marca-asc': {
      const brandCmp = PT_BR_COLLATOR.compare(a.perfume.brand, b.perfume.brand);
      return brandCmp !== 0 ? brandCmp : PT_BR_COLLATOR.compare(a.perfume.name, b.perfume.name);
    }
    case 'marca-desc': {
      const brandCmp = PT_BR_COLLATOR.compare(b.perfume.brand, a.perfume.brand);
      return brandCmp !== 0 ? brandCmp : PT_BR_COLLATOR.compare(a.perfume.name, b.perfume.name);
    }
    case 'preco-asc': {
      const priceA = parsePerfumePriceBounds(a.perfume);
      const priceB = parsePerfumePriceBounds(b.perfume);
      if (priceA.min !== priceB.min) {
        return priceA.min - priceB.min;
      }
      if (priceA.max !== priceB.max) {
        return priceA.max - priceB.max;
      }
      return PT_BR_COLLATOR.compare(a.perfume.name, b.perfume.name);
    }
    case 'preco-desc': {
      const priceA = parsePerfumePriceBounds(a.perfume);
      const priceB = parsePerfumePriceBounds(b.perfume);
      if (priceB.max !== priceA.max) {
        return priceB.max - priceA.max;
      }
      if (priceB.min !== priceA.min) {
        return priceB.min - priceA.min;
      }
      return PT_BR_COLLATOR.compare(a.perfume.name, b.perfume.name);
    }
  }
}

function isAlreadySortedByName(items: readonly RankedPerfume[]): boolean {
  for (let i = 1; i < items.length; i += 1) {
    if (PT_BR_COLLATOR.compare(items[i - 1].perfume.name, items[i].perfume.name) > 0) {
      return false;
    }
  }
  return true;
}

function matchesNonSearchCriteria(
  perfume: Perfume,
  criteria: CatalogFilterCriteria,
): boolean {
  if (criteria.category !== 'todos' && perfume.category !== criteria.category) {
    return false;
  }

  if (criteria.origin !== 'todas' && perfume.origin !== criteria.origin) {
    return false;
  }

  if (
    criteria.audience &&
    criteria.audience !== 'todos' &&
    !matchesAudienceFilter(perfume, criteria.audience)
  ) {
    return false;
  }

  if (criteria.brand !== 'todas' && perfume.brand !== criteria.brand) {
    return false;
  }

  if (criteria.line !== 'todas' && perfume.line !== criteria.line) {
    return false;
  }

  if (
    criteria.concentrationType !== 'todas' &&
    perfume.concentrationType !== criteria.concentrationType
  ) {
    return false;
  }

  if (criteria.occasion !== 'todas') {
    const normalizedOccasion = normalizeText(criteria.occasion);
    const matchesOccasion = perfume.occasions.some((occ) => {
      if (occ === criteria.occasion) return true;
      const normOcc = normalizeText(occ);
      if (normOcc === normalizedOccasion) return true;
      if (normalizedOccasion === 'eventos' && normOcc.startsWith('eventos')) return true;
      return false;
    });
    if (!matchesOccasion) {
      return false;
    }
  }

  if (
    criteria.priceRange &&
    criteria.priceRange !== 'todos' &&
    !matchesPriceRangeFilter(perfume, criteria.priceRange)
  ) {
    return false;
  }

  return true;
}
