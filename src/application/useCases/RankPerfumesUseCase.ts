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
}

const PT_BR_COLLATOR = new Intl.Collator('pt-BR');
const SEARCH_TEXT_CACHE = new WeakMap<Perfume, string>();

function normalizeText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function getNormalizedSearchHaystack(perfume: Perfume): string {
  const cached = SEARCH_TEXT_CACHE.get(perfume);
  if (cached !== undefined) {
    return cached;
  }

  const parts: string[] = [
    perfume.name,
    perfume.brand,
    perfume.country,
    perfume.origin,
    perfume.perfumer,
    perfume.olfactoryFamily,
    perfume.concentration,
    perfume.concentrationShort,
    perfume.concentrationType,
  ];
  if (perfume.line) {
    parts.push(perfume.line);
  }
  for (let i = 0; i < perfume.accords.length; i += 1) {
    parts.push(perfume.accords[i].name);
  }
  for (let i = 0; i < perfume.pyramid.topo.length; i += 1) {
    parts.push(perfume.pyramid.topo[i]);
  }
  for (let i = 0; i < perfume.pyramid.coracao.length; i += 1) {
    parts.push(perfume.pyramid.coracao[i]);
  }
  for (let i = 0; i < perfume.pyramid.fundo.length; i += 1) {
    parts.push(perfume.pyramid.fundo[i]);
  }

  const haystack = normalizeText(parts.join('\n'));
  SEARCH_TEXT_CACHE.set(perfume, haystack);
  return haystack;
}

export class RankPerfumesUseCase {
  constructor(private readonly scorer: ICompatibilityScorer) {}

  execute(perfumes: readonly Perfume[], criteria: CatalogFilterCriteria): readonly RankedPerfume[] {
    const normalizedQuery = criteria.searchQuery ? normalizeText(criteria.searchQuery) : '';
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
      if (!matchesCriteria(perfume, criteria, normalizedQuery)) {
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

      results.push(
        hasNoteFilters
          ? {
              perfume,
              compatibility,
              matchedNotesCount,
              totalNoteFilters: normalizedNoteFilters.length,
            }
          : { perfume, compatibility },
      );
    }

    let finalResults = results;
    if (useRecommendationFilter && tasteProfile) {
      const minScore = tasteProfile.positiveCount > 0 ? 52 : 60;
      const qualified = results.filter((item) => item.compatibility.score >= minScore);
      if (qualified.length > 0) {
        finalResults = qualified;
      }
    }

    if (!hasNoteFilters && effectiveSort === 'nome-asc' && isAlreadySortedByName(finalResults)) {
      return finalResults;
    }

    return finalResults.sort((a, b) =>
      compareRankedPerfumes(a, b, effectiveSort, hasNoteFilters, criteria.userRatings),
    );
  }
}

function compareRankedPerfumes(
  a: RankedPerfume,
  b: RankedPerfume,
  sortBy: CatalogSortOption,
  hasNoteFilters: boolean,
  userRatings?: PerfumeRatingsMap,
): number {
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

function matchesCriteria(
  perfume: Perfume,
  criteria: CatalogFilterCriteria,
  normalizedQuery: string,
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

  if (!normalizedQuery) {
    return true;
  }

  return getNormalizedSearchHaystack(perfume).includes(normalizedQuery);
}
