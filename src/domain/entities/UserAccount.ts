import type { AccordWeight } from './Perfume';
import type { QuizMode } from './Quiz';
import type { PerfumeRatingsMap } from './Rating';
import type { SavedQuizState } from '../repositories/QuizStorage';

export interface AuthUser {
  readonly uid: string;
  readonly email: string;
  readonly displayName: string;
  readonly isAdmin: boolean;
}

export interface SavedQuizResultSummary {
  readonly mode: QuizMode;
  readonly answeredCount: number;
  readonly compoundArchetype: string;
  readonly archetypeSummary: string;
  readonly preferredAccords: readonly AccordWeight[];
  readonly restrictionSummaries: readonly string[];
  readonly updatedAt: string;
}

export interface UserAccountData {
  readonly favoriteIds: readonly string[];
  readonly comparisonIds: readonly string[];
  readonly ratings: PerfumeRatingsMap;
  readonly quizState: SavedQuizState | null;
  readonly quizResult: SavedQuizResultSummary | null;
}

export interface UserAccountProfile extends UserAccountData {
  readonly uid: string;
  readonly displayName: string;
  readonly email: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LocalDataSummary {
  readonly favoritesCount: number;
  readonly ratingsCount: number;
  readonly comparisonCount: number;
  readonly hasQuiz: boolean;
  readonly hasAnyData: boolean;
}
