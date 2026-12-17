import type { QuizReport } from '../../domain/entities/Quiz';
import type {
  LocalDataSummary,
  SavedQuizResultSummary,
  UserAccountData,
} from '../../domain/entities/UserAccount';

export const EMPTY_USER_ACCOUNT_DATA: UserAccountData = {
  favoriteIds: [],
  comparisonIds: [],
  ratings: {},
  quizState: null,
  quizResult: null,
};

export function summarizeLocalAccountData(data: UserAccountData): LocalDataSummary {
  const favoritesCount = data.favoriteIds.length;
  const ratingsCount = Object.keys(data.ratings).length;
  const comparisonCount = data.comparisonIds.length;
  const hasQuiz = Boolean(data.quizState || data.quizResult);
  return {
    favoritesCount,
    ratingsCount,
    comparisonCount,
    hasQuiz,
    hasAnyData: favoritesCount > 0 || ratingsCount > 0 || comparisonCount > 0 || hasQuiz,
  };
}

export function mergeUserAccountData(
  local: UserAccountData,
  remote: UserAccountData | null,
): UserAccountData {
  const favoriteIds = Array.from(
    new Set([...local.favoriteIds, ...(remote?.favoriteIds ?? [])]),
  );
  const comparisonIds = Array.from(
    new Set([...local.comparisonIds, ...(remote?.comparisonIds ?? [])]),
  ).slice(0, 3);
  const ratings = {
    ...(remote?.ratings ?? {}),
    ...local.ratings,
  };
  const quizState = local.quizState ?? remote?.quizState ?? null;
  const quizResult = local.quizState
    ? (local.quizResult ?? remote?.quizResult ?? null)
    : (remote?.quizResult ?? local.quizResult ?? null);

  return {
    favoriteIds,
    comparisonIds,
    ratings,
    quizState,
    quizResult,
  };
}

export function buildQuizResultSummary(report: QuizReport): SavedQuizResultSummary {
  return {
    mode: report.mode,
    answeredCount: report.answeredCount,
    compoundArchetype: report.compoundArchetype,
    archetypeSummary: report.archetypeSummary,
    preferredAccords: report.preferredAccords.map((accord) => ({
      name: accord.name,
      pct: accord.pct,
    })),
    restrictionSummaries: [...report.restrictionSummaries],
    updatedAt: new Date().toISOString(),
  };
}
