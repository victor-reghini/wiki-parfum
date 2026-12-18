import type { CatalogSortOption } from '../../application/useCases/RankPerfumesUseCase';
import type {
  ConcentrationType,
  PerfumeCategory,
  PerfumeOrigin,
} from '../entities/Perfume';
import type { AccordFilter } from '../services/CompatibilityScorer';
import type { AudienceFilter } from '../services/audienceFilterUtils';
import type { PriceRangeFilter } from '../services/perfumePriceUtils';

export interface CatalogFilterSnapshot {
  readonly searchQuery: string;
  readonly categoryFilter: 'todos' | PerfumeCategory;
  readonly originFilter: 'todas' | PerfumeOrigin;
  readonly audienceFilter: AudienceFilter;
  readonly brandFilter: 'todas' | string;
  readonly lineFilter: 'todas' | string;
  readonly concentrationFilter: 'todas' | ConcentrationType;
  readonly occasionFilter: 'todas' | string;
  readonly priceRangeFilter: PriceRangeFilter;
  readonly recommendationFilter: boolean;
  readonly sortBy: CatalogSortOption;
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters: readonly string[];
  readonly basedOnPerfumeLabel: string | null;
}

export const DEFAULT_CATALOG_FILTER_SNAPSHOT: CatalogFilterSnapshot = {
  searchQuery: '',
  categoryFilter: 'todos',
  originFilter: 'todas',
  audienceFilter: 'todos',
  brandFilter: 'todas',
  lineFilter: 'todas',
  concentrationFilter: 'todas',
  occasionFilter: 'todas',
  priceRangeFilter: 'todos',
  recommendationFilter: false,
  sortBy: 'nome-asc',
  accordFilters: [],
  noteFilters: [],
  basedOnPerfumeLabel: null,
};

export function hasNonDefaultCatalogSort(
  snapshot: Pick<CatalogFilterSnapshot, 'sortBy' | 'accordFilters' | 'recommendationFilter'>,
): boolean {
  return (
    snapshot.sortBy !== 'nome-asc' &&
    !(snapshot.sortBy === 'afinidade' && snapshot.accordFilters.length === 0) &&
    !(snapshot.sortBy === 'recomendacao' && !snapshot.recommendationFilter)
  );
}

export function hasActiveCatalogFilters(snapshot: CatalogFilterSnapshot): boolean {
  return (
    snapshot.accordFilters.length > 0 ||
    snapshot.noteFilters.length > 0 ||
    snapshot.searchQuery.trim().length > 0 ||
    snapshot.categoryFilter !== 'todos' ||
    snapshot.originFilter !== 'todas' ||
    snapshot.audienceFilter !== 'todos' ||
    snapshot.brandFilter !== 'todas' ||
    snapshot.lineFilter !== 'todas' ||
    snapshot.concentrationFilter !== 'todas' ||
    snapshot.occasionFilter !== 'todas' ||
    snapshot.priceRangeFilter !== 'todos' ||
    snapshot.recommendationFilter ||
    hasNonDefaultCatalogSort(snapshot)
  );
}

export interface ICatalogFilterStorage {
  load(): CatalogFilterSnapshot | null;
  save(snapshot: CatalogFilterSnapshot): void;
  clear(): void;
}
