import type { IFavoritesStorage } from '../../domain/repositories/FavoritesStorage';

export type FavoriteToggleStatus = 'added' | 'removed';

export interface FavoriteToggleResult {
  readonly ids: readonly string[];
  readonly status: FavoriteToggleStatus;
}

export class ManageFavoritesUseCase {
  constructor(private readonly storage: IFavoritesStorage) {}

  load(): readonly string[] {
    return Array.from(new Set(this.storage.loadIds()));
  }

  toggle(currentIds: readonly string[], perfumeId: string): FavoriteToggleResult {
    if (currentIds.includes(perfumeId)) {
      const next = currentIds.filter((id) => id !== perfumeId);
      this.storage.saveIds(next);
      return { ids: next, status: 'removed' };
    }

    const next = [perfumeId, ...currentIds];
    this.storage.saveIds(next);
    return { ids: next, status: 'added' };
  }

  clear(): readonly string[] {
    this.storage.saveIds([]);
    return [];
  }
}
