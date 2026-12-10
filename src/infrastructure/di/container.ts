import { GetCatalogUseCase } from '../../application/useCases/GetCatalogUseCase';
import { GetEducationContentUseCase } from '../../application/useCases/GetEducationContentUseCase';
import { ManageComparisonUseCase } from '../../application/useCases/ManageComparisonUseCase';
import { RankPerfumesUseCase } from '../../application/useCases/RankPerfumesUseCase';
import { WeightedAccordCompatibilityScorer } from '../../domain/services/CompatibilityScorer';
import { StaticEducationRepository } from '../repositories/StaticEducationRepository';
import { StaticPerfumeRepository } from '../repositories/StaticPerfumeRepository';
import { LocalComparisonStorage } from '../storage/LocalComparisonStorage';

export interface AppDependencies {
  readonly getCatalog: GetCatalogUseCase;
  readonly getEducationContent: GetEducationContentUseCase;
  readonly rankPerfumes: RankPerfumesUseCase;
  readonly manageComparison: ManageComparisonUseCase;
}

export function createAppDependencies(): AppDependencies {
  const perfumeRepository = new StaticPerfumeRepository();
  const educationRepository = new StaticEducationRepository();
  const comparisonStorage = new LocalComparisonStorage();
  const compatibilityScorer = new WeightedAccordCompatibilityScorer();

  return {
    getCatalog: new GetCatalogUseCase(perfumeRepository),
    getEducationContent: new GetEducationContentUseCase(educationRepository),
    rankPerfumes: new RankPerfumesUseCase(compatibilityScorer),
    manageComparison: new ManageComparisonUseCase(comparisonStorage),
  };
}

export const appDependencies = createAppDependencies();
