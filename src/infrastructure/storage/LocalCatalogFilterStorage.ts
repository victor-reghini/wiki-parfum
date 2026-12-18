import type { CatalogSortOption } from '../../application/useCases/RankPerfumesUseCase';
import type {
  AccordName,
  ConcentrationType,
  PerfumeCategory,
  PerfumeOrigin,
} from '../../domain/entities/Perfume';
import {
  DEFAULT_CATALOG_FILTER_SNAPSHOT,
  hasActiveCatalogFilters,
  type CatalogFilterSnapshot,
  type ICatalogFilterStorage,
} from '../../domain/repositories/CatalogFilterStorage';
import type { AccordFilter } from '../../domain/services/CompatibilityScorer';
import {
  AUDIENCE_FILTER_OPTIONS,
  type AudienceFilter,
} from '../../domain/services/audienceFilterUtils';
import { normalizeNoteText } from '../../domain/services/noteFilterUtils';
import {
  PRICE_RANGE_FILTER_OPTIONS,
  type PriceRangeFilter,
} from '../../domain/services/perfumePriceUtils';
import { ALL_ACCORD_NAMES, CONCENTRATION_TYPE_OPTIONS } from '../data/accordPalette';

export const CATALOG_FILTER_STORAGE_KEY = 'wiki-parfum:catalog-filters-v1';

const VALID_CATEGORIES = new Set<PerfumeCategory>(['Original', 'Similar', 'Inspirado']);
const VALID_ORIGINS = new Set<PerfumeOrigin>(['Nacional', 'Internacional']);
const VALID_AUDIENCES = new Set<AudienceFilter>(['todos', ...AUDIENCE_FILTER_OPTIONS]);
const VALID_CONCENTRATIONS = new Set<ConcentrationType>(CONCENTRATION_TYPE_OPTIONS);
const VALID_ACCORDS = new Set<AccordName>(ALL_ACCORD_NAMES);
const VALID_PRICE_RANGES = new Set<PriceRangeFilter>(['todos', ...PRICE_RANGE_FILTER_OPTIONS]);
const LEGACY_PRICE_RANGE_MAP: Readonly<Record<string, PriceRangeFilter>> = {
  'Até R$ 150': '$',
  'R$ 151 a R$ 300': '$$',
  'R$ 301 a R$ 500': '$$$',
  'R$ 501 a R$ 1.000': '$$$$',
  'Acima de R$ 1.000': '$$$$$',
};
const VALID_SORT_OPTIONS = new Set<CatalogSortOption>([
  'recomendacao',
  'afinidade',
  'nome-asc',
  'nome-desc',
  'marca-asc',
  'marca-desc',
  'preco-asc',
  'preco-desc',
]);

function clampAccordIntensity(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.min(100, Math.max(10, Math.round(value)));
}

function sanitizeSelectValue(value: unknown): string {
  if (typeof value !== 'string') return 'todas';
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : 'todas';
}

function sanitizeAccordFilters(rawAccords: unknown): readonly AccordFilter[] {
  if (!Array.isArray(rawAccords)) return [];

  const seen = new Set<AccordName>();
  const sanitized: AccordFilter[] = [];

  for (const item of rawAccords) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const name = record.name;
    if (typeof name !== 'string' || !VALID_ACCORDS.has(name as AccordName)) continue;

    const typedName = name as AccordName;
    if (seen.has(typedName)) continue;

    const intensity = clampAccordIntensity(record.intensity);
    if (intensity === null) continue;

    seen.add(typedName);
    sanitized.push({ name: typedName, intensity });
  }

  return sanitized;
}

function sanitizeNoteFilters(rawNotes: unknown): readonly string[] {
  if (!Array.isArray(rawNotes)) return [];

  const seen = new Set<string>();
  const sanitized: string[] = [];

  for (const item of rawNotes) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;

    const normalized = normalizeNoteText(trimmed);
    if (!normalized || seen.has(normalized)) continue;

    seen.add(normalized);
    sanitized.push(trimmed);
  }

  return sanitized;
}

export class LocalCatalogFilterStorage implements ICatalogFilterStorage {
  load(): CatalogFilterSnapshot | null {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return null;
      }

      const rawText = window.localStorage.getItem(CATALOG_FILTER_STORAGE_KEY);
      if (!rawText) return null;

