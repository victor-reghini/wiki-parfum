import { GetCatalogUseCase } from '../../application/useCases/GetCatalogUseCase';
import { GetEducationContentUseCase } from '../../application/useCases/GetEducationContentUseCase';
import { ManageComparisonUseCase } from '../../application/useCases/ManageComparisonUseCase';
import { ManageFavoritesUseCase } from '../../application/useCases/ManageFavoritesUseCase';
import { ManageRatingsUseCase } from '../../application/useCases/ManageRatingsUseCase';
import { RankPerfumesUseCase } from '../../application/useCases/RankPerfumesUseCase';
import type { IAdminCatalogRepository } from '../../domain/repositories/AdminCatalogRepository';
import type { IAuthGateway } from '../../domain/repositories/AuthGateway';
import type { ICatalogFilterStorage } from '../../domain/repositories/CatalogFilterStorage';
import type { IPerfumeRepository } from '../../domain/repositories/PerfumeRepository';
import type { IUserProfileRepository } from '../../domain/repositories/UserProfileRepository';
import {
  WeightedAccordCompatibilityScorer,
  type ICompatibilityScorer,
} from '../../domain/services/CompatibilityScorer';
import { FirebaseAdminCatalogRepository } from '../firebase/FirebaseAdminCatalogRepository';
import { FirebaseAuthGateway } from '../firebase/FirebaseAuthGateway';
import {
  resolveFirebaseAuthConfig,
  resolveFirebaseStorageBucket,
  resolveFirebaseWebConfig,
} from '../firebase/firebaseConfig';
import { FirestoreUserProfileRepository } from '../firebase/FirestoreUserProfileRepository';
import { createFirebasePerfumeRepository } from '../repositories/FirebasePerfumeRepository';
import { StaticEducationRepository } from '../repositories/StaticEducationRepository';
import { StaticPerfumeRepository } from '../repositories/StaticPerfumeRepository';
import { LocalAdminCatalogRepository } from '../storage/LocalAdminCatalogRepository';
import { LocalCatalogFilterStorage } from '../storage/LocalCatalogFilterStorage';
import { LocalComparisonStorage } from '../storage/LocalComparisonStorage';
import { LocalFavoritesStorage } from '../storage/LocalFavoritesStorage';
import { LocalRatingsStorage } from '../storage/LocalRatingsStorage';
import { LocalSyncMetadataStorage } from '../storage/LocalSyncMetadataStorage';
import { NoopAuthGateway, NoopUserProfileRepository } from '../storage/NoopAuthGateway';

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
  readonly authGateway: IAuthGateway;
  readonly userProfileRepository: IUserProfileRepository;
  readonly adminCatalogRepository: IAdminCatalogRepository;
  readonly localSyncMetadata: LocalSyncMetadataStorage;
}

export function createAppDependencies(env?: Record<string, string | undefined>): AppDependencies {
  const isTestRuntime =
    import.meta.env.MODE === 'test' ||
    Boolean((import.meta.env as Record<string, unknown>).VITEST);
  const resolvedEnv =
    env ?? (isTestRuntime ? {} : (import.meta.env as Record<string, string | undefined>));
  const firebaseConfig = resolveFirebaseWebConfig(resolvedEnv);
  const firebaseAuthConfig = resolveFirebaseAuthConfig(resolvedEnv);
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
  const localSyncMetadata = new LocalSyncMetadataStorage();
  const compatibilityScorer = new WeightedAccordCompatibilityScorer();

  const authGateway: IAuthGateway = firebaseAuthConfig
    ? new FirebaseAuthGateway(firebaseAuthConfig, localSyncMetadata)
    : new NoopAuthGateway();
  const userProfileRepository: IUserProfileRepository = firebaseAuthConfig
    ? new FirestoreUserProfileRepository(firebaseAuthConfig)
    : new NoopUserProfileRepository();
  const cmsConfig = firebaseConfig ?? firebaseAuthConfig;
  const adminCatalogRepository: IAdminCatalogRepository = cmsConfig
    ? new FirebaseAdminCatalogRepository(cmsConfig)
    : new LocalAdminCatalogRepository();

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
    authGateway,
    userProfileRepository,
    adminCatalogRepository,
    localSyncMetadata,
  };
}

export const appDependencies = createAppDependencies();
