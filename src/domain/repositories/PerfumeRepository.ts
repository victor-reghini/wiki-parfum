import type { Perfume } from '../entities/Perfume';

export interface CatalogNoteSummary {
  readonly name: string;
  readonly count: number;
}

export interface CatalogSnapshotMeta {
  readonly totalCount: number;
  readonly brands: readonly string[];
  readonly lines: readonly string[];
  readonly popularNotes: readonly CatalogNoteSummary[];
  readonly isComplete: boolean;
}

export interface CatalogInitialLoadResult {
  readonly perfumes: readonly Perfume[];
  readonly meta: CatalogSnapshotMeta;
}

export interface IPerfumeRepository {
  findAll(): Promise<readonly Perfume[]>;
  findById(id: string): Promise<Perfume | null>;
  loadInitial?(): Promise<CatalogInitialLoadResult>;
  loadFull?(): Promise<readonly Perfume[]>;
  getMetadata?(): CatalogSnapshotMeta | null;
  subscribe?(listener: (perfumes: readonly Perfume[]) => void): () => void;
  applyCatalogUpdate?(
    perfumes: readonly Perfume[],
    mutatedPerfume?: Perfume,
    deletedId?: string,
  ): void;
}
