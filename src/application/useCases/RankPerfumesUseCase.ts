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

export interface CatalogFilterCriteria {
  readonly searchQuery: string;
  readonly category: 'todos' | PerfumeCategory;
  readonly origin: 'todas' | PerfumeOrigin;
  readonly brand: 'todas' | string;
  readonly line: 'todas' | string;
  readonly concentrationType: 'todas' | ConcentrationType;
  readonly occasion: 'todas' | string;
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters?: readonly string[];
}

export interface RankedPerfume {
  readonly perfume: Perfume;
  readonly compatibility: CompatibilityResult;
}

export class RankPerfumesUseCase {
  constructor(private readonly scorer: ICompatibilityScorer) {}

  execute(perfumes: readonly Perfume[], criteria: CatalogFilterCriteria): readonly RankedPerfume[] {
    const normalizedQuery = normalizeText(criteria.searchQuery);

    return perfumes
      .filter((perfume) => matchesCriteria(perfume, criteria, normalizedQuery))
      .map((perfume) => ({
        perfume,
        compatibility: this.scorer.score(perfume, criteria.accordFilters),
      }))
      .sort((a, b) => {
        if (b.compatibility.score !== a.compatibility.score) {
          return b.compatibility.score - a.compatibility.score;
        }
        return a.perfume.name.localeCompare(b.perfume.name, 'pt-BR');
      });
  }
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
    criteria.noteFilters &&
    criteria.noteFilters.length > 0 &&
    !perfumeHasAllNotes(perfume, criteria.noteFilters)
  ) {
    return false;
  }

  if (!normalizedQuery) {
    return true;
  }

  const searchableValues = [
    perfume.name,
    perfume.brand,
    ...(perfume.line ? [perfume.line] : []),
    perfume.country,
    perfume.origin,
    perfume.perfumer,
    perfume.olfactoryFamily,
    perfume.concentration,
    perfume.concentrationShort,
    perfume.concentrationType,
    ...perfume.accords.map((accord) => accord.name),
    ...perfume.pyramid.topo,
    ...perfume.pyramid.coracao,
    ...perfume.pyramid.fundo,
  ];

  return searchableValues.some((value) => normalizeText(value).includes(normalizedQuery));
}

function normalizeText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}