      const parsed: unknown = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }

      const record = parsed as Record<string, unknown>;
      const brandFilter = sanitizeSelectValue(record.brandFilter);
      const lineFilter =
        brandFilter === 'todas' ? 'todas' : sanitizeSelectValue(record.lineFilter);

      const categoryFilter: 'todos' | PerfumeCategory =
        typeof record.categoryFilter === 'string' &&
        VALID_CATEGORIES.has(record.categoryFilter as PerfumeCategory)
          ? (record.categoryFilter as PerfumeCategory)
          : DEFAULT_CATALOG_FILTER_SNAPSHOT.categoryFilter;

      const originFilter: 'todas' | PerfumeOrigin =
        typeof record.originFilter === 'string' &&
        VALID_ORIGINS.has(record.originFilter as PerfumeOrigin)
          ? (record.originFilter as PerfumeOrigin)
          : DEFAULT_CATALOG_FILTER_SNAPSHOT.originFilter;

      const rawAudience =
        typeof record.audienceFilter === 'string' ? record.audienceFilter.trim() : '';
      const audienceFilter: AudienceFilter = VALID_AUDIENCES.has(rawAudience as AudienceFilter)
        ? (rawAudience as AudienceFilter)
        : rawAudience === 'Compartilhável'
          ? 'Unissex'
          : DEFAULT_CATALOG_FILTER_SNAPSHOT.audienceFilter;

      const concentrationFilter: 'todas' | ConcentrationType =
        typeof record.concentrationFilter === 'string' &&
        VALID_CONCENTRATIONS.has(record.concentrationFilter as ConcentrationType)
          ? (record.concentrationFilter as ConcentrationType)
          : DEFAULT_CATALOG_FILTER_SNAPSHOT.concentrationFilter;

      const occasionFilter = sanitizeSelectValue(record.occasionFilter);
      const rawPriceRange =
        typeof record.priceRangeFilter === 'string' ? record.priceRangeFilter : '';
      const priceRangeFilter: PriceRangeFilter = VALID_PRICE_RANGES.has(
        rawPriceRange as PriceRangeFilter,
      )
        ? (rawPriceRange as PriceRangeFilter)
        : (LEGACY_PRICE_RANGE_MAP[rawPriceRange] ??
          DEFAULT_CATALOG_FILTER_SNAPSHOT.priceRangeFilter);

      const searchQuery = typeof record.searchQuery === 'string' ? record.searchQuery : '';
      const basedOnPerfumeLabel =
        typeof record.basedOnPerfumeLabel === 'string' &&
        record.basedOnPerfumeLabel.trim().length > 0
          ? record.basedOnPerfumeLabel.trim()
          : null;
      const accordFilters = sanitizeAccordFilters(record.accordFilters);
      const noteFilters = sanitizeNoteFilters(record.noteFilters);
      const recommendationFilter = record.recommendationFilter === true;

      let sortBy: CatalogSortOption =
        typeof record.sortBy === 'string' &&
        VALID_SORT_OPTIONS.has(record.sortBy as CatalogSortOption)
          ? (record.sortBy as CatalogSortOption)
          : DEFAULT_CATALOG_FILTER_SNAPSHOT.sortBy;
      if (sortBy === 'afinidade' && accordFilters.length === 0) {
        sortBy = 'nome-asc';
      }
      if (sortBy === 'recomendacao' && !recommendationFilter) {
        sortBy = 'nome-asc';
      }

      const snapshot: CatalogFilterSnapshot = {
        searchQuery,
        categoryFilter,
        originFilter,
        audienceFilter,
        brandFilter,
        lineFilter,
        concentrationFilter,
        occasionFilter,
        priceRangeFilter,
        recommendationFilter,
        sortBy,
        accordFilters,
        noteFilters,
        basedOnPerfumeLabel,
      };

      return hasActiveCatalogFilters(snapshot) ? snapshot : null;
    } catch {
      return null;
    }
  }

  save(snapshot: CatalogFilterSnapshot): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      if (!hasActiveCatalogFilters(snapshot)) {
        this.clear();
        return;
      }
      window.localStorage.setItem(CATALOG_FILTER_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }

  clear(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      window.localStorage.removeItem(CATALOG_FILTER_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions.
    }
  }
}
