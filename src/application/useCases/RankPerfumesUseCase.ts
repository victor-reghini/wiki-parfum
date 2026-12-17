import type {
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../domain/entities/Perfume';
import type {
  AccordFilter,
  CompatibilityResult,
  ICompatibilityScorer,
} from '../../domain/services/CompatibilityScorer';
import { perfumeHasAllNotes } from '../../domain/services/noteFilterUtils';
import {
  matchesPriceRangeFilter,
  parsePerfumePriceBounds,
  type PriceRangeFilter,
} from '../../domain/services/perfumePriceUtils';

export type CatalogSortOption =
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
  readonly brand: 'todas' | string;
  readonly line: 'todas' | string;
  readonly concentrationType: 'todas' | ConcentrationType;
  readonly occasion: 'todas' | string;
  readonly priceRange?: PriceRangeFilter;
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters?: readonly string[];
  readonly sortBy?: CatalogSortOption;
}

export interface RankedPerfume {
  readonly perfume: Perfume;
  readonly compatibility: CompatibilityResult;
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
    const hasAccordFilters = criteria.accordFilters.length > 0;
    const results: RankedPerfume[] = [];

    for (let i = 0; i < perfumes.length; i += 1) {
      const perfume = perfumes[i];
      if (!matchesCriteria(perfume, criteria, normalizedQuery)) {
        continue;
      }
      results.push({
        perfume,
        compatibility: this.scorer.score(perfume, criteria.accordFilters),
      });
    }

    const effectiveSort: CatalogSortOption = criteria.sortBy
      ? criteria.sortBy === 'afinidade' && !hasAccordFilters
        ? 'nome-asc'
        : criteria.sortBy
      : hasAccordFilters
        ? 'afinidade'
        : 'nome-asc';

    if (effectiveSort === 'nome-asc' && isAlreadySortedByName(results)) {
      return results;
    }

    return results.sort((a, b) => compareRankedPerfumes(a, b, effectiveSort));
  }
}

function compareRankedPerfumes(
  a: RankedPerfume,
  b: RankedPerfume,
  sortBy: CatalogSortOption,
): number {
  switch (sortBy) {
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

  if (criteria.occasion !== 'todas' && !perfume.occasions.includes(criteria.occasion)) {
    return false;
  }

  if (
    criteria.priceRange &&
    criteria.priceRange !== 'todos' &&
    !matchesPriceRangeFilter(perfume, criteria.priceRange)
  ) {
    return false;
  }

  if (
    criteria.noteFilters &&
    criteria.noteFilters.length > 0 &&
    !perfumeHasAllNotes(perfume, criteria.noteFilters)
  ) {
    return false;
  }

  if (!normalizedQuery) {
    return true;
  }

  return getNormalizedSearchHaystack(perfume).includes(normalizedQuery);
}
