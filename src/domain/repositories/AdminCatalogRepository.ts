import type { Perfume } from '../entities/Perfume';

export interface AdminPerfumeMutationResult {
  readonly perfume: Perfume;
  readonly catalog: readonly Perfume[];
  readonly publishedToStorage: boolean;
}

export interface AdminPerfumeDeleteResult {
  readonly catalog: readonly Perfume[];
  readonly publishedToStorage: boolean;
}

export interface IAdminCatalogRepository {
  upsertPerfume(
    perfume: Perfume,
    currentCatalog: readonly Perfume[],
    imageFile?: File | null,
  ): Promise<AdminPerfumeMutationResult>;
  deletePerfume(
    perfumeId: string,
    currentCatalog: readonly Perfume[],
  ): Promise<AdminPerfumeDeleteResult>;
}
