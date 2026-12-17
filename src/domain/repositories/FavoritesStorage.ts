export interface IFavoritesStorage {
  loadIds(): readonly string[];
  saveIds(ids: readonly string[]): void;
}
