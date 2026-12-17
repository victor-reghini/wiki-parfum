import type { Perfume } from '../../domain/entities/Perfume';
import type {
  AdminPerfumeDeleteResult,
  AdminPerfumeMutationResult,
  IAdminCatalogRepository,
} from '../../domain/repositories/AdminCatalogRepository';
import { ensureCatalogRecommendations } from '../../domain/services/similarPerfumesResolver';
import { sortPerfumesByDefaultOrder } from '../repositories/catalogIndexCodec';

export class LocalAdminCatalogRepository implements IAdminCatalogRepository {
  async upsertPerfume(
    perfume: Perfume,
    currentCatalog: readonly Perfume[],
  ): Promise<AdminPerfumeMutationResult> {
    const exists = currentCatalog.some((item) => item.id === perfume.id);
    const updatedList = exists
      ? currentCatalog.map((item) => (item.id === perfume.id ? perfume : item))
      : [...currentCatalog, perfume];

    const withRecommendations = ensureCatalogRecommendations(updatedList);
    const resolvedPerfume =
      withRecommendations.find((item) => item.id === perfume.id) ?? perfume;
    const sorted = sortPerfumesByDefaultOrder(withRecommendations);

    return {
      perfume: resolvedPerfume,
      catalog: sorted,
      publishedToStorage: false,
    };
  }

  async deletePerfume(
    perfumeId: string,
    currentCatalog: readonly Perfume[],
  ): Promise<AdminPerfumeDeleteResult> {
    const filtered = currentCatalog.filter((item) => item.id !== perfumeId);
    const sorted = sortPerfumesByDefaultOrder(filtered);

    return {
      catalog: sorted,
      publishedToStorage: false,
    };
  }
}
