import type {
  ConcentrationType,
  PerfumeCategory,
  PerfumeOrigin,
} from '../entities/Perfume';
import type { AccordFilter } from '../services/CompatibilityScorer';

export interface CatalogFilterSnapshot {
  readonly searchQuery: string;
  readonly categoryFilter: 'todos' | PerfumeCategory;
  readonly originFilter: 'todas' | PerfumeOrigin;
  readonly brandFilter: 'todas' | string;
  readonly lineFilter: 'todas' | string;
  readonly concentrationFilter: 'todas' | ConcentrationType;
  readonly occasionFilter: 'todas' | string;
  readonly accordFilters: readonly AccordFilter[];
  readonly noteFilters: readonly string[];
  readonly basedOnPerfumeLabel: string | null;
}

export const DEFAULT_CATALOG_FILTER_SNAPSHOT: CatalogFilterSnapshot = {
  searchQuery: '',
  categoryFilter: 'todos',
  originFilter: 'todas',
  brandFilter: 'todas',
  lineFilter: 'todas',
  concentrationFilter: 'todas',
  occasionFilter: 'todas',
  accordFilters: [],
  noteFilters: [],
  basedOnPerfumeLabel: null,
};

export function hasActiveCatalogFilters(snapshot: CatalogFilterSnapshot): boolean {
  return (
    snapshot.accordFilters.length > 0 ||
    snapshot.noteFilters.length > 0 ||
    snapshot.searchQuery.trim().length > 0 ||
    snapshot.categoryFilter !== 'todos' ||
    snapshot.originFilter !== 'todas' ||
    snapshot.brandFilter !== 'todas' ||
    snapshot.lineFilter !== 'todas' ||
    snapshot.concentrationFilter !== 'todas' ||
    snapshot.occasionFilter !== 'todas'
  );
}

export interface ICatalogFilterStorage {
  load(): CatalogFilterSnapshot | null;
  save(snapshot: CatalogFilterSnapshot): void;
  clear(): void;
}
