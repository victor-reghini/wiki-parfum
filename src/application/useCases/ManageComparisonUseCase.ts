import type { IComparisonStorage } from '../../domain/repositories/ComparisonStorage';

export interface ComparisonToggleResult {
  readonly ids: readonly string[];
  readonly status: 'added' | 'removed' | 'limit-reached';
}

export class ManageComparisonUseCase {
  static readonly MAX_ITEMS = 3;

  constructor(private readonly storage: IComparisonStorage) {}

  load(): readonly string[] {
    return this.storage.loadIds().slice(0, ManageComparisonUseCase.MAX_ITEMS);
  }

  toggle(currentIds: readonly string[], perfumeId: string): ComparisonToggleResult {
    if (currentIds.includes(perfumeId)) {
      const next = currentIds.filter((id) => id !== perfumeId);
      this.storage.saveIds(next);
      return { ids: next, status: 'removed' };
    }

    if (currentIds.length >= ManageComparisonUseCase.MAX_ITEMS) {
      return { ids: currentIds, status: 'limit-reached' };
    }

    const next = [...currentIds, perfumeId];
    this.storage.saveIds(next);
    return { ids: next, status: 'added' };
  }

  replace(ids: readonly string[]): readonly string[] {
    const next = Array.from(new Set(ids)).slice(0, ManageComparisonUseCase.MAX_ITEMS);
    this.storage.saveIds(next);
    return next;
  }

  clear(): readonly string[] {
    this.storage.saveIds([]);
    return [];
  }
}
