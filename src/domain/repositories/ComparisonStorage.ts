export interface IComparisonStorage {
  loadIds(): readonly string[];
  saveIds(ids: readonly string[]): void;
}
