import { GetCatalogUseCase } from '../../application/useCases/GetCatalogUseCase';
import { GetEducationContentUseCase } from '../../application/useCases/GetEducationContentUseCase';
import { ManageComparisonUseCase } from '../../application/useCases/ManageComparisonUseCase';
import { ManageFavoritesUseCase } from '../../application/useCases/ManageFavoritesUseCase';
import { ManageRatingsUseCase } from '../../application/useCases/ManageRatingsUseCase';
import { RankPerfumesUseCase } from '../../application/useCases/RankPerfumesUseCase';
import type { ICatalogFilterStorage } from '../../domain/repositories/CatalogFilterStorage';
import type { IPerfumeRepository } from '../../domain/repositories/PerfumeRepository';
import {
  WeightedAccordCompatibilityScorer,
  type ICompatibilityScorer,
} from '../../domain/services/CompatibilityScorer';
import {
  resolveFirebaseStorageBucket,
  resolveFirebaseWebConfig,
} from '../firebase/firebaseConfig';
import { createFirebasePerfumeRepository } from '../repositories/FirebasePerfumeRepository';
import { StaticEducationRepository } from '../repositories/StaticEducationRepository';
import { StaticPerfumeRepository } from '../repositories/StaticPerfumeRepository';
import { LocalCatalogFilterStorage } from '../storage/LocalCatalogFilterStorage';
import { LocalComparisonStorage } from '../storage/LocalComparisonStorage';
import { LocalFavoritesStorage } from '../storage/LocalFavoritesStorage';
import { LocalRatingsStorage } from '../storage/LocalRatingsStorage';

export interface AppDependencies {
  readonly perfumeRepository: IPerfumeRepository;
  readonly compatibilityScorer: ICompatibilityScorer;
  readonly getCatalog: GetCatalogUseCase;
  readonly getEducationContent: GetEducationContentUseCase;
  readonly rankPerfumes: RankPerfumesUseCase;
  readonly manageComparison: ManageComparisonUseCase;
  readonly manageFavorites: ManageFavoritesUseCase;
  readonly manageRatings: ManageRatingsUseCase;
  readonly catalogFilterStorage: ICatalogFilterStorage;
}

export function createAppDependencies(env?: Record<string, string | undefined>): AppDependencies {
  const isTestRuntime =
    import.meta.env.MODE === 'test' ||
    Boolean((import.meta.env as Record<string, unknown>).VITEST);
  const resolvedEnv =
    env ?? (isTestRuntime ? {} : (import.meta.env as Record<string, string | undefined>));
  const firebaseConfig = resolveFirebaseWebConfig(resolvedEnv);
  const storageBucket = resolveFirebaseStorageBucket(resolvedEnv);
  const perfumeRepository: IPerfumeRepository = firebaseConfig
    ? createFirebasePerfumeRepository(firebaseConfig)
    : new StaticPerfumeRepository(storageBucket);

  if (!isTestRuntime && firebaseConfig) {
    void perfumeRepository.loadInitial?.();
  }

  const educationRepository = new StaticEducationRepository();
  const comparisonStorage = new LocalComparisonStorage();
  const favoritesStorage = new LocalFavoritesStorage();
  const ratingsStorage = new LocalRatingsStorage();
  const catalogFilterStorage = new LocalCatalogFilterStorage();
  const compatibilityScorer = new WeightedAccordCompatibilityScorer();

  return {
    perfumeRepository,
    compatibilityScorer,
    getCatalog: new GetCatalogUseCase(perfumeRepository),
    getEducationContent: new GetEducationContentUseCase(educationRepository),
    rankPerfumes: new RankPerfumesUseCase(compatibilityScorer),
    manageComparison: new ManageComparisonUseCase(comparisonStorage),
    manageFavorites: new ManageFavoritesUseCase(favoritesStorage),
    manageRatings: new ManageRatingsUseCase(ratingsStorage),
    catalogFilterStorage,
  };
}

export const appDependencies = createAppDependencies();
