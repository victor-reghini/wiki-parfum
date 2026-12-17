import type { AccordWeight } from '../../../domain/entities/Perfume';
import type { PerfumeRatingsMap, PerfumeRatingValue } from '../../../domain/entities/Rating';
import { appDependencies } from '../../../infrastructure/di/container';
import { useOlfactoryQuiz } from '../../hooks/useOlfactoryQuiz';
import { QuizView } from './QuizView';

interface QuizPageProps {
  readonly comparisonIds: readonly string[];
  readonly favoriteIds: readonly string[];
  readonly ratings: PerfumeRatingsMap;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume: (perfumeId: string, rating: PerfumeRatingValue) => void;
  readonly onApplyAccordsToCatalog: (accords: readonly AccordWeight[]) => void;
}

export function QuizPage({
  comparisonIds,
  favoriteIds,
  ratings,
  onOpenDetail,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
  onApplyAccordsToCatalog,
}: QuizPageProps) {
  const quiz = useOlfactoryQuiz(appDependencies);

  return (
    <QuizView
      stage={quiz.stage}
      mode={quiz.mode}
      preferences={quiz.preferences}
      activeQuestions={quiz.activeQuestions}
      currentIndex={quiz.currentIndex}
      currentQuestion={quiz.currentQuestion}
      answers={quiz.answers}
      answeredCount={quiz.answeredCount}
      report={quiz.report}
      isSubmitting={quiz.isSubmitting}
      isLoadingSavedReport={quiz.isLoadingSavedReport}
      comparisonIds={comparisonIds}
      favoriteIds={favoriteIds}
      ratings={ratings}
      onWearAudienceChange={quiz.setWearAudience}
      onAttractAudienceChange={quiz.setAttractAudience}
      onToggleRestriction={quiz.toggleRestriction}
      onStartQuiz={quiz.startQuiz}
      onAnswerQuestion={quiz.answerQuestion}
      onGoPrevious={quiz.goPrevious}
      onGoNext={quiz.goNext}
      onSubmitQuiz={quiz.submitQuiz}
      onOpenSavedReport={quiz.openSavedReport}
      onRestartToIntro={quiz.restartToIntro}
      onClearAndRestart={quiz.clearSavedAndRestart}
      onOpenDetail={onOpenDetail}
      onToggleCompare={onToggleCompare}
      onToggleFavorite={onToggleFavorite}
      onRatePerfume={onRatePerfume}
      onApplyAccordsToCatalog={onApplyAccordsToCatalog}
    />
  );
}
