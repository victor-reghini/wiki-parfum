import { EvaluateQuizUseCase } from '../../application/useCases/EvaluateQuizUseCase';
import { GetCatalogUseCase } from '../../application/useCases/GetCatalogUseCase';
import { GetEducationContentUseCase } from '../../application/useCases/GetEducationContentUseCase';
import { ManageComparisonUseCase } from '../../application/useCases/ManageComparisonUseCase';
import { RankPerfumesUseCase } from '../../application/useCases/RankPerfumesUseCase';
import { WeightedAccordCompatibilityScorer } from '../../domain/services/CompatibilityScorer';
import { DefaultOlfactoryQuizEngine } from '../../domain/services/OlfactoryQuizEngine';
import { NOTABLE_FIGURES } from '../data/notableFigures';
import { QUIZ_QUESTIONS } from '../data/quizQuestions';
import type { ICatalogFilterStorage } from '../../domain/repositories/CatalogFilterStorage';
import { StaticEducationRepository } from '../repositories/StaticEducationRepository';
import { StaticPerfumeRepository } from '../repositories/StaticPerfumeRepository';
import { LocalCatalogFilterStorage } from '../storage/LocalCatalogFilterStorage';
import { LocalComparisonStorage } from '../storage/LocalComparisonStorage';
import { LocalQuizStorage } from '../storage/LocalQuizStorage';

export interface AppDependencies {
  readonly getCatalog: GetCatalogUseCase;
  readonly getEducationContent: GetEducationContentUseCase;
  readonly rankPerfumes: RankPerfumesUseCase;
  readonly manageComparison: ManageComparisonUseCase;
  readonly evaluateQuiz: EvaluateQuizUseCase;
  readonly catalogFilterStorage: ICatalogFilterStorage;
}

export function createAppDependencies(): AppDependencies {
  const perfumeRepository = new StaticPerfumeRepository();
  const educationRepository = new StaticEducationRepository();
  const comparisonStorage = new LocalComparisonStorage();
  const quizStorage = new LocalQuizStorage();
  const catalogFilterStorage = new LocalCatalogFilterStorage();
  const compatibilityScorer = new WeightedAccordCompatibilityScorer();
  const quizEngine = new DefaultOlfactoryQuizEngine(compatibilityScorer);

  return {
    getCatalog: new GetCatalogUseCase(perfumeRepository),
    getEducationContent: new GetEducationContentUseCase(educationRepository),
    rankPerfumes: new RankPerfumesUseCase(compatibilityScorer),
    manageComparison: new ManageComparisonUseCase(comparisonStorage),
    evaluateQuiz: new EvaluateQuizUseCase(
      quizEngine,
      perfumeRepository,
      quizStorage,
      QUIZ_QUESTIONS,
      NOTABLE_FIGURES,
    ),
    catalogFilterStorage,
  };
}

export const appDependencies = createAppDependencies();
